#pragma once

#include <atomic>
#include <cctype>
#include <cstring>
#include <functional>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

#ifdef _WIN32
  #ifndef WIN32_LEAN_AND_MEAN
    #define WIN32_LEAN_AND_MEAN
  #endif
  #include <winsock2.h>
  #include <ws2tcpip.h>
  using SocketHandle = SOCKET;
  static constexpr SocketHandle kInvalidSocket = INVALID_SOCKET;
  inline void closeSocket(SocketHandle s) { closesocket(s); }
#else
  #include <arpa/inet.h>
  #include <netinet/in.h>
  #include <sys/socket.h>
  #include <unistd.h>
  using SocketHandle = int;
  static constexpr SocketHandle kInvalidSocket = -1;
  inline void closeSocket(SocketHandle s) { close(s); }
#endif

namespace empindex {

struct HttpRequest {
    std::string method;
    std::string path;
    std::string rawQuery;
    std::map<std::string, std::string> query;
    std::map<std::string, std::string> headers;
    std::string body;

    std::string getQuery(const std::string& key, const std::string& def = "") const {
        auto it = query.find(key);
        return it != query.end() ? it->second : def;
    }

    int getQueryInt(const std::string& key, int def = 0) const {
        auto it = query.find(key);
        if (it == query.end() || it->second.empty()) return def;
        try { return std::stoi(it->second); } catch (...) { return def; }
    }
};

struct HttpResponse {
    int status = 200;
    std::string contentType = "application/json; charset=utf-8";
    std::string body;
    std::vector<std::pair<std::string, std::string>> extraHeaders;

    static HttpResponse json(const std::string& payload, int code = 200) {
        HttpResponse r;
        r.status = code;
        r.contentType = "application/json; charset=utf-8";
        r.body = payload;
        return r;
    }

    static HttpResponse csv(const std::string& payload, const std::string& filename = "employees.csv") {
        HttpResponse r;
        r.status = 200;
        r.contentType = "text/csv; charset=utf-8";
        r.body = payload;
        r.extraHeaders.emplace_back("Content-Disposition", "attachment; filename=\"" + filename + "\"");
        return r;
    }
};

class HttpServer {
public:
    using Handler = std::function<HttpResponse(const HttpRequest&)>;

private:
    Handler handler_;
    std::atomic<bool> running_{false};
    SocketHandle listenSock_ = kInvalidSocket;

    static std::string urlDecode(const std::string& s) {
        std::string out;
        out.reserve(s.size());
        for (size_t i = 0; i < s.size(); ++i) {
            if (s[i] == '+') {
                out += ' ';
            } else if (s[i] == '%' && i + 2 < s.size()) {
                int val = 0;
                std::istringstream iss(s.substr(i + 1, 2));
                if (iss >> std::hex >> val) {
                    out += static_cast<char>(val);
                    i += 2;
                } else {
                    out += s[i];
                }
            } else {
                out += s[i];
            }
        }
        return out;
    }

    static void parseQuery(const std::string& qs, std::map<std::string, std::string>& out) {
        std::istringstream iss(qs);
        std::string pair;
        while (std::getline(iss, pair, '&')) {
            if (pair.empty()) continue;
            auto eq = pair.find('=');
            if (eq == std::string::npos) {
                out[urlDecode(pair)] = "";
            } else {
                out[urlDecode(pair.substr(0, eq))] = urlDecode(pair.substr(eq + 1));
            }
        }
    }

    static std::string statusText(int code) {
        switch (code) {
            case 200: return "OK";
            case 201: return "Created";
            case 204: return "No Content";
            case 400: return "Bad Request";
            case 404: return "Not Found";
            case 409: return "Conflict";
            case 500: return "Internal Server Error";
            default: return "OK";
        }
    }

    static void sendAll(SocketHandle sock, const std::string& data) {
        size_t sent = 0;
        while (sent < data.size()) {
            size_t chunk = std::min<size_t>(data.size() - sent, 65536);
            int n = send(sock, data.data() + sent, static_cast<int>(chunk), 0);
            if (n <= 0) break;
            sent += static_cast<size_t>(n);
        }
    }

    void handleClient(SocketHandle client) {
        std::string raw;
        raw.reserve(4096);
        char buf[8192];
        size_t headerEnd = std::string::npos;
        size_t contentLength = 0;

        while (true) {
            int n = recv(client, buf, sizeof(buf), 0);
            if (n <= 0) break;
            raw.append(buf, static_cast<size_t>(n));
            if (headerEnd == std::string::npos) {
                headerEnd = raw.find("\r\n\r\n");
                if (headerEnd != std::string::npos) {
                    // Extract Content-Length (case-insensitive)
                    std::string headerPart = raw.substr(0, headerEnd);
                    std::istringstream hs(headerPart);
                    std::string line;
                    std::getline(hs, line); // request line
                    while (std::getline(hs, line)) {
                        auto colon = line.find(':');
                        if (colon == std::string::npos) continue;
                        std::string k = line.substr(0, colon);
                        std::string v = line.substr(colon + 1);
                        std::transform(k.begin(), k.end(), k.begin(),
                                       [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
                        while (!v.empty() && (v.front() == ' ' || v.front() == '\t')) v.erase(v.begin());
                        while (!v.empty() && (v.back() == '\r' || v.back() == ' ')) v.pop_back();
                        if (k == "content-length") {
                            try { contentLength = std::stoull(v); } catch (...) { contentLength = 0; }
                        }
                    }
                }
            }
            if (headerEnd != std::string::npos) {
                size_t bodyReceived = raw.size() - (headerEnd + 4);
                if (bodyReceived >= contentLength) break;
            }
            // Guard against absurd payloads (> 50 MB)
            if (raw.size() > 50ULL * 1024ULL * 1024ULL) break;
        }

        if (headerEnd == std::string::npos) {
            closeSocket(client);
            return;
        }

        HttpRequest req;
        std::istringstream hs(raw.substr(0, headerEnd));
        std::string reqLine;
        std::getline(hs, reqLine);
        if (!reqLine.empty() && reqLine.back() == '\r') reqLine.pop_back();

        {
            std::istringstream rls(reqLine);
            std::string fullPath;
            rls >> req.method >> fullPath;
            auto qpos = fullPath.find('?');
            if (qpos != std::string::npos) {
                req.path = fullPath.substr(0, qpos);
                req.rawQuery = fullPath.substr(qpos + 1);
                parseQuery(req.rawQuery, req.query);
            } else {
                req.path = fullPath;
            }
        }

        std::string line;
        while (std::getline(hs, line)) {
            if (!line.empty() && line.back() == '\r') line.pop_back();
            auto colon = line.find(':');
            if (colon == std::string::npos) continue;
            std::string k = line.substr(0, colon);
            std::string v = line.substr(colon + 1);
            std::transform(k.begin(), k.end(), k.begin(),
                           [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
            while (!v.empty() && (v.front() == ' ' || v.front() == '\t')) v.erase(v.begin());
            req.headers[k] = v;
        }

        req.body = raw.substr(headerEnd + 4, contentLength);

        HttpResponse resp;
        if (req.method == "OPTIONS") {
            resp.status = 204;
            resp.body = "";
        } else {
            try {
                resp = handler_(req);
            } catch (const std::exception& ex) {
                resp = HttpResponse::json(
                    std::string("{\"ok\":false,\"error\":") + json::quote(ex.what()) + "}", 500);
            }
        }

        std::ostringstream out;
        out << "HTTP/1.1 " << resp.status << " " << statusText(resp.status) << "\r\n";
        out << "Content-Type: " << resp.contentType << "\r\n";
        out << "Content-Length: " << resp.body.size() << "\r\n";
        out << "Access-Control-Allow-Origin: *\r\n";
        out << "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n";
        out << "Access-Control-Allow-Headers: Content-Type, Authorization\r\n";
        out << "Connection: close\r\n";
        for (const auto& h : resp.extraHeaders) {
            out << h.first << ": " << h.second << "\r\n";
        }
        out << "\r\n";
        out << resp.body;

        sendAll(client, out.str());
        closeSocket(client);
    }

public:
    explicit HttpServer(Handler h) : handler_(std::move(h)) {}

    bool listen(int port, const std::string& host = "127.0.0.1") {
#ifdef _WIN32
        WSADATA wsaData;
        if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) {
            std::cerr << "WSAStartup failed.\n";
            return false;
        }
#endif
        listenSock_ = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (listenSock_ == kInvalidSocket) {
            std::cerr << "Failed to create socket.\n";
            return false;
        }

        int opt = 1;
#ifdef _WIN32
        setsockopt(listenSock_, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));
#else
        setsockopt(listenSock_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
#endif

        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_port = htons(static_cast<uint16_t>(port));
        inet_pton(AF_INET, host.c_str(), &addr.sin_addr);

        if (bind(listenSock_, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0) {
            std::cerr << "Failed to bind port " << port << ".\n";
            closeSocket(listenSock_);
            return false;
        }

        if (::listen(listenSock_, 64) != 0) {
            std::cerr << "Failed to listen on port " << port << ".\n";
            closeSocket(listenSock_);
            return false;
        }

        running_ = true;
        std::cout << "========================================================\n";
        std::cout << "  Balanced-Tree Employee Index C++17 REST Server\n";
        std::cout << "  Listening on http://" << host << ":" << port << "\n";
        std::cout << "  Algorithms: Manual AVL | Manual RB | Hash | Queue | LL\n";
        std::cout << "========================================================\n";
        std::cout.flush();

        while (running_) {
            sockaddr_in clientAddr{};
#ifdef _WIN32
            int len = sizeof(clientAddr);
#else
            socklen_t len = sizeof(clientAddr);
#endif
            SocketHandle client = accept(listenSock_, reinterpret_cast<sockaddr*>(&clientAddr), &len);
            if (client == kInvalidSocket) {
                if (!running_) break;
                continue;
            }
            std::thread(&HttpServer::handleClient, this, client).detach();
        }

        closeSocket(listenSock_);
#ifdef _WIN32
        WSACleanup();
#endif
        return true;
    }

    void stop() {
        running_ = false;
        if (listenSock_ != kInvalidSocket) {
            closeSocket(listenSock_);
        }
    }
};

} // namespace empindex

