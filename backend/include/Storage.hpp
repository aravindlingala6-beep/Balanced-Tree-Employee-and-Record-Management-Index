#pragma once

#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include "Employee.hpp"

namespace empindex {

class Storage {
public:
    static bool ensureDir(const std::string& filePath) {
        try {
            std::filesystem::path p(filePath);
            if (p.has_parent_path()) {
                std::filesystem::create_directories(p.parent_path());
            }
            return true;
        } catch (...) {
            return false;
        }
    }

    static bool saveCsv(const std::string& filePath, const std::vector<Employee>& employees, std::string& err) {
        ensureDir(filePath);
        std::string tmpPath = filePath + ".tmp";
        std::ofstream ofs(tmpPath, std::ios::binary | std::ios::trunc);
        if (!ofs.is_open()) {
            err = "Failed to open temporary file for writing: " + tmpPath;
            return false;
        }
        ofs << Employee::csvHeader() << '\n';
        for (const auto& e : employees) {
            ofs << e.toCsvRow() << '\n';
        }
        ofs.close();
        if (!ofs) {
            err = "Failed while writing CSV data to disk.";
            return false;
        }
        std::error_code ec;
        std::filesystem::rename(tmpPath, filePath, ec);
        if (ec) {
            // Fallback for Windows when target exists
            std::filesystem::remove(filePath, ec);
            ec.clear();
            std::filesystem::rename(tmpPath, filePath, ec);
            if (ec) {
                err = "Failed to finalize persistent CSV save: " + ec.message();
                return false;
            }
        }
        return true;
    }

    static bool loadCsvFile(const std::string& filePath, std::vector<Employee>& out,
                            size_t& skippedRows, std::string& err) {
        out.clear();
        skippedRows = 0;
        std::ifstream ifs(filePath);
        if (!ifs.is_open()) {
            err = "File not found: " + filePath;
            return false;
        }
        std::string line;
        bool firstLine = true;
        while (std::getline(ifs, line)) {
            if (line.empty() || line == "\r") continue;
            if (firstLine) {
                firstLine = false;
                if (line.find("fullName") != std::string::npos || line.find("id,") == 0 || line.find("ID,") == 0) {
                    continue; // Skip header
                }
            }
            Employee emp;
            std::string rowErr;
            if (Employee::fromCsvLine(line, emp, rowErr)) {
                out.push_back(std::move(emp));
            } else {
                ++skippedRows;
            }
        }
        return true;
    }

    static void parseCsvContent(const std::string& content, std::vector<Employee>& valid,
                                std::vector<std::string>& errors) {
        valid.clear();
        errors.clear();
        std::istringstream iss(content);
        std::string line;
        int lineNum = 0;
        bool firstLine = true;
        while (std::getline(iss, line)) {
            ++lineNum;
            std::string trimmed = Employee::trim(line);
            if (trimmed.empty()) continue;
            if (firstLine) {
                firstLine = false;
                if (trimmed.find("fullName") != std::string::npos ||
                    trimmed.find("id,") == 0 || trimmed.find("ID,") == 0) {
                    continue;
                }
            }
            Employee emp;
            std::string err;
            if (Employee::fromCsvLine(trimmed, emp, err)) {
                valid.push_back(std::move(emp));
            } else {
                if (errors.size() < 25) {
                    errors.push_back("Line " + std::to_string(lineNum) + ": " + err);
                }
            }
        }
    }

    static std::string toCsvString(const std::vector<Employee>& employees) {
        std::ostringstream oss;
        oss << Employee::csvHeader() << '\n';
        for (const auto& e : employees) {
            oss << e.toCsvRow() << '\n';
        }
        return oss.str();
    }
};

} // namespace empindex

