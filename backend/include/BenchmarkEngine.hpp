#pragma once

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <random>
#include <sstream>
#include <string>
#include <vector>
#include "AVLTree.hpp"
#include "RedBlackTree.hpp"
#include "HashTable.hpp"
#include "DataGenerator.hpp"
#include "BatchQueue.hpp"
#include "JsonUtil.hpp"
#include "HistoryList.hpp"

namespace empindex {

struct BenchmarkRow {
    size_t datasetSize = 0;
    int iterations = 1;
    std::string order = "random";

    // Average times in milliseconds
    double avlInsertMs = 0, rbInsertMs = 0, hashInsertMs = 0;
    double avlSearchMs = 0, rbSearchMs = 0, hashSearchMs = 0;
    double avlUpdateMs = 0, rbUpdateMs = 0, hashUpdateMs = 0;
    double avlDeleteMs = 0, rbDeleteMs = 0, hashDeleteMs = 0;
    double avlRangeMs = 0, rbRangeMs = 0;
    double avlBatchMs = 0, rbBatchMs = 0, hashBatchMs = 0;

    // Structural & operational metrics (averaged across iterations)
    double avlHeight = 0, rbHeight = 0;
    double avlInsertRotations = 0, rbInsertRotations = 0;
    double avlDeleteRotations = 0, rbDeleteRotations = 0;
    double rbRecolorings = 0;
    double avlComparisons = 0, rbComparisons = 0, hashComparisons = 0;
    double hashCollisions = 0, hashLoadFactor = 0;

    size_t queryCount = 0;
    size_t updateCount = 0;
    size_t deleteCount = 0;
    size_t rangeMatches = 0;

    static std::string winner2(double a, double b, const std::string& na, const std::string& nb) {
        return a <= b ? na : nb;
    }

    static std::string winner3(double a, double b, double c,
                               const std::string& na, const std::string& nb, const std::string& nc) {
        if (a <= b && a <= c) return na;
        if (b <= a && b <= c) return nb;
        return nc;
    }

    std::string toJson() const {
        std::ostringstream oss;
        oss << "{\"datasetSize\":" << datasetSize
            << ",\"iterations\":" << iterations
            << ",\"order\":" << json::quote(order)
            << ",\"queryCount\":" << queryCount
            << ",\"updateCount\":" << updateCount
            << ",\"deleteCount\":" << deleteCount
            << ",\"rangeMatches\":" << rangeMatches
            << ",\"insertMs\":{\"avl\":" << json::num(avlInsertMs, 3)
            << ",\"rb\":" << json::num(rbInsertMs, 3)
            << ",\"hash\":" << json::num(hashInsertMs, 3)
            << ",\"winner\":" << json::quote(winner3(avlInsertMs, rbInsertMs, hashInsertMs, "AVL Tree", "Red-Black Tree", "Hash Table")) << "}"
            << ",\"searchMs\":{\"avl\":" << json::num(avlSearchMs, 3)
            << ",\"rb\":" << json::num(rbSearchMs, 3)
            << ",\"hash\":" << json::num(hashSearchMs, 3)
            << ",\"winner\":" << json::quote(winner3(avlSearchMs, rbSearchMs, hashSearchMs, "AVL Tree", "Red-Black Tree", "Hash Table")) << "}"
            << ",\"updateMs\":{\"avl\":" << json::num(avlUpdateMs, 3)
            << ",\"rb\":" << json::num(rbUpdateMs, 3)
            << ",\"hash\":" << json::num(hashUpdateMs, 3)
            << ",\"winner\":" << json::quote(winner3(avlUpdateMs, rbUpdateMs, hashUpdateMs, "AVL Tree", "Red-Black Tree", "Hash Table")) << "}"
            << ",\"deleteMs\":{\"avl\":" << json::num(avlDeleteMs, 3)
            << ",\"rb\":" << json::num(rbDeleteMs, 3)
            << ",\"hash\":" << json::num(hashDeleteMs, 3)
            << ",\"winner\":" << json::quote(winner3(avlDeleteMs, rbDeleteMs, hashDeleteMs, "AVL Tree", "Red-Black Tree", "Hash Table")) << "}"
            << ",\"rangeMs\":{\"avl\":" << json::num(avlRangeMs, 3)
            << ",\"rb\":" << json::num(rbRangeMs, 3)
            << ",\"hash\":null"
            << ",\"winner\":" << json::quote(winner2(avlRangeMs, rbRangeMs, "AVL Tree", "Red-Black Tree")) << "}"
            << ",\"batchMs\":{\"avl\":" << json::num(avlBatchMs, 3)
            << ",\"rb\":" << json::num(rbBatchMs, 3)
            << ",\"hash\":" << json::num(hashBatchMs, 3)
            << ",\"winner\":" << json::quote(winner3(avlBatchMs, rbBatchMs, hashBatchMs, "AVL Tree", "Red-Black Tree", "Hash Table")) << "}"
            << ",\"height\":{\"avl\":" << json::num(avlHeight, 2)
            << ",\"rb\":" << json::num(rbHeight, 2)
            << ",\"idealLog2\":" << json::num(std::log2(static_cast<double>(datasetSize) + 1.0), 2) << "}"
            << ",\"rotations\":{\"avlInsert\":" << json::num(avlInsertRotations, 1)
            << ",\"rbInsert\":" << json::num(rbInsertRotations, 1)
            << ",\"avlDelete\":" << json::num(avlDeleteRotations, 1)
            << ",\"rbDelete\":" << json::num(rbDeleteRotations, 1)
            << ",\"avlTotal\":" << json::num(avlInsertRotations + avlDeleteRotations, 1)
            << ",\"rbTotal\":" << json::num(rbInsertRotations + rbDeleteRotations, 1)
            << ",\"rbRecolorings\":" << json::num(rbRecolorings, 1) << "}"
            << ",\"comparisons\":{\"avl\":" << json::num(avlComparisons, 0)
            << ",\"rb\":" << json::num(rbComparisons, 0)
            << ",\"hash\":" << json::num(hashComparisons, 0) << "}"
            << ",\"hashStats\":{\"collisions\":" << json::num(hashCollisions, 0)
            << ",\"loadFactor\":" << json::num(hashLoadFactor, 3) << "}"
            << "}";
        return oss.str();
    }
};

struct BenchmarkSuiteResult {
    std::string timestamp;
    std::string order;
    int iterations = 1;
    uint32_t seed = 42;
    double totalElapsedMs = 0;
    std::vector<BenchmarkRow> rows;

    std::string toJson() const {
        std::ostringstream oss;
        oss << "{\"timestamp\":" << json::quote(timestamp)
            << ",\"order\":" << json::quote(order)
            << ",\"iterations\":" << iterations
            << ",\"seed\":" << seed
            << ",\"totalElapsedMs\":" << json::num(totalElapsedMs, 2)
            << ",\"rows\":[";
        for (size_t i = 0; i < rows.size(); ++i) {
            if (i > 0) oss << ",";
            oss << rows[i].toJson();
        }
        oss << "]}";
        return oss.str();
    }
};

class BenchmarkEngine {
private:
    using Clock = std::chrono::steady_clock;

    static double elapsedMs(Clock::time_point t0, Clock::time_point t1) {
        return std::chrono::duration<double, std::milli>(t1 - t0).count();
    }

    static Employee makeLightEmployee(int id) {
        Employee e;
        e.id = id;
        e.fullName = "Emp" + std::to_string(id);
        e.department = "Engineering";
        e.designation = "Engineer";
        e.age = 25 + (id % 35);
        e.salary = 60000.0 + (id % 90000);
        e.email = "e" + std::to_string(id) + "@corp.io";
        e.joiningDate = "2022-01-15";
        return e;
    }

public:
    static std::vector<size_t> defaultSizes() {
        return {1000, 10000, 50000, 100000, 200000, 300000};
    }

    static BenchmarkRow runSingleSize(size_t n, int iterations = 2,
                                      uint32_t seed = 42,
                                      const std::string& order = "random") {
        BenchmarkRow row;
        row.datasetSize = n;
        row.iterations = std::max(1, iterations);
        row.order = order;

        const size_t queryCount = std::min<size_t>(n, 20000);
        const size_t updateCount = std::min<size_t>(std::max<size_t>(n / 5, 200), 10000);
        const size_t deleteCount = std::min<size_t>(std::max<size_t>(n / 5, 200), 10000);
        const size_t batchCount = std::min<size_t>(std::max<size_t>(n / 10, 100), 5000);

        row.queryCount = queryCount;
        row.updateCount = updateCount;
        row.deleteCount = deleteCount;

        for (int iter = 0; iter < row.iterations; ++iter) {
            uint32_t iterSeed = seed + static_cast<uint32_t>(iter * 9973);
            std::mt19937 rng(iterSeed);

            // Generate identical ID sequence for fair comparison
            auto insertIds = DataGenerator::generateIds(n, iterSeed, order, 1);

            std::vector<Employee> dataset;
            dataset.reserve(n);
            for (int id : insertIds) {
                dataset.push_back(makeLightEmployee(id));
            }

            // Prepare query IDs (80% hit, 20% miss)
            std::vector<int> queryIds(queryCount);
            for (size_t i = 0; i < queryCount; ++i) {
                if (i % 5 == 0) {
                    queryIds[i] = static_cast<int>(n + 10000 + (rng() % 10000));
                } else {
                    queryIds[i] = insertIds[rng() % n];
                }
            }

            // Prepare update IDs & modified employees
            std::vector<Employee> updates;
            updates.reserve(updateCount);
            for (size_t i = 0; i < updateCount; ++i) {
                Employee e = dataset[rng() % n];
                e.salary += 5500.0;
                e.designation = "Senior Engineer";
                updates.push_back(std::move(e));
            }

            // Prepare distinct delete IDs
            std::vector<int> shuffled = insertIds;
            std::shuffle(shuffled.begin(), shuffled.end(), rng);
            std::vector<int> deleteIds(shuffled.begin(), shuffled.begin() + static_cast<ptrdiff_t>(deleteCount));

            // Range query covering ~10% of ID space
            int rangeLow = static_cast<int>(n * 0.45);
            int rangeHigh = static_cast<int>(n * 0.55);

            // Prepare batch operations (mix of insert, update, delete)
            std::vector<BatchOperation> batchOps;
            batchOps.reserve(batchCount);
            for (size_t i = 0; i < batchCount; ++i) {
                BatchOperation op;
                if (i % 3 == 0) {
                    op.type = BatchOpType::INSERT;
                    op.employee = makeLightEmployee(static_cast<int>(n + 500000 + i));
                    op.targetId = op.employee.id;
                } else if (i % 3 == 1) {
                    op.type = BatchOpType::UPDATE;
                    op.employee = makeLightEmployee(insertIds[i % n]);
                    op.employee.salary += 2500.0;
                    op.targetId = op.employee.id;
                } else {
                    op.type = BatchOpType::DELETE_OP;
                    op.targetId = insertIds[(i + 7) % n];
                }
                batchOps.push_back(std::move(op));
            }

            // Pre-size hash table to avoid measuring weird resize cliffs unfairly?
            // Use realistic default dynamic resizing starting at a modest prime, OR standard auto-rehash.
            AVLTree avl;
            RedBlackTree rb;
            HashTable hash(1031, true);

            // --- 1. INSERTION ---
            auto t0 = Clock::now();
            for (const auto& e : dataset) avl.insert(e);
            auto t1 = Clock::now();
            row.avlInsertMs += elapsedMs(t0, t1);
            row.avlHeight += avl.height();
            row.avlInsertRotations += avl.getCounters().rotations;
            row.avlComparisons += avl.getCounters().comparisons;

            t0 = Clock::now();
            for (const auto& e : dataset) rb.insert(e);
            t1 = Clock::now();
            row.rbInsertMs += elapsedMs(t0, t1);
            row.rbHeight += rb.height();
            row.rbInsertRotations += rb.getCounters().rotations;
            row.rbRecolorings += rb.getCounters().recolorings;
            row.rbComparisons += rb.getCounters().comparisons;

            t0 = Clock::now();
            for (const auto& e : dataset) hash.insert(e);
            t1 = Clock::now();
            row.hashInsertMs += elapsedMs(t0, t1);
            row.hashCollisions += hash.collisions();
            row.hashLoadFactor += hash.loadFactor();
            row.hashComparisons += hash.comparisons();

            // --- 2. SEARCH ---
            volatile size_t sink = 0;
            avl.resetCounters();
            t0 = Clock::now();
            for (int id : queryIds) { if (avl.search(id)) sink = sink + 1; }
            t1 = Clock::now();
            row.avlSearchMs += elapsedMs(t0, t1);
            row.avlComparisons += avl.getCounters().comparisons;

            rb.resetCounters();
            t0 = Clock::now();
            for (int id : queryIds) { if (rb.search(id)) sink = sink + 1; }
            t1 = Clock::now();
            row.rbSearchMs += elapsedMs(t0, t1);
            row.rbComparisons += rb.getCounters().comparisons;

            hash.resetCounters();
            t0 = Clock::now();
            for (int id : queryIds) { if (hash.search(id)) sink = sink + 1; }
            t1 = Clock::now();
            row.hashSearchMs += elapsedMs(t0, t1);
            row.hashComparisons += hash.comparisons();

            // --- 3. UPDATE ---
            t0 = Clock::now();
            for (const auto& e : updates) avl.update(e);
            t1 = Clock::now();
            row.avlUpdateMs += elapsedMs(t0, t1);

            t0 = Clock::now();
            for (const auto& e : updates) rb.update(e);
            t1 = Clock::now();
            row.rbUpdateMs += elapsedMs(t0, t1);

            t0 = Clock::now();
            for (const auto& e : updates) hash.update(e);
            t1 = Clock::now();
            row.hashUpdateMs += elapsedMs(t0, t1);

            // --- 4. RANGE QUERY ---
            t0 = Clock::now();
            auto rAvl = avl.rangeQuery(rangeLow, rangeHigh);
            t1 = Clock::now();
            row.avlRangeMs += elapsedMs(t0, t1);
            row.rangeMatches = rAvl.size();

            t0 = Clock::now();
            auto rRb = rb.rangeQuery(rangeLow, rangeHigh);
            t1 = Clock::now();
            row.rbRangeMs += elapsedMs(t0, t1);
            (void)rRb;

            // --- 5. DELETION ---
            avl.resetCounters();
            t0 = Clock::now();
            for (int id : deleteIds) avl.remove(id);
            t1 = Clock::now();
            row.avlDeleteMs += elapsedMs(t0, t1);
            row.avlDeleteRotations += avl.getCounters().rotations;

            rb.resetCounters();
            t0 = Clock::now();
            for (int id : deleteIds) rb.remove(id);
            t1 = Clock::now();
            row.rbDeleteMs += elapsedMs(t0, t1);
            row.rbDeleteRotations += rb.getCounters().rotations;

            t0 = Clock::now();
            for (int id : deleteIds) hash.remove(id);
            t1 = Clock::now();
            row.hashDeleteMs += elapsedMs(t0, t1);

            // --- 6. BATCH UPDATE QUEUE PROCESSING ---
            {
                BatchQueue qAvl;
                for (const auto& op : batchOps) qAvl.enqueue(op);
                BatchOperation cur;
                t0 = Clock::now();
                while (qAvl.dequeue(cur)) {
                    if (cur.type == BatchOpType::INSERT) avl.insert(cur.employee);
                    else if (cur.type == BatchOpType::UPDATE) avl.update(cur.employee);
                    else avl.remove(cur.targetId);
                }
                t1 = Clock::now();
                row.avlBatchMs += elapsedMs(t0, t1);
            }
            {
                BatchQueue qRb;
                for (const auto& op : batchOps) qRb.enqueue(op);
                BatchOperation cur;
                t0 = Clock::now();
                while (qRb.dequeue(cur)) {
                    if (cur.type == BatchOpType::INSERT) rb.insert(cur.employee);
                    else if (cur.type == BatchOpType::UPDATE) rb.update(cur.employee);
                    else rb.remove(cur.targetId);
                }
                t1 = Clock::now();
                row.rbBatchMs += elapsedMs(t0, t1);
            }
            {
                BatchQueue qHash;
                for (const auto& op : batchOps) qHash.enqueue(op);
                BatchOperation cur;
                t0 = Clock::now();
                while (qHash.dequeue(cur)) {
                    if (cur.type == BatchOpType::INSERT) hash.insert(cur.employee);
                    else if (cur.type == BatchOpType::UPDATE) hash.update(cur.employee);
                    else hash.remove(cur.targetId);
                }
                t1 = Clock::now();
                row.hashBatchMs += elapsedMs(t0, t1);
            }
        }

        double inv = 1.0 / static_cast<double>(row.iterations);
        row.avlInsertMs *= inv; row.rbInsertMs *= inv; row.hashInsertMs *= inv;
        row.avlSearchMs *= inv; row.rbSearchMs *= inv; row.hashSearchMs *= inv;
        row.avlUpdateMs *= inv; row.rbUpdateMs *= inv; row.hashUpdateMs *= inv;
        row.avlDeleteMs *= inv; row.rbDeleteMs *= inv; row.hashDeleteMs *= inv;
        row.avlRangeMs *= inv; row.rbRangeMs *= inv;
        row.avlBatchMs *= inv; row.rbBatchMs *= inv; row.hashBatchMs *= inv;
        row.avlHeight *= inv; row.rbHeight *= inv;
        row.avlInsertRotations *= inv; row.rbInsertRotations *= inv;
        row.avlDeleteRotations *= inv; row.rbDeleteRotations *= inv;
        row.rbRecolorings *= inv;
        row.avlComparisons *= inv; row.rbComparisons *= inv; row.hashComparisons *= inv;
        row.hashCollisions *= inv; row.hashLoadFactor *= inv;

        return row;
    }

    static BenchmarkSuiteResult runSuite(const std::vector<size_t>& sizes,
                                         int iterations = 2,
                                         uint32_t seed = 42,
                                         const std::string& order = "random") {
        BenchmarkSuiteResult suite;
        suite.timestamp = currentTimestamp();
        suite.order = order;
        suite.iterations = std::max(1, iterations);
        suite.seed = seed;

        auto tStart = Clock::now();
        for (size_t sz : sizes) {
            if (sz < 10) continue;
            if (sz > 300000) sz = 300000;
            // For 200K/300K, cap default iterations cleanly if requested > 2 to stay responsive
            int iters = (sz >= 200000 && iterations > 2) ? 2 : iterations;
            suite.rows.push_back(runSingleSize(sz, iters, seed, order));
        }
        auto tEnd = Clock::now();
        suite.totalElapsedMs = elapsedMs(tStart, tEnd);
        return suite;
    }
};

} // namespace empindex

