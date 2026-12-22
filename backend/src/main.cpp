#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include "EmployeeManager.hpp"
#include "HttpServer.hpp"
#include "JsonUtil.hpp"

using namespace empindex;

static bool parseIdFromPath(const std::string& path, const std::string& prefix, int& outId) {
    if (path.rfind(prefix, 0) != 0) return false;
    std::string rest = path.substr(prefix.size());
    if (rest.empty()) return false;
    auto slash = rest.find('/');
    if (slash != std::string::npos) rest = rest.substr(0, slash);
    try {
        outId = std::stoi(rest);
        return true;
    } catch (...) {
        return false;
    }
}

int main(int argc, char** argv) {
    int port = 8080;
    if (argc >= 2) {
        try { port = std::stoi(argv[1]); } catch (...) {}
    }

    EmployeeManager manager("data/employees.csv", "data/latest_benchmark.json");

    HttpServer server([&](const HttpRequest& req) -> HttpResponse {
        const std::string& m = req.method;
        const std::string& p = req.path;

        // Health
        if (m == "GET" && p == "/api/health") {
            return HttpResponse::json("{\"ok\":true,\"service\":\"Balanced-Tree Employee Index C++17 Backend\"}");
        }

        // Dashboard Overview
        if (m == "GET" && p == "/api/dashboard") {
            return HttpResponse::json(manager.getDashboardJson());
        }

        // Departments list
        if (m == "GET" && p == "/api/departments") {
            std::ostringstream oss;
            oss << "[";
            const auto& d = DataGenerator::departments();
            for (size_t i = 0; i < d.size(); ++i) {
                if (i > 0) oss << ",";
                oss << json::quote(d[i]);
            }
            oss << "]";
            return HttpResponse::json(oss.str());
        }

        // Employees: list / search / range / filter
        if (m == "GET" && p == "/api/employees") {
            int page = req.getQueryInt("page", 1);
            int pageSize = req.getQueryInt("pageSize", 25);
            std::string dept = req.getQuery("department", "");
            std::string q = req.getQuery("q", "");
            std::string source = req.getQuery("source", "avl");
            std::string minStr = req.getQuery("minId", "");
            std::string maxStr = req.getQuery("maxId", "");
            bool useRange = !minStr.empty() && !maxStr.empty();
            int minId = useRange ? req.getQueryInt("minId", 0) : 0;
            int maxId = useRange ? req.getQueryInt("maxId", 0) : 0;
            return HttpResponse::json(manager.listEmployees(page, pageSize, dept, q, minId, maxId, useRange, source));
        }

        // Live comparative search by ID across AVL, RB, Hash Table
        if (m == "GET" && p == "/api/employees/search") {
            int id = req.getQueryInt("id", 0);
            if (id <= 0) return HttpResponse::json("{\"found\":false,\"error\":\"Valid positive ID required\"}", 400);
            return HttpResponse::json(manager.searchEmployee(id));
        }

        // Export CSV
        if (m == "GET" && p == "/api/employees/export") {
            return HttpResponse::csv(manager.exportCsv(), "employees_export.csv");
        }

        // Import CSV
        if (m == "POST" && p == "/api/employees/import") {
            auto v = json::parse(req.body);
            std::string csv = v.getString("csv", "");
            bool replace = v.getBool("replace", false);
            return HttpResponse::json(manager.importCsv(csv, replace));
        }

        // Bulk Generate synthetic records (up to 300,000)
        if (m == "POST" && p == "/api/employees/generate") {
            auto v = json::parse(req.body);
            size_t count = static_cast<size_t>(std::max(1, v.getInt("count", 1000)));
            std::string order = v.getString("order", "random");
            uint32_t seed = static_cast<uint32_t>(std::max(1, v.getInt("seed", 42)));
            return HttpResponse::json(manager.generateRecords(count, order, seed));
        }

        // Add Employee
        if (m == "POST" && p == "/api/employees") {
            auto v = json::parse(req.body);
            Employee e = json::parseEmployee(v);
            std::string res = manager.addEmployee(e);
            int code = res.find("\"ok\":true") != std::string::npos ? 201 : 400;
            return HttpResponse::json(res, code);
        }

        // Update Employee by ID
        int empId = 0;
        if (m == "PUT" && parseIdFromPath(p, "/api/employees/", empId)) {
            auto v = json::parse(req.body);
            Employee e = json::parseEmployee(v);
            e.id = empId;
            std::string res = manager.updateEmployee(e);
            int code = res.find("\"ok\":true") != std::string::npos ? 200 : 400;
            return HttpResponse::json(res, code);
        }

        // Delete Employee by ID
        if (m == "DELETE" && parseIdFromPath(p, "/api/employees/", empId)) {
            std::string res = manager.deleteEmployee(empId);
            int code = res.find("\"ok\":true") != std::string::npos ? 200 : 404;
            return HttpResponse::json(res, code);
        }

        // Hash Table Inspector
        if (m == "GET" && p == "/api/hashtable") {
            return HttpResponse::json(manager.getHashInspectorJson());
        }

        // Batch Queue
        if (m == "GET" && p == "/api/batch") {
            return HttpResponse::json(manager.getBatchQueueJson());
        }
        if (m == "POST" && p == "/api/batch/enqueue") {
            auto v = json::parse(req.body);
            std::vector<BatchOperation> ops;
            const auto* arr = v.getPtr("operations");
            if (arr && arr->isArray()) {
                for (const auto& item : arr->arrVal) {
                    BatchOperation op;
                    std::string typeStr = item.getString("type", "INSERT");
                    if (typeStr == "UPDATE") op.type = BatchOpType::UPDATE;
                    else if (typeStr == "DELETE") op.type = BatchOpType::DELETE_OP;
                    else op.type = BatchOpType::INSERT;

                    op.targetId = item.getInt("targetId", item.getInt("id", 0));
                    if (op.type != BatchOpType::DELETE_OP) {
                        const auto* empObj = item.getPtr("employee");
                        op.employee = empObj ? json::parseEmployee(*empObj) : json::parseEmployee(item);
                        if (op.targetId == 0) op.targetId = op.employee.id;
                    } else {
                        op.employee.id = op.targetId;
                    }
                    ops.push_back(std::move(op));
                }
            } else {
                // Single op fallback
                BatchOperation op;
                std::string typeStr = v.getString("type", "INSERT");
                if (typeStr == "UPDATE") op.type = BatchOpType::UPDATE;
                else if (typeStr == "DELETE") op.type = BatchOpType::DELETE_OP;
                else op.type = BatchOpType::INSERT;
                op.targetId = v.getInt("targetId", v.getInt("id", 0));
                if (op.type != BatchOpType::DELETE_OP) {
                    const auto* empObj = v.getPtr("employee");
                    op.employee = empObj ? json::parseEmployee(*empObj) : json::parseEmployee(v);
                    if (op.targetId == 0) op.targetId = op.employee.id;
                } else {
                    op.employee.id = op.targetId;
                }
                ops.push_back(std::move(op));
            }
            return HttpResponse::json(manager.enqueueBatch(ops));
        }
        if (m == "POST" && p == "/api/batch/process") {
            return HttpResponse::json(manager.processBatchQueue());
        }
        if (m == "DELETE" && p == "/api/batch") {
            return HttpResponse::json(manager.clearBatchQueue());
        }

        // Change History Linked List
        if (m == "GET" && p == "/api/history") {
            int empFilter = req.getQueryInt("employeeId", 0);
            size_t limit = static_cast<size_t>(std::clamp(req.getQueryInt("limit", 250), 10, 2000));
            return HttpResponse::json(manager.getHistoryJson(empFilter, limit));
        }
        if (m == "DELETE" && p == "/api/history") {
            return HttpResponse::json(manager.clearHistory());
        }

        // Validation & Testing
        if (m == "POST" && p == "/api/validate") {
            return HttpResponse::json(manager.runValidation());
        }
        if (m == "GET" && p == "/api/validate") {
            return HttpResponse::json(manager.runValidation());
        }
        if (m == "POST" && p == "/api/validate/auto") {
            auto v = json::parse(req.body);
            return HttpResponse::json(manager.setAutoValidate(v.getBool("enabled", false)));
        }

        // Benchmark Engine
        if (m == "GET" && p == "/api/benchmark/latest") {
            return HttpResponse::json(manager.getLatestBenchmark());
        }
        if (m == "POST" && p == "/api/benchmark/run") {
            auto v = json::parse(req.body);
            std::vector<size_t> sizes;
            const auto* sArr = v.getPtr("sizes");
            if (sArr && sArr->isArray() && !sArr->arrVal.empty()) {
                for (const auto& el : sArr->arrVal) {
                    if (el.isNumber()) sizes.push_back(static_cast<size_t>(el.numVal));
                }
            } else {
                sizes = BenchmarkEngine::defaultSizes();
            }
            int iterations = std::clamp(v.getInt("iterations", 2), 1, 5);
            uint32_t seed = static_cast<uint32_t>(std::max(1, v.getInt("seed", 42)));
            std::string order = v.getString("order", "random");
            return HttpResponse::json(manager.runBenchmark(sizes, iterations, seed, order));
        }

        // Visualizer Endpoints (AVL & RB interactive step-by-step)
        if (m == "GET" && p == "/api/visualizer/avl") {
            return HttpResponse::json(manager.getVizTree("avl"));
        }
        if (m == "GET" && p == "/api/visualizer/rb") {
            return HttpResponse::json(manager.getVizTree("rb"));
        }
        if (m == "POST" && (p == "/api/visualizer/avl/insert" || p == "/api/visualizer/rb/insert")) {
            std::string type = p.find("/rb/") != std::string::npos ? "rb" : "avl";
            auto v = json::parse(req.body);
            int id = v.getInt("id", 0);
            if (id <= 0) return HttpResponse::json("{\"ok\":false,\"error\":\"ID must be > 0\"}", 400);
            return HttpResponse::json(manager.vizInsert(type, id, v.getString("fullName"), v.getString("department")));
        }
        if (m == "POST" && (p == "/api/visualizer/avl/search" || p == "/api/visualizer/rb/search")) {
            std::string type = p.find("/rb/") != std::string::npos ? "rb" : "avl";
            auto v = json::parse(req.body);
            int id = v.getInt("id", 0);
            return HttpResponse::json(manager.vizSearch(type, id));
        }
        if (m == "POST" && (p == "/api/visualizer/avl/delete" || p == "/api/visualizer/rb/delete")) {
            std::string type = p.find("/rb/") != std::string::npos ? "rb" : "avl";
            auto v = json::parse(req.body);
            int id = v.getInt("id", 0);
            return HttpResponse::json(manager.vizDelete(type, id));
        }
        if (m == "POST" && (p == "/api/visualizer/avl/preset" || p == "/api/visualizer/rb/preset")) {
            std::string type = p.find("/rb/") != std::string::npos ? "rb" : "avl";
            auto v = json::parse(req.body);
            return HttpResponse::json(manager.vizPreset(type, v.getString("preset", "default")));
        }

        return HttpResponse::json("{\"ok\":false,\"error\":\"Endpoint not found: " + json::escape(p) + "\"}", 404);
    });

    if (!server.listen(port, "127.0.0.1")) {
        return 1;
    }
    return 0;
}

