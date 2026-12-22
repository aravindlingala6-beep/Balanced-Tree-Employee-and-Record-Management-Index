#pragma once

#include <string>
#include <vector>
#include <sstream>
#include <iomanip>
#include <regex>
#include <algorithm>
#include <cmath>
#include <cctype>

namespace empindex {

struct Employee {
    int id = 0;
    std::string fullName;
    std::string department;
    std::string designation;
    int age = 0;
    double salary = 0.0;
    std::string email;
    std::string joiningDate; // YYYY-MM-DD

    std::string summary() const {
        std::ostringstream oss;
        oss << "#" << id << " | " << fullName << " | " << department
            << " | " << designation << " | Age " << age
            << " | $" << std::fixed << std::setprecision(2) << salary
            << " | " << email << " | Joined " << joiningDate;
        return oss.str();
    }

    static std::string escapeCsv(const std::string& s) {
        bool needQuotes = false;
        for (char c : s) {
            if (c == ',' || c == '"' || c == '\n' || c == '\r') {
                needQuotes = true;
                break;
            }
        }
        if (!needQuotes) return s;
        std::string out = "\"";
        for (char c : s) {
            if (c == '"') out += "\"\"";
            else out += c;
        }
        out += '"';
        return out;
    }

    std::string toCsvRow() const {
        std::ostringstream oss;
        oss << id << ','
            << escapeCsv(fullName) << ','
            << escapeCsv(department) << ','
            << escapeCsv(designation) << ','
            << age << ','
            << std::fixed << std::setprecision(2) << salary << ','
            << escapeCsv(email) << ','
            << escapeCsv(joiningDate);
        return oss.str();
    }

    static std::string csvHeader() {
        return "id,fullName,department,designation,age,salary,email,joiningDate";
    }

    static std::vector<std::string> parseCsvLine(const std::string& line) {
        std::vector<std::string> fields;
        std::string current;
        bool inQuotes = false;
        for (size_t i = 0; i < line.size(); ++i) {
            char c = line[i];
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < line.size() && line[i + 1] == '"') {
                        current += '"';
                        ++i;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    current += c;
                }
            } else {
                if (c == '"') {
                    inQuotes = true;
                } else if (c == ',') {
                    fields.push_back(current);
                    current.clear();
                } else if (c != '\r') {
                    current += c;
                }
            }
        }
        fields.push_back(current);
        return fields;
    }

    static bool fromCsvLine(const std::string& line, Employee& out, std::string& err) {
        auto f = parseCsvLine(line);
        if (f.size() < 8) {
            err = "Expected 8 CSV columns, got " + std::to_string(f.size());
            return false;
        }
        try {
            out.id = std::stoi(f[0]);
            out.fullName = f[1];
            out.department = f[2];
            out.designation = f[3];
            out.age = std::stoi(f[4]);
            out.salary = std::stod(f[5]);
            out.email = f[6];
            out.joiningDate = f[7];
        } catch (const std::exception& ex) {
            err = std::string("Parse error: ") + ex.what();
            return false;
        }
        return validate(out, err);
    }

    static std::string trim(const std::string& s) {
        size_t a = 0;
        while (a < s.size() && std::isspace(static_cast<unsigned char>(s[a]))) ++a;
        size_t b = s.size();
        while (b > a && std::isspace(static_cast<unsigned char>(s[b - 1]))) --b;
        return s.substr(a, b - a);
    }

    static bool isValidDate(const std::string& d) {
        if (d.size() != 10 || d[4] != '-' || d[7] != '-') return false;
        for (int i : {0, 1, 2, 3, 5, 6, 8, 9}) {
            if (!std::isdigit(static_cast<unsigned char>(d[i]))) return false;
        }
        int y = std::stoi(d.substr(0, 4));
        int m = std::stoi(d.substr(5, 2));
        int day = std::stoi(d.substr(8, 2));
        if (y < 1950 || y > 2100 || m < 1 || m > 12 || day < 1 || day > 31) return false;
        static const int dim[12] = {31,28,31,30,31,30,31,31,30,31,30,31};
        int maxDay = dim[m - 1];
        if (m == 2 && ((y % 4 == 0 && y % 100 != 0) || y % 400 == 0)) maxDay = 29;
        return day <= maxDay;
    }

    static bool isValidEmail(const std::string& e) {
        auto at = e.find('@');
        if (at == std::string::npos || at == 0 || at + 3 >= e.size()) return false;
        auto dot = e.find('.', at + 1);
        if (dot == std::string::npos || dot == at + 1 || dot + 1 >= e.size()) return false;
        for (char c : e) {
            if (std::isspace(static_cast<unsigned char>(c))) return false;
        }
        return true;
    }

    static bool validate(const Employee& e, std::string& err) {
        if (e.id <= 0) { err = "Employee ID must be a positive integer."; return false; }
        if (trim(e.fullName).size() < 2) { err = "Full name must be at least 2 characters."; return false; }
        if (trim(e.department).empty()) { err = "Department is required."; return false; }
        if (trim(e.designation).empty()) { err = "Designation is required."; return false; }
        if (e.age < 18 || e.age > 80) { err = "Age must be between 18 and 80."; return false; }
        if (!std::isfinite(e.salary) || e.salary < 0) { err = "Salary must be a non-negative number."; return false; }
        if (!isValidEmail(e.email)) { err = "Email format is invalid."; return false; }
        if (!isValidDate(e.joiningDate)) { err = "Joining date must be valid YYYY-MM-DD format."; return false; }
        return true;
    }

    bool equals(const Employee& o) const {
        return id == o.id && fullName == o.fullName && department == o.department &&
               designation == o.designation && age == o.age &&
               std::abs(salary - o.salary) < 1e-6 &&
               email == o.email && joiningDate == o.joiningDate;
    }
};

} // namespace empindex

