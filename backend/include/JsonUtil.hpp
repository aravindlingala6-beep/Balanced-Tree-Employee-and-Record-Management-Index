#pragma once

#include <string>
#include <vector>
#include <map>
#include <sstream>
#include <iomanip>
#include <stdexcept>
#include <cctype>
#include <cmath>
#include "Employee.hpp"

namespace empindex {
namespace json {

inline std::string escape(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 4);
    for (unsigned char c : s) {
        switch (c) {
            case '"':  out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    std::ostringstream oss;
                    oss << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c);
                    out += oss.str();
                } else {
                    out += static_cast<char>(c);
                }
        }
    }
    return out;
}

inline std::string quote(const std::string& s) {
    return "\"" + escape(s) + "\"";
}

inline std::string num(double v, int prec = 4) {
    if (!std::isfinite(v)) return "0";
    std::ostringstream oss;
    oss << std::fixed << std::setprecision(prec) << v;
    std::string s = oss.str();
    if (s.find('.') != std::string::npos) {
        while (!s.empty() && s.back() == '0') s.pop_back();
        if (!s.empty() && s.back() == '.') s.pop_back();
    }
    return s;
}

inline std::string employeeToJson(const Employee& e) {
    std::ostringstream oss;
    oss << "{\"id\":" << e.id
        << ",\"fullName\":" << quote(e.fullName)
        << ",\"department\":" << quote(e.department)
        << ",\"designation\":" << quote(e.designation)
        << ",\"age\":" << e.age
        << ",\"salary\":" << std::fixed << std::setprecision(2) << e.salary
        << ",\"email\":" << quote(e.email)
        << ",\"joiningDate\":" << quote(e.joiningDate)
        << "}";
    return oss.str();
}

// Minimal recursive-descent JSON value parser for REST API request bodies
struct Value {
    enum Type { Null, Bool, Number, String, Array, Object };
    Type type = Null;
    bool boolVal = false;
    double numVal = 0.0;
    std::string strVal;
    std::vector<Value> arrVal;
    std::vector<std::pair<std::string, Value>> objVal;

    bool isObject() const { return type == Object; }
    bool isArray() const { return type == Array; }
    bool isString() const { return type == String; }
    bool isNumber() const { return type == Number; }
    bool isBool() const { return type == Bool; }

    bool has(const std::string& key) const {
        for (const auto& kv : objVal) if (kv.first == key) return true;
        return false;
    }

    const Value* getPtr(const std::string& key) const {
        for (const auto& kv : objVal) if (kv.first == key) return &kv.second;
        return nullptr;
    }

    std::string getString(const std::string& key, const std::string& def = "") const {
        const auto* p = getPtr(key);
        if (!p) return def;
        if (p->type == String) return p->strVal;
        if (p->type == Number) return num(p->numVal, 2);
        return def;
    }

    int getInt(const std::string& key, int def = 0) const {
        const auto* p = getPtr(key);
        if (!p) return def;
        if (p->type == Number) return static_cast<int>(std::llround(p->numVal));
        if (p->type == String) {
            try { return std::stoi(p->strVal); } catch (...) { return def; }
        }
        return def;
    }

    double getDouble(const std::string& key, double def = 0.0) const {
        const auto* p = getPtr(key);
        if (!p) return def;
        if (p->type == Number) return p->numVal;
        if (p->type == String) {
            try { return std::stod(p->strVal); } catch (...) { return def; }
        }
        return def;
    }

    bool getBool(const std::string& key, bool def = false) const {
        const auto* p = getPtr(key);
        if (!p) return def;
        if (p->type == Bool) return p->boolVal;
        return def;
    }
};

class Parser {
    const std::string& s_;
    size_t pos_ = 0;

    void skipWs() {
        while (pos_ < s_.size() && std::isspace(static_cast<unsigned char>(s_[pos_]))) ++pos_;
    }

    char peek() const {
        return pos_ < s_.size() ? s_[pos_] : '\0';
    }

    char consume() {
        if (pos_ >= s_.size()) throw std::runtime_error("Unexpected end of JSON");
        return s_[pos_++];
    }

    void expect(char c) {
        skipWs();
        if (consume() != c) {
            throw std::runtime_error(std::string("Expected '") + c + "' in JSON");
        }
    }

    std::string parseString() {
        expect('"');
        std::string out;
        while (pos_ < s_.size()) {
            char c = consume();
            if (c == '"') return out;
            if (c == '\\') {
                char e = consume();
                switch (e) {
                    case '"': out += '"'; break;
                    case '\\': out += '\\'; break;
                    case '/': out += '/'; break;
                    case 'b': out += '\b'; break;
                    case 'f': out += '\f'; break;
                    case 'n': out += '\n'; break;
                    case 'r': out += '\r'; break;
                    case 't': out += '\t'; break;
                    case 'u': {
                        if (pos_ + 4 > s_.size()) throw std::runtime_error("Bad unicode escape");
                        unsigned int code = 0;
                        for (int i = 0; i < 4; ++i) {
                            char h = consume();
                            code <<= 4;
                            if (h >= '0' && h <= '9') code |= (h - '0');
                            else if (h >= 'a' && h <= 'f') code |= (h - 'a' + 10);
                            else if (h >= 'A' && h <= 'F') code |= (h - 'A' + 10);
                        }
                        if (code < 0x80) out += static_cast<char>(code);
                        else out += '?';
                        break;
                    }
                    default: out += e;
                }
            } else {
                out += c;
            }
        }
        throw std::runtime_error("Unterminated string in JSON");
    }

    double parseNumber() {
        size_t start = pos_;
        if (peek() == '-') ++pos_;
        while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
        if (pos_ < s_.size() && s_[pos_] == '.') {
            ++pos_;
            while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
        }
        if (pos_ < s_.size() && (s_[pos_] == 'e' || s_[pos_] == 'E')) {
            ++pos_;
            if (pos_ < s_.size() && (s_[pos_] == '+' || s_[pos_] == '-')) ++pos_;
            while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
        }
        return std::stod(s_.substr(start, pos_ - start));
    }

    Value parseValue() {
        skipWs();
        char c = peek();
        Value v;
        if (c == '{') {
            v.type = Value::Object;
            consume();
            skipWs();
            if (peek() == '}') { consume(); return v; }
            while (true) {
                skipWs();
                std::string k = parseString();
                expect(':');
                Value val = parseValue();
                v.objVal.emplace_back(std::move(k), std::move(val));
                skipWs();
                char next = consume();
                if (next == '}') break;
                if (next != ',') throw std::runtime_error("Expected ',' or '}' in JSON object");
            }
            return v;
        }
        if (c == '[') {
            v.type = Value::Array;
            consume();
            skipWs();
            if (peek() == ']') { consume(); return v; }
            while (true) {
                v.arrVal.push_back(parseValue());
                skipWs();
                char next = consume();
                if (next == ']') break;
                if (next != ',') throw std::runtime_error("Expected ',' or ']' in JSON array");
            }
            return v;
        }
        if (c == '"') {
            v.type = Value::String;
            v.strVal = parseString();
            return v;
        }
        if (c == 't' && s_.compare(pos_, 4, "true") == 0) {
            pos_ += 4; v.type = Value::Bool; v.boolVal = true; return v;
        }
        if (c == 'f' && s_.compare(pos_, 5, "false") == 0) {
            pos_ += 5; v.type = Value::Bool; v.boolVal = false; return v;
        }
        if (c == 'n' && s_.compare(pos_, 4, "null") == 0) {
            pos_ += 4; v.type = Value::Null; return v;
        }
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) {
            v.type = Value::Number;
            v.numVal = parseNumber();
            return v;
        }
        throw std::runtime_error("Invalid JSON value");
    }

public:
    explicit Parser(const std::string& s) : s_(s) {}
    Value parse() { return parseValue(); }
};

inline Value parse(const std::string& s) {
    Parser p(s);
    return p.parse();
}

inline Employee parseEmployee(const Value& v) {
    Employee e;
    e.id = v.getInt("id", 0);
    e.fullName = v.getString("fullName");
    e.department = v.getString("department");
    e.designation = v.getString("designation");
    e.age = v.getInt("age", 0);
    e.salary = v.getDouble("salary", 0.0);
    e.email = v.getString("email");
    e.joiningDate = v.getString("joiningDate");
    return e;
}

} // namespace json
} // namespace empindex

