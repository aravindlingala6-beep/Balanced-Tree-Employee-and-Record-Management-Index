#pragma once

#include <random>
#include <vector>
#include <string>
#include <algorithm>
#include <numeric>
#include <sstream>
#include <iomanip>
#include "Employee.hpp"

namespace empindex {

class DataGenerator {
public:
    static const std::vector<std::string>& departments() {
        static const std::vector<std::string> d = {
            "Engineering", "Data Science", "Product", "Design",
            "Finance", "Human Resources", "Operations", "Security",
            "Marketing", "Sales"
        };
        return d;
    }

    static Employee makeEmployee(int id, std::mt19937& rng) {
        static const char* firstNames[] = {
            "Aarav", "Ananya", "Rohan", "Priya", "Vikram", "Sneha", "Karthik", "Divya",
            "Arjun", "Meera", "Siddharth", "Kavya", "Nikhil", "Pooja", "Rahul", "Isha",
            "Liam", "Emma", "Noah", "Olivia", "Ethan", "Sophia", "Lucas", "Mia",
            "Daniel", "Chloe", "Henry", "Grace", "Leo", "Zoe", "Owen", "Nora"
        };
        static const char* lastNames[] = {
            "Sharma", "Patel", "Verma", "Nair", "Reddy", "Iyer", "Gupta", "Mehta",
            "Kulkarni", "Rao", "Singh", "Joshi", "Malhotra", "Bose", "Desai", "Menon",
            "Smith", "Johnson", "Brown", "Taylor", "Anderson", "Thomas", "Clark", "Lewis"
        };
        static const char* designations[] = {
            "Software Engineer", "Senior Engineer", "Staff Engineer", "Tech Lead",
            "Data Analyst", "ML Engineer", "Product Manager", "UX Designer",
            "DevOps Specialist", "Security Analyst", "Finance Manager", "HR Partner",
            "Operations Lead", "QA Architect", "Systems Engineer"
        };
        const auto& depts = departments();

        Employee e;
        e.id = id;
        std::string fn = firstNames[rng() % 32];
        std::string ln = lastNames[rng() % 24];
        e.fullName = fn + " " + ln;
        e.department = depts[rng() % depts.size()];
        e.designation = designations[rng() % 15];
        e.age = 22 + static_cast<int>(rng() % 39); // 22..60
        e.salary = 42000.0 + static_cast<double>(rng() % 140000);

        std::string lowFn = fn;
        std::string lowLn = ln;
        std::transform(lowFn.begin(), lowFn.end(), lowFn.begin(), [](unsigned char c){ return static_cast<char>(std::tolower(c)); });
        std::transform(lowLn.begin(), lowLn.end(), lowLn.begin(), [](unsigned char c){ return static_cast<char>(std::tolower(c)); });
        e.email = lowFn + "." + lowLn + std::to_string(id) + "@corpindex.io";

        int year = 2016 + static_cast<int>(rng() % 11); // 2016..2026
        int month = 1 + static_cast<int>(rng() % 12);
        int day = 1 + static_cast<int>(rng() % 28);
        std::ostringstream ds;
        ds << year << '-' << std::setw(2) << std::setfill('0') << month
           << '-' << std::setw(2) << std::setfill('0') << day;
        e.joiningDate = ds.str();
        return e;
    }

    static std::vector<Employee> generateDataset(size_t count, uint32_t seed = 42,
                                                 const std::string& order = "random",
                                                 int startId = 1001) {
        std::vector<int> ids(count);
        for (size_t i = 0; i < count; ++i) {
            ids[i] = startId + static_cast<int>(i);
        }
        std::mt19937 rng(seed);
        if (order == "random") {
            std::shuffle(ids.begin(), ids.end(), rng);
        } else if (order == "reverse") {
            std::reverse(ids.begin(), ids.end());
        }

        std::vector<Employee> out;
        out.reserve(count);
        for (int id : ids) {
            out.push_back(makeEmployee(id, rng));
        }
        return out;
    }

    static std::vector<int> generateIds(size_t count, uint32_t seed = 42,
                                        const std::string& order = "random",
                                        int startId = 1) {
        std::vector<int> ids(count);
        std::iota(ids.begin(), ids.end(), startId);
        if (order == "random") {
            std::mt19937 rng(seed);
            std::shuffle(ids.begin(), ids.end(), rng);
        } else if (order == "reverse") {
            std::reverse(ids.begin(), ids.end());
        }
        return ids;
    }

    // Curated balanced-demo employee set ideal for visualizing LL, RR, LR, RL rotations
    static std::vector<Employee> sampleVisualizerEmployees() {
        return {
            {50, "Aarav Sharma", "Engineering", "Tech Lead", 34, 142000, "aarav.sharma50@corpindex.io", "2019-03-14"},
            {30, "Priya Nair", "Data Science", "ML Engineer", 29, 128000, "priya.nair30@corpindex.io", "2020-07-01"},
            {70, "Vikram Reddy", "Product", "Product Manager", 38, 151000, "vikram.reddy70@corpindex.io", "2018-11-20"},
            {20, "Sneha Iyer", "Design", "UX Designer", 27, 98000, "sneha.iyer20@corpindex.io", "2022-01-10"},
            {40, "Rohan Patel", "Engineering", "Senior Engineer", 31, 132000, "rohan.patel40@corpindex.io", "2021-05-18"},
            {60, "Ananya Gupta", "Security", "Security Analyst", 30, 124000, "ananya.gupta60@corpindex.io", "2021-09-04"},
            {80, "Karthik Rao", "Finance", "Finance Manager", 41, 146000, "karthik.rao80@corpindex.io", "2017-04-22"},
            {15, "Meera Joshi", "Human Resources", "HR Partner", 28, 86000, "meera.joshi15@corpindex.io", "2023-02-12"},
            {25, "Arjun Verma", "Operations", "Operations Lead", 33, 112000, "arjun.verma25@corpindex.io", "2020-08-30"},
            {65, "Divya Menon", "Engineering", "Staff Engineer", 36, 165000, "divya.menon65@corpindex.io", "2018-06-15"}
        };
    }
};

} // namespace empindex

