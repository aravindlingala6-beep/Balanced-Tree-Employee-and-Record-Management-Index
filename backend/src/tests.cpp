#include <algorithm>
#include <cassert>
#include <chrono>
#include <climits>
#include <iostream>
#include <random>
#include <string>
#include <vector>
#include "AVLTree.hpp"
#include "RedBlackTree.hpp"
#include "HashTable.hpp"
#include "BatchQueue.hpp"
#include "HistoryList.hpp"
#include "DataGenerator.hpp"
#include "Validator.hpp"

using namespace empindex;

static int g_passed = 0;
static int g_failed = 0;

static void check(bool cond, const std::string& name, const std::string& detail = "") {
    if (cond) {
        ++g_passed;
        std::cout << "  [PASS] " << name << "\n";
    } else {
        ++g_failed;
        std::cout << "  [FAIL] " << name << (detail.empty() ? "" : (" -> " + detail)) << "\n";
    }
}

static Employee makeEmp(int id, const std::string& name = "", double salary = 75000.0) {
    Employee e;
    e.id = id;
    e.fullName = name.empty() ? ("Employee " + std::to_string(id)) : name;
    e.department = "Engineering";
    e.designation = "Software Engineer";
    e.age = 25 + (std::abs(id) % 30);
    e.salary = salary;
    e.email = "emp" + std::to_string(id) + "@corpindex.io";
    e.joiningDate = "2023-05-10";
    return e;
}

int main() {
    std::cout << "=========================================================\n";
    std::cout << "  Balanced-Tree Employee Index - Automated Test Suite\n";
    std::cout << "=========================================================\n\n";

    // 1. Empty tree
    {
        AVLTree avl;
        RedBlackTree rb;
        HashTable ht;
        check(avl.empty() && avl.height() == 0 && avl.validate().valid, "Empty AVL tree");
        check(rb.empty() && rb.height() == 0 && rb.validate().valid, "Empty Red-Black tree");
        check(avl.search(99) == nullptr && rb.search(99) == nullptr && ht.search(99) == nullptr,
              "Search on empty structures returns nullptr");
        check(!avl.remove(10) && !rb.remove(10) && !ht.remove(10),
              "Delete on empty structures returns false");
    }

    // 2. Single employee
    {
        AVLTree avl;
        RedBlackTree rb;
        HashTable ht;
        Employee e = makeEmp(42, "Alice Single");
        check(avl.insert(e) && rb.insert(e) && ht.insert(e), "Single employee insert");
        check(avl.size() == 1 && avl.height() == 1 && avl.validate().valid, "Single node AVL height=1 valid");
        check(rb.size() == 1 && rb.height() == 1 && rb.validate().valid, "Single node RB height=1 valid");
        check(avl.search(42) != nullptr && rb.search(42) != nullptr && ht.search(42) != nullptr, "Single node search");
        check(avl.remove(42) && rb.remove(42) && ht.remove(42), "Single node deletion");
        check(avl.empty() && rb.empty() && ht.empty(), "Structures empty after deleting single node");
    }

    // 3. Duplicate employee ID
    {
        AVLTree avl;
        RedBlackTree rb;
        HashTable ht;
        Employee e1 = makeEmp(101, "First");
        Employee e2 = makeEmp(101, "Duplicate");
        avl.insert(e1); rb.insert(e1); ht.insert(e1);
        check(!avl.insert(e2) && !rb.insert(e2) && !ht.insert(e2), "Duplicate ID rejected by all indexes");
        check(avl.search(101)->fullName == "First", "Original record preserved after duplicate rejection");
    }

    // 4. All 4 AVL Rotation Cases (LL, RR, LR, RL)
    {
        AVLTree ll;
        ll.insert(makeEmp(30)); ll.insert(makeEmp(20)); ll.insert(makeEmp(10));
        check(ll.height() == 2 && ll.getCounters().llRotations == 1 && ll.validate().valid,
              "AVL LL Rotation");

        AVLTree rr;
        rr.insert(makeEmp(10)); rr.insert(makeEmp(20)); rr.insert(makeEmp(30));
        check(rr.height() == 2 && rr.getCounters().rrRotations == 1 && rr.validate().valid,
              "AVL RR Rotation");

        AVLTree lr;
        lr.insert(makeEmp(30)); lr.insert(makeEmp(10)); lr.insert(makeEmp(20));
        check(lr.height() == 2 && lr.getCounters().lrRotations == 1 && lr.validate().valid,
              "AVL LR Rotation");

        AVLTree rl;
        rl.insert(makeEmp(10)); rl.insert(makeEmp(30)); rl.insert(makeEmp(20));
        check(rl.height() == 2 && rl.getCounters().rlRotations == 1 && rl.validate().valid,
              "AVL RL Rotation");
    }

    // 5. Sequential insertion (1..500)
    {
        AVLTree avl;
        RedBlackTree rb;
        HashTable ht;
        std::vector<Employee> ref;
        bool ok = true;
        for (int i = 1; i <= 500; ++i) {
            Employee e = makeEmp(i);
            avl.insert(e); rb.insert(e); ht.insert(e); ref.push_back(e);
            if (!avl.validate().valid || !rb.validate().valid) { ok = false; break; }
        }
        auto rep = Validator::runFullCheck(avl, rb, ht, ref);
        check(ok && rep.overallPass, "Sequential insertion (500 records) preserves all invariants");
    }

    // 6. Reverse-order insertion (500..1)
    {
        AVLTree avl;
        RedBlackTree rb;
        HashTable ht;
        std::vector<Employee> ref;
        bool ok = true;
        for (int i = 500; i >= 1; --i) {
            Employee e = makeEmp(i);
            avl.insert(e); rb.insert(e); ht.insert(e); ref.push_back(e);
            if (!avl.validate().valid || !rb.validate().valid) { ok = false; break; }
        }
        std::sort(ref.begin(), ref.end(), [](const Employee& a, const Employee& b){ return a.id < b.id; });
        auto rep = Validator::runFullCheck(avl, rb, ht, ref);
        check(ok && rep.overallPass, "Reverse-order insertion (500 records) preserves all invariants");
    }

    // 7. Random insertion + deletion + invariant check after EVERY op (seed 12345)
    {
        AVLTree avl;
        RedBlackTree rb;
        HashTable ht;
        std::vector<Employee> ref;
        auto ids = DataGenerator::generateIds(300, 12345, "random", 1);
        bool insOk = true;
        for (int id : ids) {
            Employee e = makeEmp(id);
            avl.insert(e); rb.insert(e); ht.insert(e);
            ref.push_back(e);
            if (!avl.validate().valid || !rb.validate().valid) { insOk = false; break; }
        }
        std::sort(ref.begin(), ref.end(), [](const Employee& a, const Employee& b){ return a.id < b.id; });
        check(insOk && Validator::runFullCheck(avl, rb, ht, ref).overallPass,
              "Random insertion (300 records, seed=12345) validated after every op");

        // Repeated updates
        std::mt19937 rng(777);
        for (int i = 0; i < 100; ++i) {
            int id = ids[rng() % ids.size()];
            Employee updated = makeEmp(id, "Updated_" + std::to_string(i), 90000.0 + i * 100);
            avl.update(updated); rb.update(updated); ht.update(updated);
            auto it = std::lower_bound(ref.begin(), ref.end(), id, [](const Employee& e, int k){ return e.id < k; });
            *it = updated;
        }
        check(Validator::runFullCheck(avl, rb, ht, ref).overallPass,
              "Repeated updates (100 ops) keep all indexes identical");

        // Missing search
        check(avl.search(999999) == nullptr && rb.search(999999) == nullptr && ht.search(999999) == nullptr,
              "Missing employee search returns nullptr");

        // Delete ALL nodes in random order validating after EVERY deletion
        std::shuffle(ids.begin(), ids.end(), rng);
        bool delOk = true;
        for (int id : ids) {
            avl.remove(id); rb.remove(id); ht.remove(id);
            auto it = std::lower_bound(ref.begin(), ref.end(), id, [](const Employee& e, int k){ return e.id < k; });
            if (it != ref.end() && it->id == id) ref.erase(it);
            if (!avl.validate().valid || !rb.validate().valid) { delOk = false; break; }
        }
        check(delOk && avl.empty() && rb.empty() && ht.empty(),
              "Delete all 300 nodes validated after every deletion");
    }

    // 8. Deletion cases: root, leaf, one child, two children
    {
        AVLTree avl;
        RedBlackTree rb;
        for (int id : {50, 30, 70, 20, 40, 60, 80, 15, 65}) {
            avl.insert(makeEmp(id));
            rb.insert(makeEmp(id));
        }
        // Leaf
        check(avl.remove(15) && rb.remove(15) && avl.validate().valid && rb.validate().valid, "Delete leaf node (15)");
        // One child (60 has right child 65)
        check(avl.remove(60) && rb.remove(60) && avl.validate().valid && rb.validate().valid, "Delete one-child node (60)");
        // Two children (30 has 20 & 40)
        check(avl.remove(30) && rb.remove(30) && avl.validate().valid && rb.validate().valid, "Delete two-children node (30)");
        // Root (50)
        check(avl.remove(50) && rb.remove(50) && avl.validate().valid && rb.validate().valid, "Delete root node (50)");
    }

    // 9. Range query edge cases
    {
        AVLTree avl;
        RedBlackTree rb;
        for (int id = 10; id <= 100; id += 10) {
            avl.insert(makeEmp(id));
            rb.insert(makeEmp(id));
        }
        auto r1 = avl.rangeQuery(25, 75);
        auto r2 = rb.rangeQuery(25, 75);
        check(r1.size() == 5 && r2.size() == 5 && r1.front().id == 30 && r1.back().id == 70,
              "Range query [25, 75] returns exact 5 ordered records");
        check(avl.rangeQuery(80, 20).empty() && rb.rangeQuery(80, 20).empty(),
              "Inverted range query [80, 20] returns empty");
        check(avl.rangeQuery(1000, 2000).empty() && rb.rangeQuery(1000, 2000).empty(),
              "Out-of-bounds range query returns empty");
    }

    // 10. Batch Queue & History Linked List
    {
        BatchQueue q;
        BatchOperation op1; op1.type = BatchOpType::INSERT; op1.employee = makeEmp(1);
        BatchOperation op2; op2.type = BatchOpType::UPDATE; op2.employee = makeEmp(1, "New", 99999);
        BatchOperation op3; op3.type = BatchOpType::DELETE_OP; op3.targetId = 1;
        q.enqueue(op1); q.enqueue(op2); q.enqueue(op3);
        BatchOperation out;
        bool fifoOk = (q.size() == 3) && q.dequeue(out) && out.type == BatchOpType::INSERT &&
                      q.dequeue(out) && out.type == BatchOpType::UPDATE &&
                      q.dequeue(out) && out.type == BatchOpType::DELETE_OP && q.empty();
        check(fifoOk, "BatchQueue preserves strict FIFO ordering");

        HistoryList hist;
        hist.add(10, "INSERT", "None", "Emp 10");
        hist.add(20, "INSERT", "None", "Emp 20");
        hist.add(10, "UPDATE", "Emp 10", "Emp 10 updated");
        check(hist.size() == 3 && hist.getByEmployeeId(10).size() == 2 &&
              hist.getAll().front().operation == "UPDATE",
              "HistoryList records newest-first & filters by Employee ID");
    }

    // 11. LARGE-SCALE STRESS TEST: 300,000 records!
    {
        std::cout << "\n  Running 300,000-record stress test (seed=2026)...\n";
        using Clock = std::chrono::steady_clock;
        const size_t N = 300000;
        auto ids = DataGenerator::generateIds(N, 2026, "random", 1);

        AVLTree avl;
        RedBlackTree rb;
        HashTable ht(65537, true);

        auto t0 = Clock::now();
        for (int id : ids) avl.insert(makeEmp(id));
        auto t1 = Clock::now();
        double avlInsMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

        t0 = Clock::now();
        for (int id : ids) rb.insert(makeEmp(id));
        t1 = Clock::now();
        double rbInsMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

        t0 = Clock::now();
        for (int id : ids) ht.insert(makeEmp(id));
        t1 = Clock::now();
        double htInsMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

        auto av = avl.validate();
        auto rv = rb.validate();

        std::cout << "    AVL: insert=" << avlInsMs << " ms | height=" << avl.height()
                  << " | rotations=" << avl.getCounters().rotations << " | valid=" << (av.valid ? "PASS" : "FAIL") << "\n";
        std::cout << "    RB : insert=" << rbInsMs << " ms | height=" << rb.height()
                  << " | rotations=" << rb.getCounters().rotations << " | blackHeight=" << rv.blackHeight
                  << " | valid=" << (rv.valid ? "PASS" : "FAIL") << "\n";
        std::cout << "    HT : insert=" << htInsMs << " ms | loadFactor=" << ht.loadFactor()
                  << " | collisions=" << ht.collisions() << " | buckets=" << ht.bucketCount() << "\n";

        check(av.valid && av.nodeCount == N, "300,000-record AVL invariants PASS");
        check(rv.valid && rv.nodeCount == N, "300,000-record Red-Black invariants PASS");
        check(ht.size() == N, "300,000-record HashTable holds all unique keys");
        check(avl.height() <= rb.height() + 2, "AVL height strictly <= RB height + 2 at 300K");

        // Delete 30,000 random records and re-validate
        std::mt19937 rng(99);
        std::shuffle(ids.begin(), ids.end(), rng);
        for (size_t i = 0; i < 30000; ++i) {
            avl.remove(ids[i]);
            rb.remove(ids[i]);
            ht.remove(ids[i]);
        }
        auto av2 = avl.validate();
        auto rv2 = rb.validate();
        check(av2.valid && av2.nodeCount == N - 30000, "AVL valid after 30,000 deletions from 300K");
        check(rv2.valid && rv2.parentLinksOk && rv2.nilIntegrityOk && rv2.nodeCount == N - 30000,
              "Red-Black valid (incl. parent & NIL links) after 30,000 deletions from 300K");
        check(ht.size() == N - 30000, "HashTable size consistent after 30,000 deletions");
    }

    // 12. Extreme keys (INT_MIN / INT_MAX), move semantics, trace safety & interleaved delete/re-insert
    {
        AVLTree avl;
        RedBlackTree rb;
        avl.insert(makeEmp(INT_MIN, "Min Key"));
        avl.insert(makeEmp(0, "Zero Key"));
        avl.insert(makeEmp(INT_MAX, "Max Key"));
        rb.insert(makeEmp(INT_MIN, "Min Key"));
        rb.insert(makeEmp(0, "Zero Key"));
        rb.insert(makeEmp(INT_MAX, "Max Key"));
        check(avl.validate().valid && rb.validate().valid && rb.validate().parentLinksOk &&
              avl.search(INT_MIN) && avl.search(INT_MAX) && rb.search(INT_MIN) && rb.search(INT_MAX),
              "Extreme INT_MIN / 0 / INT_MAX keys handled without overflow");

        // Move constructor & move assignment safety
        AVLTree avlMoved(std::move(avl));
        RedBlackTree rbMoved(std::move(rb));
        check(avl.empty() && avl.validate().valid && avlMoved.size() == 3 && avlMoved.validate().valid,
              "AVLTree move constructor leaves moved-from tree valid and empty");
        check(rb.empty() && rb.validate().valid && rb.validate().nilIntegrityOk &&
              rbMoved.size() == 3 && rbMoved.validate().valid && rbMoved.validate().parentLinksOk,
              "RedBlackTree move constructor leaves valid empty NIL sentinel");

        AVLTree avlAssigned;
        avlAssigned.insert(makeEmp(7));
        avlAssigned = std::move(avlMoved);
        RedBlackTree rbAssigned;
        rbAssigned.insert(makeEmp(7));
        rbAssigned = std::move(rbMoved);
        check(avlAssigned.size() == 3 && avlAssigned.validate().valid && avlMoved.empty(),
              "AVLTree move assignment frees previous nodes cleanly");
        check(rbAssigned.size() == 3 && rbAssigned.validate().valid && rbMoved.empty() && rbMoved.validate().nilIntegrityOk,
              "RedBlackTree move assignment frees previous nodes & keeps sentinel valid");

        // Interleaved insert / delete / re-insert + trace methods
        AVLTree trAvl;
        RedBlackTree trRb;
        std::vector<TreeTraceStep> steps;
        bool traceOk = true;
        for (int round = 0; round < 3; ++round) {
            for (int k : {50, 25, 75, 10, 30, 60, 90, 5, 15, 27, 35}) {
                trAvl.insertWithTrace(makeEmp(k), steps);
                if (steps.empty() || !trAvl.validate().valid) traceOk = false;
                trRb.insertWithTrace(makeEmp(k), steps);
                if (steps.empty() || !trRb.validate().valid || !trRb.validate().parentLinksOk || !trRb.validate().nilIntegrityOk) traceOk = false;
            }
            // Duplicate with trace
            bool dupA = trAvl.insertWithTrace(makeEmp(50), steps);
            bool dupR = trRb.insertWithTrace(makeEmp(50), steps);
            if (dupA || dupR) traceOk = false;

            // Search with trace
            if (!trAvl.searchWithTrace(27, steps) || !trRb.searchWithTrace(27, steps)) traceOk = false;
            if (trAvl.searchWithTrace(999, steps) || trRb.searchWithTrace(999, steps)) traceOk = false;

            // Delete all with trace (mixed root, 2-child, 1-child, leaf)
            for (int k : {50, 25, 90, 10, 75, 60, 30, 5, 15, 27, 35}) {
                trAvl.removeWithTrace(k, steps);
                trRb.removeWithTrace(k, steps);
                if (!trAvl.validate().valid || !trRb.validate().valid ||
                    !trRb.validate().parentLinksOk || !trRb.validate().nilIntegrityOk) {
                    traceOk = false;
                }
            }
            if (!trAvl.empty() || !trRb.empty()) traceOk = false;
        }
        check(traceOk, "3x interleaved insert/duplicate/search/delete-all with traces & full invariant checks");
    }

    // 11. Trace metadata (pivotId / rotationDir / uid) & validation / CSV round-trip
    {
        AVLTree avlLR;
        std::vector<TreeTraceStep> st;
        avlLR.insert(makeEmp(30));
        avlLR.insert(makeEmp(10));
        avlLR.insertWithTrace(makeEmp(20), st);
        bool sawLeftPivot = false, sawRightPivot = false, allHaveUid = true;
        for (const auto& s : st) {
            if (s.action == "ROTATE_LR" && s.pivotId == 10 && s.rotationDir == "LEFT") sawLeftPivot = true;
            if (s.action == "ROTATE_LR" && s.pivotId == 30 && s.rotationDir == "RIGHT") sawRightPivot = true;
            if (s.treeJson.find("\"uid\":") == std::string::npos) allHaveUid = false;
        }
        check(sawLeftPivot && sawRightPivot && allHaveUid && avlLR.validate().valid,
              "AVL LR trace emits accurate pivotId, rotationDir & uid metadata");

        RedBlackTree rbDel;
        for (int k : {50, 30, 70, 20, 40, 60, 15, 25}) rbDel.insert(makeEmp(k));
        rbDel.removeWithTrace(40, st);
        bool sawImb = false, sawRec = false, sawRot = false;
        for (const auto& s : st) {
            if (s.action == "IMBALANCE") sawImb = true;
            if (s.action == "RECOLOR") sawRec = true;
            if (s.action == "ROTATE_RIGHT" && s.pivotId > 0 && s.rotationDir == "RIGHT") sawRot = true;
        }
        check(sawImb && sawRec && sawRot && rbDel.validate().valid && rbDel.validate().parentLinksOk,
              "RB delete fix-up trace emits double-black IMBALANCE, RECOLOR & ROTATE_RIGHT");

        Employee quoted = makeEmp(777, "Doe, \"Jane\"");
        std::string row = quoted.toCsvRow();
        Employee parsed;
        std::string err;
        check(Employee::fromCsvLine(row, parsed, err) && parsed.equals(quoted),
              "CSV escaping & round-trip parsing handles commas and quotes");

        Employee badAge = makeEmp(1); badAge.age = 15;
        Employee badEmail = makeEmp(2); badEmail.email = "not-an-email";
        Employee badDate = makeEmp(3); badDate.joiningDate = "2024-02-30";
        Employee badSal = makeEmp(4); badSal.salary = -10.0;
        check(!Employee::validate(badAge, err) && !Employee::validate(badEmail, err) &&
              !Employee::validate(badDate, err) && !Employee::validate(badSal, err),
              "Employee validation rejects bad age, email, leap-day date & negative salary");

        AVLTree avlTwoChild;
        for (int k : {50, 30, 70, 20, 40, 60, 80}) avlTwoChild.insert(makeEmp(k));
        avlTwoChild.removeWithTrace(50, st);
        check(avlTwoChild.validate().valid && avlTwoChild.size() == 6 && !avlTwoChild.search(50),
              "AVL two-child root delete trace preserves invariants & removes target");
    }

    std::cout << "\n=========================================================\n";
    std::cout << "  RESULTS: " << g_passed << " PASSED, " << g_failed << " FAILED\n";
    std::cout << "=========================================================\n";
    return g_failed == 0 ? 0 : 1;
}

