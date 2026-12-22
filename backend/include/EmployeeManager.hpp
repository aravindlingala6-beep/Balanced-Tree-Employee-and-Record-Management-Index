#pragma once

#include <algorithm>
#include <chrono>
#include <filesystem>
#include <mutex>
#include <sstream>
#include <string>
#include <vector>
#include "AVLTree.hpp"
#include "RedBlackTree.hpp"
#include "HashTable.hpp"
#include "BatchQueue.hpp"
#include "HistoryList.hpp"
#include "DataGenerator.hpp"
#include "Storage.hpp"
#include "Validator.hpp"
#include "BenchmarkEngine.hpp"

namespace empindex {

class EmployeeManager {
private:
    AVLTree avl_;
    RedBlackTree rb_;
    HashTable hash_{2053, true};
    std::vector<Employee> sortedRef_; // Sorted reference dataset for validation
    BatchQueue batchQueue_;
    HistoryList history_{5000};

    // Dedicated interactive sandbox trees for step-by-step animated visualizations
    AVLTree vizAvl_;
    RedBlackTree vizRb_;

    std::string storagePath_;
    std::string benchmarkCachePath_;
    uint64_t totalOperations_ = 0;
    uint64_t successfulValidations_ = 0;
    bool autoValidate_ = false;
    bool hasBenchmark_ = false;
    BenchmarkSuiteResult lastBenchmark_;
    std::string lastBenchmarkJson_;
    FullValidationReport lastValidation_;

    std::mutex mutex_;

    void refInsert(const Employee& emp) {
        auto it = std::lower_bound(sortedRef_.begin(), sortedRef_.end(), emp.id,
                                   [](const Employee& e, int id) { return e.id < id; });
        if (it == sortedRef_.end() || it->id != emp.id) {
            sortedRef_.insert(it, emp);
        }
    }

    void refUpdate(const Employee& emp) {
        auto it = std::lower_bound(sortedRef_.begin(), sortedRef_.end(), emp.id,
                                   [](const Employee& e, int id) { return e.id < id; });
        if (it != sortedRef_.end() && it->id == emp.id) {
            *it = emp;
        }
    }

    void refRemove(int id) {
        auto it = std::lower_bound(sortedRef_.begin(), sortedRef_.end(), id,
                                   [](const Employee& e, int k) { return e.id < k; });
        if (it != sortedRef_.end() && it->id == id) {
            sortedRef_.erase(it);
        }
    }

    void persistLocked() {
        std::string err;
        Storage::saveCsv(storagePath_, sortedRef_, err);
    }

    void seedVisualizerTreesLocked() {
        vizAvl_.clear();
        vizAvl_.resetCounters();
        vizRb_.clear();
        vizRb_.resetCounters();
        auto samples = DataGenerator::sampleVisualizerEmployees();
        for (const auto& e : samples) {
            vizAvl_.insert(e);
            vizRb_.insert(e);
        }
    }

public:
    explicit EmployeeManager(const std::string& storagePath = "data/employees.csv",
                             const std::string& benchCache = "data/latest_benchmark.json")
        : storagePath_(storagePath), benchmarkCachePath_(benchCache) {
        seedVisualizerTreesLocked();

        // Try loading persisted employee data
        std::vector<Employee> loaded;
        size_t skipped = 0;
        std::string err;
        if (std::filesystem::exists(storagePath_) &&
            Storage::loadCsvFile(storagePath_, loaded, skipped, err) && !loaded.empty()) {
            bulkLoadUnlocked(loaded, false, "Loaded persisted CSV dataset");
        } else {
            // Seed initial realistic dataset (50 employees) so dashboard is alive on first boot
            auto seedData = DataGenerator::generateDataset(50, 2026, "random", 1001);
            bulkLoadUnlocked(seedData, false, "Initial sample dataset");
            persistLocked();
        }

        // Load cached benchmark if present
        if (std::filesystem::exists(benchmarkCachePath_)) {
            std::ifstream ifs(benchmarkCachePath_);
            std::ostringstream oss;
            oss << ifs.rdbuf();
            std::string s = oss.str();
            if (!s.empty() && s.front() == '{') {
                lastBenchmarkJson_ = s;
                hasBenchmark_ = true;
            }
        }

        // Run initial validation
        lastValidation_ = Validator::runFullCheck(avl_, rb_, hash_, sortedRef_, currentTimestamp());
        if (lastValidation_.overallPass) ++successfulValidations_;
    }

    void bulkLoadUnlocked(const std::vector<Employee>& emps, bool recordHistory, const std::string& reason) {
        avl_.clear(); avl_.resetCounters();
        rb_.clear(); rb_.resetCounters();
        hash_.clear(std::max<size_t>(2053, emps.size() * 2 + 1));
        hash_.resetCounters();
        sortedRef_.clear();
        sortedRef_.reserve(emps.size());

        std::vector<Employee> uniqueEmps;
        uniqueEmps.reserve(emps.size());
        // Track duplicates using hash table directly (no std::set!)
        for (const auto& e : emps) {
            if (hash_.insert(e)) {
                avl_.insert(e);
                rb_.insert(e);
                uniqueEmps.push_back(e);
            }
        }
        sortedRef_ = std::move(uniqueEmps);
        std::sort(sortedRef_.begin(), sortedRef_.end(),
                  [](const Employee& a, const Employee& b) { return a.id < b.id; });

        totalOperations_ += sortedRef_.size();
        if (recordHistory) {
            history_.add(0, "BULK_LOAD", "Previous index cleared",
                         reason + " (" + std::to_string(sortedRef_.size()) + " employees)");
        }
    }

    // --- DASHBOARD STATS ---
    std::string getDashboardJson() {
        std::lock_guard<std::mutex> lock(mutex_);
        auto avlC = avl_.getCounters();
        auto rbC = rb_.getCounters();
        auto hs = hash_.stats();

        std::ostringstream oss;
        oss << "{\"totalEmployees\":" << sortedRef_.size()
            << ",\"avlHeight\":" << avl_.height()
            << ",\"rbHeight\":" << rb_.height()
            << ",\"totalOperations\":" << totalOperations_
            << ",\"successfulValidations\":" << successfulValidations_
            << ",\"pendingBatchOps\":" << batchQueue_.size()
            << ",\"historyCount\":" << history_.size()
            << ",\"validationStatus\":" << json::quote(lastValidation_.overallPass ? "PASS" : "FAIL")
            << ",\"autoValidate\":" << (autoValidate_ ? "true" : "false")
            << ",\"avlStats\":{\"height\":" << avl_.height()
            << ",\"rotations\":" << avlC.rotations
            << ",\"ll\":" << avlC.llRotations
            << ",\"rr\":" << avlC.rrRotations
            << ",\"lr\":" << avlC.lrRotations
            << ",\"rl\":" << avlC.rlRotations
            << ",\"comparisons\":" << avlC.comparisons << "}"
            << ",\"rbStats\":{\"height\":" << rb_.height()
            << ",\"rotations\":" << rbC.rotations
            << ",\"left\":" << rbC.leftRotations
            << ",\"right\":" << rbC.rightRotations
            << ",\"recolorings\":" << rbC.recolorings
            << ",\"comparisons\":" << rbC.comparisons << "}"
            << ",\"hashStats\":{\"bucketCount\":" << hs.bucketCount
            << ",\"loadFactor\":" << json::num(hs.loadFactor, 4)
            << ",\"collisions\":" << hs.collisions
            << ",\"comparisons\":" << hs.comparisons
            << ",\"maxChainLength\":" << hs.maxChainLength
            << ",\"avgChainLength\":" << json::num(hs.avgChainLength, 3) << "}"
            << ",\"departments\":[";

        // Department distribution
        std::vector<std::pair<std::string, size_t>> deptCounts;
        for (const auto& e : sortedRef_) {
            bool found = false;
            for (auto& kv : deptCounts) {
                if (kv.first == e.department) { kv.second++; found = true; break; }
            }
            if (!found) deptCounts.emplace_back(e.department, 1);
        }
        std::sort(deptCounts.begin(), deptCounts.end(),
                  [](const auto& a, const auto& b) { return a.second > b.second; });
        for (size_t i = 0; i < deptCounts.size(); ++i) {
            if (i > 0) oss << ",";
            oss << "{\"department\":" << json::quote(deptCounts[i].first)
                << ",\"count\":" << deptCounts[i].second << "}";
        }
        oss << "],\"latestBenchmark\":" << (hasBenchmark_ ? lastBenchmarkJson_ : "null")
            << "}";
        return oss.str();
    }

    // --- CRUD OPERATIONS ---
    std::string addEmployee(const Employee& emp) {
        std::string err;
        if (!Employee::validate(emp, err)) {
            return "{\"ok\":false,\"error\":" + json::quote(err) + "}";
        }
        std::lock_guard<std::mutex> lock(mutex_);
        if (hash_.search(emp.id)) {
            return "{\"ok\":false,\"error\":" + json::quote("Duplicate Employee ID #" + std::to_string(emp.id) + " already exists.") + "}";
        }
        uint64_t avlRotBefore = avl_.getCounters().rotations;
        uint64_t rbRotBefore = rb_.getCounters().rotations;

        avl_.insert(emp);
        rb_.insert(emp);
        hash_.insert(emp);
        refInsert(emp);
        ++totalOperations_;
        history_.add(emp.id, "INSERT", "None", emp.summary());
        if (sortedRef_.size() <= 50000) persistLocked();

        bool valPass = true;
        if (autoValidate_ && sortedRef_.size() <= 20000) {
            lastValidation_ = Validator::runFullCheck(avl_, rb_, hash_, sortedRef_, currentTimestamp());
            valPass = lastValidation_.overallPass;
            if (valPass) ++successfulValidations_;
        }

        std::ostringstream oss;
        oss << "{\"ok\":true,\"employee\":" << json::employeeToJson(emp)
            << ",\"avlRotations\":" << (avl_.getCounters().rotations - avlRotBefore)
            << ",\"rbRotations\":" << (rb_.getCounters().rotations - rbRotBefore)
            << ",\"validationPass\":" << (valPass ? "true" : "false")
            << ",\"totalEmployees\":" << sortedRef_.size() << "}";
        return oss.str();
    }

    std::string updateEmployee(const Employee& emp) {
        std::string err;
        if (!Employee::validate(emp, err)) {
            return "{\"ok\":false,\"error\":" + json::quote(err) + "}";
        }
        std::lock_guard<std::mutex> lock(mutex_);
        const Employee* existing = hash_.search(emp.id);
        if (!existing) {
            return "{\"ok\":false,\"error\":" + json::quote("Employee ID #" + std::to_string(emp.id) + " not found.") + "}";
        }
        std::string prevSummary = existing->summary();
        avl_.update(emp);
        rb_.update(emp);
        hash_.update(emp);
        refUpdate(emp);
        ++totalOperations_;
        history_.add(emp.id, "UPDATE", prevSummary, emp.summary());
        if (sortedRef_.size() <= 50000) persistLocked();

        if (autoValidate_ && sortedRef_.size() <= 20000) {
            lastValidation_ = Validator::runFullCheck(avl_, rb_, hash_, sortedRef_, currentTimestamp());
            if (lastValidation_.overallPass) ++successfulValidations_;
        }

        return "{\"ok\":true,\"employee\":" + json::employeeToJson(emp) + "}";
    }

    std::string deleteEmployee(int id) {
        std::lock_guard<std::mutex> lock(mutex_);
        const Employee* existing = hash_.search(id);
        if (!existing) {
            return "{\"ok\":false,\"error\":" + json::quote("Employee ID #" + std::to_string(id) + " not found.") + "}";
        }
        std::string prevSummary = existing->summary();
        avl_.remove(id);
        rb_.remove(id);
        hash_.remove(id);
        refRemove(id);
        ++totalOperations_;
        history_.add(id, "DELETE", prevSummary, "Deleted");
        if (sortedRef_.size() <= 50000) persistLocked();

        if (autoValidate_ && sortedRef_.size() <= 20000) {
            lastValidation_ = Validator::runFullCheck(avl_, rb_, hash_, sortedRef_, currentTimestamp());
            if (lastValidation_.overallPass) ++successfulValidations_;
        }

        return "{\"ok\":true,\"deletedId\":" + std::to_string(id) +
               ",\"totalEmployees\":" + std::to_string(sortedRef_.size()) + "}";
    }

    // Compare live lookup latency & comparisons across AVL, RB, Hash Table!
    std::string searchEmployee(int id) {
        std::lock_guard<std::mutex> lock(mutex_);
        using Clock = std::chrono::steady_clock;

        uint64_t avlComp0 = avl_.getCounters().comparisons;
        auto t0 = Clock::now();
        const Employee* avlRes = avl_.search(id);
        auto t1 = Clock::now();
        double avlUs = std::chrono::duration<double, std::micro>(t1 - t0).count();
        uint64_t avlComp = avl_.getCounters().comparisons - avlComp0;

        uint64_t rbComp0 = rb_.getCounters().comparisons;
        t0 = Clock::now();
        const Employee* rbRes = rb_.search(id);
        t1 = Clock::now();
        double rbUs = std::chrono::duration<double, std::micro>(t1 - t0).count();
        uint64_t rbComp = rb_.getCounters().comparisons - rbComp0;

        uint64_t hComp0 = hash_.comparisons();
        t0 = Clock::now();
        const Employee* hashRes = hash_.search(id);
        t1 = Clock::now();
        double hashUs = std::chrono::duration<double, std::micro>(t1 - t0).count();
        uint64_t hComp = hash_.comparisons() - hComp0;

        ++totalOperations_;
        const Employee* emp = avlRes ? avlRes : (rbRes ? rbRes : hashRes);

        std::ostringstream oss;
        oss << "{\"found\":" << (emp ? "true" : "false")
            << ",\"employee\":" << (emp ? json::employeeToJson(*emp) : "null")
            << ",\"lookup\":{"
            << "\"avl\":{\"found\":" << (avlRes ? "true" : "false") << ",\"microseconds\":" << json::num(avlUs, 3) << ",\"comparisons\":" << avlComp << "}"
            << ",\"rb\":{\"found\":" << (rbRes ? "true" : "false") << ",\"microseconds\":" << json::num(rbUs, 3) << ",\"comparisons\":" << rbComp << "}"
            << ",\"hash\":{\"found\":" << (hashRes ? "true" : "false") << ",\"microseconds\":" << json::num(hashUs, 3)
            << ",\"comparisons\":" << hComp << ",\"bucketIndex\":" << hash_.computeBucketIndex(id) << "}"
            << "}}";
        return oss.str();
    }

    // List employees (paginated, sorted via AVL inorder or filtered by dept / search / range)
    std::string listEmployees(int page, int pageSize, const std::string& dept,
                              const std::string& query, int minId, int maxId,
                              bool useRange, const std::string& source) {
        std::lock_guard<std::mutex> lock(mutex_);
        page = std::max(1, page);
        pageSize = std::clamp(pageSize, 1, 500);

        using Clock = std::chrono::steady_clock;
        auto t0 = Clock::now();

        std::vector<Employee> base;
        if (useRange && minId <= maxId) {
            base = (source == "rb") ? rb_.rangeQuery(minId, maxId) : avl_.rangeQuery(minId, maxId);
        } else if (source == "rb") {
            base = rb_.inorder();
        } else {
            base = avl_.inorder();
        }
        auto t1 = Clock::now();
        double queryMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

        std::string lowQuery = query;
        std::transform(lowQuery.begin(), lowQuery.end(), lowQuery.begin(),
                       [](unsigned char c) { return static_cast<char>(std::tolower(c)); });

        std::vector<Employee> filtered;
        if (dept.empty() && lowQuery.empty()) {
            filtered = std::move(base);
        } else {
            filtered.reserve(base.size());
            for (const auto& e : base) {
                if (!dept.empty() && dept != "ALL" && e.department != dept) continue;
                if (!lowQuery.empty()) {
                    std::string idStr = std::to_string(e.id);
                    std::string nameL = e.fullName;
                    std::string emailL = e.email;
                    std::string desigL = e.designation;
                    std::transform(nameL.begin(), nameL.end(), nameL.begin(), [](unsigned char c){ return static_cast<char>(std::tolower(c)); });
                    std::transform(emailL.begin(), emailL.end(), emailL.begin(), [](unsigned char c){ return static_cast<char>(std::tolower(c)); });
                    std::transform(desigL.begin(), desigL.end(), desigL.begin(), [](unsigned char c){ return static_cast<char>(std::tolower(c)); });
                    if (idStr.find(lowQuery) == std::string::npos &&
                        nameL.find(lowQuery) == std::string::npos &&
                        emailL.find(lowQuery) == std::string::npos &&
                        desigL.find(lowQuery) == std::string::npos) {
                        continue;
                    }
                }
                filtered.push_back(e);
            }
        }

        size_t totalFiltered = filtered.size();
        size_t totalPages = std::max<size_t>(1, (totalFiltered + pageSize - 1) / pageSize);
        if (static_cast<size_t>(page) > totalPages) page = static_cast<int>(totalPages);
        size_t start = static_cast<size_t>(page - 1) * static_cast<size_t>(pageSize);
        size_t end = std::min(start + static_cast<size_t>(pageSize), totalFiltered);

        std::ostringstream oss;
        oss << "{\"totalEmployees\":" << sortedRef_.size()
            << ",\"totalFiltered\":" << totalFiltered
            << ",\"page\":" << page
            << ",\"pageSize\":" << pageSize
            << ",\"totalPages\":" << totalPages
            << ",\"queryMs\":" << json::num(queryMs, 3)
            << ",\"source\":" << json::quote(source == "rb" ? "Red-Black Tree" : "AVL Tree")
            << ",\"items\":[";
        for (size_t i = start; i < end; ++i) {
            if (i > start) oss << ",";
            oss << json::employeeToJson(filtered[i]);
        }
        oss << "]}";
        return oss.str();
    }

    // --- BULK GENERATE ---
    std::string generateRecords(size_t count, const std::string& order, uint32_t seed) {
        count = std::clamp<size_t>(count, 1, 300000);
        auto dataset = DataGenerator::generateDataset(count, seed, order, 1001);

        using Clock = std::chrono::steady_clock;
        std::lock_guard<std::mutex> lock(mutex_);
        auto t0 = Clock::now();
        bulkLoadUnlocked(dataset, true, "Generated " + std::to_string(count) + " synthetic records (" + order + ")");
        auto t1 = Clock::now();
        double elapsed = std::chrono::duration<double, std::milli>(t1 - t0).count();

        if (count <= 50000) persistLocked();

        std::ostringstream oss;
        oss << "{\"ok\":true,\"loaded\":" << sortedRef_.size()
            << ",\"elapsedMs\":" << json::num(elapsed, 2)
            << ",\"avlHeight\":" << avl_.height()
            << ",\"rbHeight\":" << rb_.height()
            << ",\"avlRotations\":" << avl_.getCounters().rotations
            << ",\"rbRotations\":" << rb_.getCounters().rotations
            << "}";
        return oss.str();
    }

    // --- CSV IMPORT / EXPORT ---
    std::string importCsv(const std::string& csvContent, bool replaceExisting) {
        std::vector<Employee> valid;
        std::vector<std::string> errors;
        Storage::parseCsvContent(csvContent, valid, errors);

        std::lock_guard<std::mutex> lock(mutex_);
        size_t inserted = 0;
        size_t duplicates = 0;

        if (replaceExisting) {
            bulkLoadUnlocked(valid, true, "CSV Import (replace)");
            inserted = sortedRef_.size();
            if (valid.size() > inserted) duplicates = valid.size() - inserted;
        } else {
            for (const auto& e : valid) {
                if (hash_.search(e.id)) {
                    ++duplicates;
                    continue;
                }
                avl_.insert(e);
                rb_.insert(e);
                hash_.insert(e);
                refInsert(e);
                ++inserted;
            }
            totalOperations_ += inserted;
            history_.add(0, "CSV_IMPORT", "Merge",
                         "Imported " + std::to_string(inserted) + " rows (" + std::to_string(duplicates) + " duplicates skipped)");
        }
        if (sortedRef_.size() <= 50000) persistLocked();

        std::ostringstream oss;
        oss << "{\"ok\":true,\"imported\":" << inserted
            << ",\"duplicatesSkipped\":" << duplicates
            << ",\"parseErrors\":" << errors.size()
            << ",\"totalEmployees\":" << sortedRef_.size()
            << ",\"errorDetails\":[";
        for (size_t i = 0; i < errors.size(); ++i) {
            if (i > 0) oss << ",";
            oss << json::quote(errors[i]);
        }
        oss << "]}";
        return oss.str();
    }

    std::string exportCsv() {
        std::lock_guard<std::mutex> lock(mutex_);
        return Storage::toCsvString(sortedRef_);
    }

    // --- HASH TABLE INSPECTOR ---
    std::string getHashInspectorJson() {
        std::lock_guard<std::mutex> lock(mutex_);
        return hash_.toInspectorJson(60);
    }

    // --- BATCH QUEUE ---
    std::string enqueueBatch(const std::vector<BatchOperation>& ops) {
        std::lock_guard<std::mutex> lock(mutex_);
        std::string ts = currentTimestamp();
        for (auto op : ops) {
            op.enqueuedAt = ts;
            batchQueue_.enqueue(std::move(op));
        }
        std::ostringstream oss;
        oss << "{\"ok\":true,\"enqueued\":" << ops.size()
            << ",\"pendingCount\":" << batchQueue_.size() << "}";
        return oss.str();
    }

    std::string getBatchQueueJson() {
        std::lock_guard<std::mutex> lock(mutex_);
        auto items = batchQueue_.listAll();
        std::ostringstream oss;
        oss << "{\"pendingCount\":" << items.size() << ",\"items\":[";
        for (size_t i = 0; i < items.size(); ++i) {
            if (i > 0) oss << ",";
            oss << items[i].toJson();
        }
        oss << "]}";
        return oss.str();
    }

    std::string clearBatchQueue() {
        std::lock_guard<std::mutex> lock(mutex_);
        batchQueue_.clear();
        return "{\"ok\":true,\"pendingCount\":0}";
    }

    std::string processBatchQueue() {
        std::lock_guard<std::mutex> lock(mutex_);
        using Clock = std::chrono::steady_clock;
        size_t processed = 0, succeeded = 0, failed = 0;
        std::vector<std::string> log;

        auto t0 = Clock::now();
        BatchOperation op;
        while (batchQueue_.dequeue(op)) {
            ++processed;
            ++totalOperations_;
            if (op.type == BatchOpType::INSERT) {
                std::string err;
                if (!Employee::validate(op.employee, err)) {
                    ++failed;
                    if (log.size() < 50) log.push_back("INSERT #" + std::to_string(op.employee.id) + " FAILED: " + err);
                } else if (hash_.search(op.employee.id)) {
                    ++failed;
                    if (log.size() < 50) log.push_back("INSERT #" + std::to_string(op.employee.id) + " FAILED: Duplicate ID");
                } else {
                    avl_.insert(op.employee);
                    rb_.insert(op.employee);
                    hash_.insert(op.employee);
                    refInsert(op.employee);
                    history_.add(op.employee.id, "BATCH_INSERT", "None", op.employee.summary());
                    ++succeeded;
                    if (log.size() < 50) log.push_back("INSERT #" + std::to_string(op.employee.id) + " OK (" + op.employee.fullName + ")");
                }
            } else if (op.type == BatchOpType::UPDATE) {
                std::string err;
                const Employee* existing = hash_.search(op.employee.id);
                if (!existing) {
                    ++failed;
                    if (log.size() < 50) log.push_back("UPDATE #" + std::to_string(op.employee.id) + " FAILED: Not found");
                } else if (!Employee::validate(op.employee, err)) {
                    ++failed;
                    if (log.size() < 50) log.push_back("UPDATE #" + std::to_string(op.employee.id) + " FAILED: " + err);
                } else {
                    std::string prev = existing->summary();
                    avl_.update(op.employee);
                    rb_.update(op.employee);
                    hash_.update(op.employee);
                    refUpdate(op.employee);
                    history_.add(op.employee.id, "BATCH_UPDATE", prev, op.employee.summary());
                    ++succeeded;
                    if (log.size() < 50) log.push_back("UPDATE #" + std::to_string(op.employee.id) + " OK");
                }
            } else {
                const Employee* existing = hash_.search(op.targetId);
                if (!existing) {
                    ++failed;
                    if (log.size() < 50) log.push_back("DELETE #" + std::to_string(op.targetId) + " FAILED: Not found");
                } else {
                    std::string prev = existing->summary();
                    avl_.remove(op.targetId);
                    rb_.remove(op.targetId);
                    hash_.remove(op.targetId);
                    refRemove(op.targetId);
                    history_.add(op.targetId, "BATCH_DELETE", prev, "Deleted");
                    ++succeeded;
                    if (log.size() < 50) log.push_back("DELETE #" + std::to_string(op.targetId) + " OK");
                }
            }
        }
        auto t1 = Clock::now();
        double elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
        if (sortedRef_.size() <= 50000) persistLocked();

        if (autoValidate_ && sortedRef_.size() <= 20000) {
            lastValidation_ = Validator::runFullCheck(avl_, rb_, hash_, sortedRef_, currentTimestamp());
            if (lastValidation_.overallPass) ++successfulValidations_;
        }

        std::ostringstream oss;
        oss << "{\"ok\":true,\"processed\":" << processed
            << ",\"succeeded\":" << succeeded
            << ",\"failed\":" << failed
            << ",\"elapsedMs\":" << json::num(elapsedMs, 3)
            << ",\"totalEmployees\":" << sortedRef_.size()
            << ",\"log\":[";
        for (size_t i = 0; i < log.size(); ++i) {
            if (i > 0) oss << ",";
            oss << json::quote(log[i]);
        }
        oss << "]}";
        return oss.str();
    }

    // --- HISTORY LINKED LIST ---
    std::string getHistoryJson(int filterEmployeeId, size_t limit = 300) {
        std::lock_guard<std::mutex> lock(mutex_);
        auto entries = (filterEmployeeId > 0)
            ? history_.getByEmployeeId(filterEmployeeId, limit)
            : history_.getAll(limit);

        std::ostringstream oss;
        oss << "{\"totalEntries\":" << history_.size()
            << ",\"filterEmployeeId\":" << filterEmployeeId
            << ",\"entries\":[";
        for (size_t i = 0; i < entries.size(); ++i) {
            if (i > 0) oss << ",";
            oss << entries[i].toJson();
        }
        oss << "]}";
        return oss.str();
    }

    std::string clearHistory() {
        std::lock_guard<std::mutex> lock(mutex_);
        history_.clear();
        return "{\"ok\":true,\"totalEntries\":0}";
    }

    // --- VALIDATION ---
    std::string runValidation() {
        std::lock_guard<std::mutex> lock(mutex_);
        lastValidation_ = Validator::runFullCheck(avl_, rb_, hash_, sortedRef_, currentTimestamp());
        if (lastValidation_.overallPass) ++successfulValidations_;
        std::string j = lastValidation_.toJson();
        if (!j.empty() && j.back() == '}') {
            j.pop_back();
            j += ",\"autoValidate\":" + std::string(autoValidate_ ? "true" : "false") + "}";
        }
        return j;
    }

    std::string setAutoValidate(bool enabled) {
        std::lock_guard<std::mutex> lock(mutex_);
        autoValidate_ = enabled;
        return "{\"ok\":true,\"autoValidate\":" + std::string(enabled ? "true" : "false") + "}";
    }

    // --- BENCHMARK ---
    std::string runBenchmark(const std::vector<size_t>& sizes, int iterations,
                             uint32_t seed, const std::string& order) {
        std::string normOrder = (order == "sequential" || order == "reverse") ? order : "random";
        auto result = BenchmarkEngine::runSuite(sizes, iterations, seed, normOrder);
        std::string j = result.toJson();
        {
            std::lock_guard<std::mutex> lock(mutex_);
            lastBenchmark_ = result;
            lastBenchmarkJson_ = j;
            hasBenchmark_ = true;
            // Cache latest benchmark to disk
            Storage::ensureDir(benchmarkCachePath_);
            std::ofstream ofs(benchmarkCachePath_, std::ios::trunc);
            if (ofs.is_open()) ofs << j;
        }
        return j;
    }

    std::string getLatestBenchmark() {
        std::lock_guard<std::mutex> lock(mutex_);
        return hasBenchmark_ ? lastBenchmarkJson_ : "null";
    }

    // --- VISUALIZER SANDBOX TREES (real C++ AVL & RB with step-by-step traces) ---
    std::string getVizTree(const std::string& type) {
        std::lock_guard<std::mutex> lock(mutex_);
        return getVizTreeUnlocked(type);
    }

    std::string vizInsert(const std::string& type, int id, const std::string& name, const std::string& dept) {
        std::lock_guard<std::mutex> lock(mutex_);
        Employee e;
        e.id = id;
        e.fullName = name.empty() ? ("Employee " + std::to_string(id)) : name;
        e.department = dept.empty() ? "Engineering" : dept;
        e.designation = "Member";
        e.age = 30;
        e.salary = 95000;
        e.email = "emp" + std::to_string(id) + "@corpindex.io";
        e.joiningDate = "2024-01-15";

        std::vector<TreeTraceStep> steps;
        bool ok = false;
        if (type == "rb") {
            ok = vizRb_.insertWithTrace(e, steps);
            auto c = vizRb_.getCounters();
            auto vr = vizRb_.validate();
            return "{\"ok\":" + std::string(ok ? "true" : "false") +
                   ",\"type\":\"rb\",\"size\":" + std::to_string(vizRb_.size()) +
                   ",\"height\":" + std::to_string(vizRb_.height()) +
                   ",\"blackHeight\":" + std::to_string(vr.blackHeight) +
                   ",\"valid\":" + (vr.valid ? "true" : "false") +
                   ",\"invariants\":{\"bstOrderOk\":" + (vr.bstOrderOk ? "true" : "false") +
                   ",\"rootBlackOk\":" + (vr.rootBlackOk ? "true" : "false") +
                   ",\"nilBlackOk\":" + (vr.nilBlackOk ? "true" : "false") +
                   ",\"noDoubleRedOk\":" + (vr.noDoubleRedOk ? "true" : "false") +
                   ",\"blackHeightOk\":" + (vr.blackHeightOk ? "true" : "false") +
                   ",\"parentLinksOk\":" + (vr.parentLinksOk ? "true" : "false") + "}" +
                   ",\"rotations\":" + std::to_string(c.rotations) +
                   ",\"left\":" + std::to_string(c.leftRotations) +
                   ",\"right\":" + std::to_string(c.rightRotations) +
                   ",\"recolorings\":" + std::to_string(c.recolorings) +
                   ",\"comparisons\":" + std::to_string(c.comparisons) +
                   ",\"tree\":" + vizRb_.toJson(20) +
                   ",\"steps\":" + traceToJson(steps) + "}";
        }
        ok = vizAvl_.insertWithTrace(e, steps);
        auto c = vizAvl_.getCounters();
        auto va = vizAvl_.validate();
        return "{\"ok\":" + std::string(ok ? "true" : "false") +
               ",\"type\":\"avl\",\"size\":" + std::to_string(vizAvl_.size()) +
               ",\"height\":" + std::to_string(vizAvl_.height()) +
               ",\"valid\":" + (va.valid ? "true" : "false") +
               ",\"invariants\":{\"bstOrderOk\":" + (va.bstOrderOk ? "true" : "false") +
               ",\"heightOk\":" + (va.heightOk ? "true" : "false") +
               ",\"balanceFactorOk\":" + (va.balanceFactorOk ? "true" : "false") + "}" +
               ",\"rotations\":" + std::to_string(c.rotations) +
               ",\"ll\":" + std::to_string(c.llRotations) +
               ",\"rr\":" + std::to_string(c.rrRotations) +
               ",\"lr\":" + std::to_string(c.lrRotations) +
               ",\"rl\":" + std::to_string(c.rlRotations) +
               ",\"comparisons\":" + std::to_string(c.comparisons) +
               ",\"tree\":" + vizAvl_.toJson(20) +
               ",\"steps\":" + traceToJson(steps) + "}";
    }

    std::string vizSearch(const std::string& type, int id) {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<TreeTraceStep> steps;
        const Employee* emp = nullptr;
        if (type == "rb") {
            emp = vizRb_.searchWithTrace(id, steps);
            auto c = vizRb_.getCounters();
            return "{\"found\":" + std::string(emp ? "true" : "false") +
                   ",\"employee\":" + (emp ? json::employeeToJson(*emp) : "null") +
                   ",\"comparisons\":" + std::to_string(c.comparisons) +
                   ",\"tree\":" + vizRb_.toJson(20) +
                   ",\"steps\":" + traceToJson(steps) + "}";
        }
        emp = vizAvl_.searchWithTrace(id, steps);
        auto c = vizAvl_.getCounters();
        return "{\"found\":" + std::string(emp ? "true" : "false") +
               ",\"employee\":" + (emp ? json::employeeToJson(*emp) : "null") +
               ",\"comparisons\":" + std::to_string(c.comparisons) +
               ",\"tree\":" + vizAvl_.toJson(20) +
               ",\"steps\":" + traceToJson(steps) + "}";
    }

    std::string vizDelete(const std::string& type, int id) {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<TreeTraceStep> steps;
        bool ok = false;
        if (type == "rb") {
            ok = vizRb_.removeWithTrace(id, steps);
            auto c = vizRb_.getCounters();
            auto vr = vizRb_.validate();
            return "{\"ok\":" + std::string(ok ? "true" : "false") +
                   ",\"type\":\"rb\",\"size\":" + std::to_string(vizRb_.size()) +
                   ",\"height\":" + std::to_string(vizRb_.height()) +
                   ",\"blackHeight\":" + std::to_string(vr.blackHeight) +
                   ",\"valid\":" + (vr.valid ? "true" : "false") +
                   ",\"invariants\":{\"bstOrderOk\":" + (vr.bstOrderOk ? "true" : "false") +
                   ",\"rootBlackOk\":" + (vr.rootBlackOk ? "true" : "false") +
                   ",\"nilBlackOk\":" + (vr.nilBlackOk ? "true" : "false") +
                   ",\"noDoubleRedOk\":" + (vr.noDoubleRedOk ? "true" : "false") +
                   ",\"blackHeightOk\":" + (vr.blackHeightOk ? "true" : "false") +
                   ",\"parentLinksOk\":" + (vr.parentLinksOk ? "true" : "false") + "}" +
                   ",\"rotations\":" + std::to_string(c.rotations) +
                   ",\"left\":" + std::to_string(c.leftRotations) +
                   ",\"right\":" + std::to_string(c.rightRotations) +
                   ",\"recolorings\":" + std::to_string(c.recolorings) +
                   ",\"comparisons\":" + std::to_string(c.comparisons) +
                   ",\"tree\":" + vizRb_.toJson(20) +
                   ",\"steps\":" + traceToJson(steps) + "}";
        }
        ok = vizAvl_.removeWithTrace(id, steps);
        auto c = vizAvl_.getCounters();
        auto va = vizAvl_.validate();
        return "{\"ok\":" + std::string(ok ? "true" : "false") +
               ",\"type\":\"avl\",\"size\":" + std::to_string(vizAvl_.size()) +
               ",\"height\":" + std::to_string(vizAvl_.height()) +
               ",\"valid\":" + (va.valid ? "true" : "false") +
               ",\"invariants\":{\"bstOrderOk\":" + (va.bstOrderOk ? "true" : "false") +
               ",\"heightOk\":" + (va.heightOk ? "true" : "false") +
               ",\"balanceFactorOk\":" + (va.balanceFactorOk ? "true" : "false") + "}" +
               ",\"rotations\":" + std::to_string(c.rotations) +
               ",\"ll\":" + std::to_string(c.llRotations) +
               ",\"rr\":" + std::to_string(c.rrRotations) +
               ",\"lr\":" + std::to_string(c.lrRotations) +
               ",\"rl\":" + std::to_string(c.rlRotations) +
               ",\"comparisons\":" + std::to_string(c.comparisons) +
               ",\"tree\":" + vizAvl_.toJson(20) +
               ",\"steps\":" + traceToJson(steps) + "}";
    }

    std::string vizPreset(const std::string& type, const std::string& preset) {
        std::lock_guard<std::mutex> lock(mutex_);
        auto loadSeq = [&](const std::vector<int>& ids) {
            if (type == "rb") {
                vizRb_.clear(); vizRb_.resetCounters();
                for (int id : ids) {
                    Employee e; e.id = id; e.fullName = "Node " + std::to_string(id);
                    e.department = "Engineering"; e.designation = "Demo"; e.age = 30;
                    e.salary = 90000; e.email = "n" + std::to_string(id) + "@corp.io"; e.joiningDate = "2024-01-01";
                    vizRb_.insert(e);
                }
            } else {
                vizAvl_.clear(); vizAvl_.resetCounters();
                for (int id : ids) {
                    Employee e; e.id = id; e.fullName = "Node " + std::to_string(id);
                    e.department = "Engineering"; e.designation = "Demo"; e.age = 30;
                    e.salary = 90000; e.email = "n" + std::to_string(id) + "@corp.io"; e.joiningDate = "2024-01-01";
                    vizAvl_.insert(e);
                }
            }
        };

        if (preset == "empty") {
            loadSeq({});
        } else if (preset == "ll") {
            loadSeq({30, 20}); // next insert 10 triggers LL!
        } else if (preset == "rr") {
            loadSeq({10, 20}); // next insert 30 triggers RR!
        } else if (preset == "lr") {
            loadSeq({30, 10}); // next insert 20 triggers LR!
        } else if (preset == "rl") {
            loadSeq({10, 30}); // next insert 20 triggers RL!
        } else if (preset == "rb_case1") {
            loadSeq({20, 10, 30}); // next insert 5 triggers red-uncle recolor!
        } else if (preset == "delete_rebalance") {
            if (type == "rb") {
                loadSeq({50, 30, 70, 20, 40, 60, 15, 25}); // deleting 40 triggers double-black RECOLOR + ROTATE_RIGHT!
            } else {
                loadSeq({50, 30, 70, 20, 40, 60, 15});     // deleting 60 triggers LL rotation at root #50!
            }
        } else if (preset == "main") {
            // Sync up to 31 actual employee records from the live backend index
            size_t limit = std::min<size_t>(sortedRef_.size(), 31);
            if (type == "rb") {
                vizRb_.clear(); vizRb_.resetCounters();
                for (size_t i = 0; i < limit; ++i) vizRb_.insert(sortedRef_[i]);
            } else {
                vizAvl_.clear(); vizAvl_.resetCounters();
                for (size_t i = 0; i < limit; ++i) vizAvl_.insert(sortedRef_[i]);
            }
        } else {
            if (type == "rb") {
                vizRb_.clear(); vizRb_.resetCounters();
                for (const auto& e : DataGenerator::sampleVisualizerEmployees()) vizRb_.insert(e);
            } else {
                vizAvl_.clear(); vizAvl_.resetCounters();
                for (const auto& e : DataGenerator::sampleVisualizerEmployees()) vizAvl_.insert(e);
            }
        }
        return getVizTreeUnlocked(type);
    }

private:
    std::string getVizTreeUnlocked(const std::string& type) {
        if (type == "rb") {
            auto c = vizRb_.getCounters();
            auto vr = vizRb_.validate();
            return "{\"type\":\"rb\",\"size\":" + std::to_string(vizRb_.size()) +
                   ",\"height\":" + std::to_string(vizRb_.height()) +
                   ",\"blackHeight\":" + std::to_string(vr.blackHeight) +
                   ",\"valid\":" + (vr.valid ? "true" : "false") +
                   ",\"invariants\":{\"bstOrderOk\":" + (vr.bstOrderOk ? "true" : "false") +
                   ",\"rootBlackOk\":" + (vr.rootBlackOk ? "true" : "false") +
                   ",\"nilBlackOk\":" + (vr.nilBlackOk ? "true" : "false") +
                   ",\"noDoubleRedOk\":" + (vr.noDoubleRedOk ? "true" : "false") +
                   ",\"blackHeightOk\":" + (vr.blackHeightOk ? "true" : "false") +
                   ",\"parentLinksOk\":" + (vr.parentLinksOk ? "true" : "false") + "}" +
                   ",\"rotations\":" + std::to_string(c.rotations) +
                   ",\"left\":" + std::to_string(c.leftRotations) +
                   ",\"right\":" + std::to_string(c.rightRotations) +
                   ",\"recolorings\":" + std::to_string(c.recolorings) +
                   ",\"comparisons\":" + std::to_string(c.comparisons) +
                   ",\"totalMainEmployees\":" + std::to_string(sortedRef_.size()) +
                   ",\"tree\":" + vizRb_.toJson(20) + "}";
        }
        auto c = vizAvl_.getCounters();
        auto va = vizAvl_.validate();
        return "{\"type\":\"avl\",\"size\":" + std::to_string(vizAvl_.size()) +
               ",\"height\":" + std::to_string(vizAvl_.height()) +
               ",\"valid\":" + (va.valid ? "true" : "false") +
               ",\"invariants\":{\"bstOrderOk\":" + (va.bstOrderOk ? "true" : "false") +
               ",\"heightOk\":" + (va.heightOk ? "true" : "false") +
               ",\"balanceFactorOk\":" + (va.balanceFactorOk ? "true" : "false") + "}" +
               ",\"rotations\":" + std::to_string(c.rotations) +
               ",\"ll\":" + std::to_string(c.llRotations) +
               ",\"rr\":" + std::to_string(c.rrRotations) +
               ",\"lr\":" + std::to_string(c.lrRotations) +
               ",\"rl\":" + std::to_string(c.rlRotations) +
               ",\"comparisons\":" + std::to_string(c.comparisons) +
               ",\"totalMainEmployees\":" + std::to_string(sortedRef_.size()) +
               ",\"tree\":" + vizAvl_.toJson(20) + "}";
    }
};

} // namespace empindex
