# Technical Report: Balanced-Tree Employee and Record Management Index

**Course:** Advanced Data Structures (ADS) — Project 18  
**Language / Stack:** C++17 (Manual Data Structures & HTTP/1.1 REST API), React 18, Vite 6, Tailwind CSS v4, Recharts  

---

## 1. Executive Summary

This report presents the design, implementation, audit, verification, and empirical performance evaluation of a **Balanced-Tree Employee and Record Management Index** capable of managing up to **300,000 employee records**. The system implements five core data structures from scratch in C++17—without `std::map`, `std::set`, or third-party balanced-tree libraries—and exposes them through a thread-safe HTTP/1.1 REST API powering an interactive React dashboard with 60fps animated tree rotation and recoloring visualizations.

---

## 2. Problem Statement & Objectives

Enterprise employee indexing systems must balance competing operational requirements:

1. **Fast point lookup** by unique Employee ID.
2. **Ordered reporting** sorted ascending by Employee ID.
3. **Range queries** over contiguous Employee ID intervals `[L, R]`.
4. **Frequent mutations** (insert, update, delete) and queued FIFO batch processing.
5. **Auditability** via change history tracking.
6. **Verified scalability** up to **300,000 records** under identical, reproducible workloads.

---

## 3. Data Structure Design & Invariants

### 3.1 AVL Tree (`backend/include/AVLTree.hpp`)
- **Node Layout:** `uint64_t uid` (immutable atomic ID for accurate UI diffing), `Employee data`, `left*`, `right*`, cached `int height`.
- **Balance Invariant:** $\text{BF}(v) = h(\text{left}) - h(\text{right}) \in \{-1, 0, +1\}$ for every node $v$.
- **Rebalancing:** Handles LL (single right), RR (single left), LR (left child then right parent), and RL (right child then left parent) on both insertion and deletion.
- **Height Bound:** $h \le 1.44 \log_2(n + 2) - 0.328$.
- **Trace Instrumentation:** Zero-overhead when `trace_ == nullptr` (disabled during benchmarks). Emits `START`, `COMPARE`, `INSERT`, `BALANCE`, `IMBALANCE`, `ROTATE_LL/RR/LR/RL`, `DELETE`, `FOUND`, `NOT_FOUND`, `DUPLICATE`, and `COMPLETE` with exact `pivotId` and `rotationDir`.

### 3.2 Red-Black Tree (`backend/include/RedBlackTree.hpp`)
- **Node Layout:** `uint64_t uid`, `Employee data`, `RBColor color` (`RED` / `BLACK`), `left*`, `right*`, `parent*`. Uses a single shared **BLACK NIL sentinel** replacing all null pointers.
- **Five Properties Enforced:**
  1. Every node is either RED or BLACK.
  2. The root node is always BLACK.
  3. Every NIL sentinel leaf is BLACK (with intact self-referencing links).
  4. No RED node has a RED child (no double-red violation).
  5. All simple paths from any node to descendant NIL leaves share identical **black height**.
- **Fix-up Guarantees:** Insertion requires at most **2 rotations**; deletion requires at most **3 rotations**.
- **Height Bound:** $h \le 2 \log_2(n + 1)$.
- **Trace Instrumentation:** Records double-red/double-black `IMBALANCE`, red-uncle/sibling `RECOLOR`, successor replacement `DELETE`, `ROTATE_LEFT/RIGHT` with `pivotId`/`rotationDir`, and final root/double-black absorption `RECOLOR`.

### 3.3 Separate-Chaining Hash Table (`backend/include/HashTable.hpp`)
- **Hashing:** SplitMix-inspired 64-bit integer mixing modulo bucket count.
- **Collision Resolution:** Singly linked bucket chains.
- **Dynamic Rehashing:** Rehashes to `2 * m + 1` buckets whenever load factor $\alpha = n/m > 0.75$.
- **Limitation:** Does not preserve key order; ordered reporting requires $O(n \log n)$ sorting and range queries require scanning all $m$ buckets ($O(n + m)$).

### 3.4 FIFO Batch Queue (`backend/include/BatchQueue.hpp`)
- Manual linked-list queue with `front_` and `rear_` pointers supporting $O(1)$ `enqueue` and `dequeue`.
- Flushes mixed `INSERT`, `UPDATE`, and `DELETE` operations synchronously across AVL, Red-Black, Hash Table, sorted reference vector, and History List.

### 3.5 Singly Linked Change History (`backend/include/HistoryList.hpp`)
- Head-inserted singly linked list (newest first) storing `entryId`, `employeeId`, `operation`, `previousValue`, `updatedValue`, and timestamp, with bounded memory trimming (`maxEntries = 5000`).

---

## 4. Verification, Audit & Test Suite

### 4.1 Codebase Audit Summary
- **Note on source spec:** The root file `ADS PROJECT` is empty (0 bytes); the audit was performed against the Project 18 requirements defined in `README.md`, `REPORT.md`, and `ProjectInfoPage.jsx`.
- **STL Restriction Check:** Confirmed zero `std::map`, `std::set`, `std::unordered_map`, or `std::unordered_set` substitutes in any data structure module (`HttpServer.hpp` uses `std::map` strictly for HTTP query/header parsing).
- **Bugs Identified & Fixed:**
  1. `EmployeesPage.jsx`: Fixed stale-closure bug where **Reset** called `setTimeout(() => load(1), 0)` and failed to clear active filter params.
  2. `ValidationPage.jsx`: Synced `autoValidate` state from `/api/validate` response so Testing Mode persists accurately across tab switches.
  3. `EmployeeManager.hpp`: Added missing `autoValidate_` check to `processBatchQueue()` and normalized `order` parameter in `runBenchmark()`.
  4. `BatchQueuePage.jsx`: Added `designation`, `age`, and `joiningDate` fields to the enqueue form.
  5. `AVLTree.hpp` / `RedBlackTree.hpp` / `TreeTrace.hpp`: Added immutable `uid` keys (eliminating React duplicate-key collisions during AVL two-child deletion), `pivotId`/`rotationDir` metadata, depth `20` serialization, and complete delete/balance/recolor trace emission.
  6. `TreeCanvas.jsx`: Upgraded to a 60fps `requestAnimationFrame` interpolation & diff engine with lockstep edge tracking, curved CW/CCW rotation arcs, smooth RGB color cross-fading (`R→B`/`B→R`), pan/zoom/fit-to-view, `L`/`R` edge labels, and hover tooltips.

### 4.2 Automated Test Results (`backend/bin/tests.exe`)
Executed after all fixes (**GCC `-std=c++17 -O3 -static`**):
- **Total Result:** **`49 PASSED, 0 FAILED`**
- Covers: empty/single-node trees, duplicate rejection, all 4 AVL rotation cases, sequential/reverse/random insertions (validated after every op), repeated updates, missing search, deleting every node (validated after every op), leaf/one-child/two-child/root deletes, range query edge cases, FIFO queue ordering, history list filtering, `INT_MIN`/`0`/`INT_MAX` keys, move constructor/assignment safety, interleaved trace operations, AVL `LR` pivot/direction/`uid` metadata, RB double-black fix-up traces, CSV quote/comma escaping round-trip, input validation rejection, and AVL two-child root deletion traces.
- **300,000-record Stress Test (`seed=2026`):**
  - `AVL`: `insert = 409.791 ms | height = 22 | rotations = 209,749 | valid = PASS`
  - `RB `: `insert = 368.397 ms | height = 22 | rotations = 175,051 | blackHeight = 12 | valid = PASS`
  - `HT `: `insert = 193.69 ms | loadFactor = 0.572188 | collisions = 116,299 | buckets = 524,303`
  - Followed by **30,000 random deletions**: AVL, Red-Black (incl. parent & NIL links), and Hash Table all **PASS**.

---

## 5. Benchmarking Methodology

- **Timer:** `std::chrono::steady_clock` (monotonic, high-resolution).
- **Sizes Tested:** 1,000 · 10,000 · 50,000 · 100,000 · 200,000 · 300,000 employees.
- **Workload Fairness:** Identical seeded ID sequences (`seed=42`), query sets (`min(n, 20000)`, 80% hit / 20% miss), updates (`min(max(n/5, 200), 10000)`), deletions (`min(max(n/5, 200), 10000)`), range bounds (middle 10% of ID space), and FIFO batch queues (`min(max(n/10, 100), 5000)`).
- **Hash Table Configuration:** Starts at `1,031` buckets with dynamic rehashing enabled at $\alpha > 0.75$ (realistic production behavior).
- **Zero Fabrication:** All charts, tables, and JSON/CSV exports read directly from actual C++ execution output stored in `backend/data/latest_benchmark.json` and `backend/data/sequential_benchmark.json`.

---

## 6. Empirical Results & Comparative Analysis

### 6.1 Random Input Order (`latest_benchmark.json`, `2026-12-22 13:06:51`, total `4690.77 ms`)
*3 iterations for 1K–100K; 2 iterations for 200K–300K.*

| Records | AVL Ins (ms) | RB Ins (ms) | HT Ins (ms) | AVL Srch (ms) | RB Srch (ms) | HT Srch (ms) | AVL Upd (ms) | RB Upd (ms) | HT Upd (ms) | AVL Del (ms) | RB Del (ms) | HT Del (ms) | AVL Rng (ms) | RB Rng (ms) | AVL Bat (ms) | RB Bat (ms) | HT Bat (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 0.258 | 0.256 | **0.157** | 0.058 | 0.060 | **0.014** | 0.029 | 0.021 | **0.009** | 0.044 | 0.040 | **0.011** | 0.029 | **0.016** | 0.022 | 0.018 | **0.011** |
| 10,000 | 3.991 | 3.189 | **1.446** | 1.387 | 1.444 | **0.292** | 0.525 | 0.595 | **0.250** | 0.818 | 0.599 | **0.223** | 0.282 | **0.164** | 0.404 | 0.329 | **0.175** |
| 50,000 | 29.261 | 22.695 | **12.081** | 4.993 | 6.013 | **0.695** | 4.091 | 4.272 | **1.457** | 7.761 | 5.841 | **1.410** | **1.206** | 1.356 | 2.974 | 2.054 | **1.013** |
| 100,000 | 70.225 | 86.489 | **24.638** | 7.475 | 6.875 | **0.884** | 6.343 | 5.449 | **1.845** | 9.536 | 12.927 | **2.017** | **2.525** | 2.840 | 4.581 | 2.770 | **1.160** |
| 200,000 | 182.355 | 173.295 | **68.456** | 9.223 | 12.338 | **0.883** | 8.250 | 8.483 | **1.492** | 12.022 | 10.080 | **1.549** | **5.569** | 6.474 | 4.774 | 3.769 | **1.597** |
| **300,000** | 353.442 | 245.915 | **95.302** | 12.965 | 14.489 | **1.069** | 8.448 | 11.062 | **1.650** | 14.458 | 12.281 | **2.184** | 9.671 | **7.517** | 5.279 | 3.418 | **1.551** |

| Records | Ideal log₂(n+1) | AVL H | RB H | AVL Rot (Ins/Del) | RB Rot (Ins/Del) | RB Recolors | AVL Cmp | RB Cmp | HT Cmp | HT Collisions | HT LF |
| ---: | ---: | ---: | ---: | :---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 9.97 | 12 | 12 | 698 / 63.3 | 574 / 64 | 2,293.7 | 28,694 | 28,546 | 1,480 | 301 | 0.485 |
| 10,000 | 13.29 | 16 | 16 | 6,997 / 737 | 5,823 / 650.7 | 23,106 | 392,397 | 390,027 | 16,787 | 4,002 | 0.606 |
| 50,000 | 15.61 | 19 | 19 | 34,961 / 3,637.3 | 29,141 / 3,225.3 | 115,767.7 | 1,569,023 | 1,585,158 | 48,558 | 21,238 | 0.379 |
| 100,000 | 16.61 | 20 | 20 | 70,062 / 3,563.7 | 58,235.3 / 3,165 | 231,460 | 2,851,962 | 2,856,684 | 76,483 | 42,595 | 0.379 |
| 200,000 | 17.61 | 21 | 21.5 | 139,552.5 / 3,612.5 | 116,616.5 / 3,169 | 463,530 | 5,507,164 | 5,530,206 | 132,845 | 85,274 | 0.379 |
| **300,000** | **18.19** | **22** | **22** | **210,095.5 / 3,560.5** | **175,121 / 3,152.5** | **695,437** | **8,285,159** | **8,313,248** | **182,224** | **122,678** | **0.568** |

### 6.2 Sequential Ascending Input (`sequential_benchmark.json`, `2026-12-22 13:06:56`, total `2060.50 ms`)
*2 iterations per size.*

| Records | AVL Ins (ms) | RB Ins (ms) | HT Ins (ms) | AVL Srch (ms) | RB Srch (ms) | HT Srch (ms) | AVL H | RB H | AVL Cmp | RB Cmp | HT Cmp |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 0.198 | 0.198 | **0.159** | 0.062 | 0.062 | **0.018** | 10 | 17 | 33,164 | 48,160 | 1,480 |
| 10,000 | 2.209 | 1.957 | **1.571** | 1.287 | 1.220 | **0.260** | 14 | 24 | 456,738 | 683,970 | 16,764 |
| 50,000 | 13.298 | **11.293** | 11.757 | 5.095 | 4.774 | **0.619** | 16 | 29 | 1,955,476 | 3,187,010 | 48,332 |
| 100,000 | 25.939 | **21.719** | 24.124 | 5.816 | 6.433 | **0.651** | 17 | 31 | 3,656,557 | 6,199,080 | 76,236 |
| 200,000 | 55.380 | **43.630** | 57.141 | 8.436 | 8.738 | **0.701** | 18 | 33 | 7,226,364 | 12,583,994 | 132,556 |
| **300,000** | 87.008 | **65.154** | 75.593 | 9.655 | 9.608 | **0.938** | **19** | **34** | **10,926,902** | **19,283,540** | **182,343** |

### 6.3 Key Observations
1. **Random-Order Rotations & Write Speed:** At 300K random records, **Red-Black** executed **16.6% fewer total rotations** than **AVL** (`178,274` vs `213,656`), making RB insert **30.4% faster** (`245.92 ms` vs `353.44 ms`) and delete **15.1% faster** (`12.28 ms` vs `14.46 ms`).
2. **Sorted-Order Height Divergence:** Under sorted ascending insertion at 300K, **AVL maintained height `19`** (within `0.81` of theoretical optimum `18.19`), whereas **Red-Black grew to height `34`** (~1.87× optimum), causing **76% more comparisons** (`19.28M` vs `10.93M`). Yet RB still inserted fastest (`65.15 ms`) thanks to rightmost-spine cache locality and no hash rehashing.
3. **Exact Lookup vs Ordered Range:** **Hash Table** dominated exact lookups by **~12×** over AVL and **~13.5×** over RB at 300K random (`1.07 ms` vs `12.97–14.49 ms` for 20,000 queries), while AVL and RB returned all **30,001 ordered range matches** in `7.52–9.67 ms`—a capability Hash Tables lack natively.

---

## 7. Conclusion

For enterprise record indexing that demands both instant ID lookups and ordered/range reporting, a **hybrid architecture** pairing a **Hash Table** ($O(1)$ point lookup) with a **Balanced BST** ($O(\log n + k)$ ordered traversal & range queries) delivers optimal overall throughput. Between balanced trees, **AVL Trees** provide superior worst-case height guarantees for lookup-heavy and sorted-input workloads, while **Red-Black Trees** excel under heavy write/delete churn with fewer structural rotations.
