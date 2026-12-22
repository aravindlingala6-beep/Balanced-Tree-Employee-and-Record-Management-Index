# Balanced-Tree Employee and Record Management Index

**Project 18 · Advanced Data Structures (ADS)**  
A production-grade academic full-stack system implementing **AVL Trees**, **Red-Black Trees**, a **Separate-Chaining Hash Table**, a **FIFO Batch Queue**, and a **Singly Linked Change History List** completely from scratch in **C++17**, connected via a lightweight HTTP/1.1 REST API to a **React 18 + Vite 6 + Tailwind CSS v4 + Recharts** dashboard.

---

## Abstract

This project evaluates the real-world trade-offs between **AVL Trees**, **Red-Black Trees**, and **Hash Tables** when indexing up to **300,000 employee records** under mixed enterprise workloads: exact-key lookup, ordered reporting, ID range queries, updates, deletions, and FIFO batch mutations. All core tree and auxiliary data structures are manually implemented in C++17 without `std::map`, `std::set`, or external balanced-tree libraries. Every benchmark figure, invariant check, and animated tree rotation/recoloring step originates directly from real C++ execution.

---

## Objectives & Requirements Coverage

| Requirement | Implementation | Status |
| --- | --- | :---: |
| Manual C++17 **AVL Tree** (LL/RR/LR/RL, height, BF, counters) | `backend/include/AVLTree.hpp` | PASS |
| Manual C++17 **Red-Black Tree** (BLACK NIL sentinel, 5 invariants) | `backend/include/RedBlackTree.hpp` | PASS |
| Manual C++17 **Hash Table** (separate chaining, SplitMix hash, auto-rehash at 0.75) | `backend/include/HashTable.hpp` | PASS |
| Manual **FIFO Batch Queue** (linked list, mixed insert/update/delete) | `backend/include/BatchQueue.hpp` | PASS |
| Manual **Change History List** (singly linked list, newest-first, ID filter) | `backend/include/HistoryList.hpp` | PASS |
| Zero `std::map` / `std::set` substitutes for core indexes | Audited across `backend/` (only `HttpServer.hpp` uses `std::map` for HTTP headers/query) | PASS |
| CSV persistence, bulk import/export & strict input validation | `Employee.hpp`, `Storage.hpp`, `EmployeesPage.jsx` | PASS |
| Independent sorted-reference & invariant validator | `Validator.hpp`, `ValidationPage.jsx` | PASS |
| Real `std::chrono::steady_clock` benchmarks (1K–300K, identical datasets) | `BenchmarkEngine.hpp`, `benchmark_cli.cpp`, `BenchmarkPage.jsx` | PASS |
| Interactive animated tree visualizers (rotations, recoloring, balancing) | `TreeCanvas.jsx`, `AVLVisualizerPage.jsx`, `RBVisualizerPage.jsx` | PASS |
| Automated unit + 300K stress test suite | `backend/src/tests.cpp` (**49 PASSED, 0 FAILED**) | PASS |

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Core Algorithms & Backend** | C++17, Manual AVL Tree, Manual Red-Black Tree, Manual Hash Table, Manual Queue, Manual Singly Linked List, `std::chrono`, Winsock2 / POSIX HTTP/1.1 REST Server |
| **Storage & Data** | Atomic CSV persistence (`backend/data/employees.csv`), CSV Import/Export, Deterministic synthetic generator (`std::mt19937`) up to 300,000 records |
| **Frontend Dashboard** | React 18, Vite 6, Tailwind CSS v4, Recharts, Lucide React, 60fps `requestAnimationFrame` SVG `TreeCanvas` |

---

## System Architecture

```text
┌────────────────────────────────────────────────────────────────────┐
│                   React 18 + Vite + Tailwind UI                    │
│  Dashboard · Employees · AVL Viz · RB Viz · Hash · Batch · History │
│           Benchmarks · Validation & Testing · Project Info         │
└───────────────────────────────┬────────────────────────────────────┘
                                │ HTTP/1.1 JSON REST (/api/*)
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│              C++17 REST API Server (HttpServer.hpp)                │
│                   EmployeeManager (Thread-Safe)                    │
├───────────────┬───────────────┬───────────────┬────────────────────┤
│   AVLTree     │ RedBlackTree  │   HashTable   │ Sorted Reference   │
│ (LL/RR/LR/RL) │ (NIL Sentinel)│(Sep. Chaining)│  (std::vector)     │
├───────────────┴───────────────┴───────────────┴────────────────────┤
│ BatchQueue (FIFO Linked List) · HistoryList (Singly Linked List)   │
│ Validator · BenchmarkEngine (chrono) · Storage (Atomic CSV)        │
└────────────────────────────────────────────────────────────────────┘
```

---

## Project Structure

```text
ADS  PROJECT/
├── backend/
│   ├── include/
│   │   ├── Employee.hpp          # Record struct, validation, CSV parse/escape
│   │   ├── JsonUtil.hpp          # Zero-dependency JSON parser & serializer
│   │   ├── TreeTrace.hpp         # Trace step struct (uid, pivotId, rotationDir)
│   │   ├── AVLTree.hpp           # Manual AVL Tree + validator + trace recorder
│   │   ├── RedBlackTree.hpp      # Manual RB Tree (NIL sentinel) + validator + trace
│   │   ├── HashTable.hpp         # Manual separate-chaining hash table + stats
│   │   ├── BatchQueue.hpp        # Manual FIFO linked-list queue
│   │   ├── HistoryList.hpp       # Manual singly linked list change history
│   │   ├── DataGenerator.hpp     # Deterministic dataset generator (up to 300K)
│   │   ├── Storage.hpp           # Atomic CSV persistence & bulk import/export
│   │   ├── Validator.hpp         # AVL, RB, Hash & reference dataset validator
│   │   ├── BenchmarkEngine.hpp   # Multi-iteration chrono benchmark suite
│   │   ├── EmployeeManager.hpp   # Unified coordinator & visualizer sandboxes
│   │   └── HttpServer.hpp        # Cross-platform HTTP/1.1 REST API server
│   ├── src/
│   │   ├── main.cpp              # REST server entrypoint (port 8080)
│   │   ├── tests.cpp             # 49-assertion unit & 300K stress test suite
│   │   └── benchmark_cli.cpp     # Standalone CLI benchmark runner
│   ├── data/
│   │   ├── employees.csv         # Persisted employee records
│   │   ├── latest_benchmark.json # Cached random-order 1K–300K benchmark run
│   │   └── sequential_benchmark.json # Cached sequential-order 1K–300K run
│   ├── build.ps1                 # Windows PowerShell build script
│   ├── Makefile                  # Linux / macOS / MSYS2 Makefile
│   └── CMakeLists.txt            # CMake configuration
├── frontend/
│   ├── src/
│   │   ├── api.js                # REST client talking to C++ backend
│   │   ├── components/           # Sidebar, StatCard, StatusBadge, Modal, Toast, TreeCanvas
│   │   └── pages/                # All 10 dashboard pages
│   ├── package.json
│   └── vite.config.js
├── start.ps1                     # Launches C++ backend + React frontend together
├── REPORT.md                     # Technical report & empirical analysis
└── README.md
```

---

## Interactive Tree Visualizers

Both **AVL Visualizer** and **Red-Black Visualizer** render live snapshots directly from C++17 `AVLTree` and `RedBlackTree` instances:
- **60fps `requestAnimationFrame` SVG Engine (`TreeCanvas.jsx`)**:
  - Immutable backend node `uid` keys prevent React duplicate-key collisions during AVL two-child deletion and animate RB successor relinking smoothly.
  - Lockstep edge interpolation keeps lines attached to parent/child centers on every frame and highlights rewired edges in purple during rotations.
  - Curved **`↻ RIGHT` (CW)** / **`↺ LEFT` (CCW)** arc overlays centered on the exact backend `pivotId` (dashed rose preview on `IMBALANCE`, solid purple sweep on `ROTATE_*`).
  - Smooth RGB cross-fade between `RED` and `BLACK` with animated `R→B` / `B→R` badges on recoloring, flashing AVL BF/height pills, emerald `NEW` pop-in rings, and fading delete ghosts.
  - Drag to pan, `Ctrl`+scroll to zoom, **Fit to View**, toggle **`L`/`R` edge labels**, hover tooltips, and clickable **Inorder (Sorted)** chips.
- **Interactive Controls**: Department selector, **Random** unique ID insert, **Animate Sequence** (comma-separated keys inserted and animated sequentially against C++), **Sync** refresh, **Employees** preset (loads up to 31 real records from the main backend index), curated rotation/recolor/delete demos (`LL`, `RR`, `LR`, `RL`, `Red Uncle`, `Triangle`, `Line`, `Delete Demo`), speed-matched playback (`0.5×`–`2×`), and keyboard shortcuts (`Space`, `←`, `→`, `Esc`).

---

## Time & Structural Complexity Table

| Operation / Metric | AVL Tree | Red-Black Tree | Hash Table (Chaining) |
| --- | --- | --- | --- |
| Insert | $O(\log n)$ | $O(\log n)$ | $O(1)$ avg / $O(n)$ worst |
| Search (by ID) | $O(\log n)$ | $O(\log n)$ | $O(1)$ avg / $O(n)$ worst |
| Update (by ID) | $O(\log n)$ | $O(\log n)$ | $O(1)$ avg / $O(n)$ worst |
| Delete | $O(\log n)$ | $O(\log n)$ | $O(1)$ avg / $O(n)$ worst |
| Ordered Traversal | $O(n)$ | $O(n)$ | Not supported ($O(n \log n)$ sort) |
| Range Query `[L, R]` | $O(\log n + k)$ | $O(\log n + k)$ | $O(n)$ full bucket scan |
| Maximum Height | $\le 1.44 \log_2(n + 2)$ | $\le 2 \log_2(n + 1)$ | N/A |
| Max Rotations (Insert) | $\le 2$ | $\le 2$ | N/A |
| Max Rotations (Delete) | $O(\log n)$ | $\le 3$ | N/A |
| Space Complexity | $O(n)$ | $O(n)$ | $O(n + m)$ |

---

## Build, Run & Test Instructions

### Prerequisites
- **C++17 compiler:** MinGW-w64 / WinLibs `g++` (Windows) or `g++` / `clang++` (Linux/macOS)
- **Node.js 18+** and `npm`

### 1. Compile the C++17 Backend
**Windows (PowerShell):**
```powershell
.\backend\build.ps1
```
**Linux / macOS / MSYS2:**
```bash
cd backend && make all
```

### 2. Run the Automated Test Suite (Includes 300K Stress Test)
```powershell
.\backend\bin\tests.exe
```

### 3. Run the CLI Benchmark Suite (1K → 300K Records)
```powershell
.\backend\bin\benchmark.exe 3 random backend/data/latest_benchmark.json
.\backend\bin\benchmark.exe 2 sequential backend/data/sequential_benchmark.json
```

### 4. Start Full-Stack Application
```powershell
.\start.ps1
```
Or manually in two terminals:
```powershell
# Terminal 1 (Backend on :8080)
cd backend; .\bin\server.exe 8080

# Terminal 2 (Frontend on :5173)
cd frontend; npm install; npm run dev
```
Open **http://localhost:5173** in your browser.

---

## Verified Test & Benchmark Results

All numbers below were measured **directly on this machine** using `-std=c++17 -O3 -static` and `std::chrono::steady_clock`.

### Automated Test Suite (`tests.exe`)
```text
RESULTS: 49 PASSED, 0 FAILED

300,000-record stress test (seed=2026):
  AVL: insert=409.791 ms | height=22 | rotations=209749 | valid=PASS
  RB : insert=368.397 ms | height=22 | rotations=175051 | blackHeight=12 | valid=PASS
  HT : insert=193.69 ms | loadFactor=0.572188 | collisions=116299 | buckets=524303
  + 30,000 random deletions: AVL=PASS, RB=PASS, HashTable=PASS
```

### Random Order Benchmark (`latest_benchmark.json`, `2026-12-22 13:06:51`, `seed=42`, total `4690.77 ms`)

*(3 iterations for 1K–100K; 2 iterations for 200K–300K.)*

| Records | AVL Ins | RB Ins | HT Ins | AVL Srch | RB Srch | HT Srch | AVL Upd | RB Upd | HT Upd | AVL Del | RB Del | HT Del | AVL Rng | RB Rng | AVL Bat | RB Bat | HT Bat | H (A/R) | Rot (A/R) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :---: |
| 1,000 | 0.258 | 0.256 | **0.157** | 0.058 | 0.060 | **0.014** | 0.029 | 0.021 | **0.009** | 0.044 | 0.040 | **0.011** | 0.029 | **0.016** | 0.022 | 0.018 | **0.011** | 12/12 | 761/638 |
| 10,000 | 3.991 | 3.189 | **1.446** | 1.387 | 1.444 | **0.292** | 0.525 | 0.595 | **0.250** | 0.818 | 0.599 | **0.223** | 0.282 | **0.164** | 0.404 | 0.329 | **0.175** | 16/16 | 7,734/6,474 |
| 50,000 | 29.261 | 22.695 | **12.081** | 4.993 | 6.013 | **0.695** | 4.091 | 4.272 | **1.457** | 7.761 | 5.841 | **1.410** | **1.206** | 1.356 | 2.974 | 2.054 | **1.013** | 19/19 | 38,598/32,366 |
| 100,000 | 70.225 | 86.489 | **24.638** | 7.475 | 6.875 | **0.884** | 6.343 | 5.449 | **1.845** | 9.536 | 12.927 | **2.017** | **2.525** | 2.840 | 4.581 | 2.770 | **1.160** | 20/20 | 73,626/61,400 |
| 200,000 | 182.355 | 173.295 | **68.456** | 9.223 | 12.338 | **0.883** | 8.250 | 8.483 | **1.492** | 12.022 | 10.080 | **1.549** | **5.569** | 6.474 | 4.774 | 3.769 | **1.597** | 21/21.5 | 143,165/119,786 |
| **300,000** | 353.442 | 245.915 | **95.302** | 12.965 | 14.489 | **1.069** | 8.448 | 11.062 | **1.650** | 14.458 | 12.281 | **2.184** | 9.671 | **7.517** | 5.279 | 3.418 | **1.551** | **22/22** | **213,656/178,274** |

### Sequential Ascending Highlights (300,000 records, `sequential_benchmark.json`)
- **AVL Tree**: height `19` (ideal $\log_2(300{,}001) = 18.19$), insert `87.008 ms`, search `9.655 ms`, comparisons `10,926,902`.
- **Red-Black Tree**: height `34` (nearly $2 \log_2 n$), insert **`65.154 ms`**, search `9.608 ms`, comparisons `19,283,540`, recolorings `1,499,823`.
- **Hash Table**: insert `75.593 ms`, search **`0.938 ms`**, comparisons `182,343`.

---

## Audit & Bug Fixes Applied

During the final Project 18 audit, the following bugs were identified and resolved:
1. **`EmployeesPage.jsx` Reset Filter Stale Closure**: Reset button invoked `setTimeout(() => load(1), 0)`, querying stale filter values. Fixed by accepting explicit filter overrides in `load(targetPage, overrides)`.
2. **`ValidationPage.jsx` Auto-Validate State Sync**: Toggling Testing Mode Auto-Validate reset to `OFF` visually when switching tabs even though C++ kept it enabled. Fixed by returning `autoValidate` from `runValidation()` and syncing UI state on mount.
3. **`EmployeeManager.hpp` Batch Queue Auto-Validation**: `processBatchQueue()` skipped the `autoValidate_` check performed by single-record CRUD operations. Added post-batch validation when Testing Mode is enabled.
4. **`EmployeeManager.hpp` Benchmark Order Validation**: Normalized `order` parameter strictly to `"random" | "sequential" | "reverse"`.
5. **`BatchQueuePage.jsx` Missing Form Fields**: Added `designation`, `age`, and `joiningDate` inputs to the Enqueue Operation form.
6. **Visualizer Identity & Trace Accuracy**: Added immutable `uid`, `pivotId`, and `rotationDir` metadata across `AVLTree`, `RedBlackTree`, and `TreeTrace` plus 60fps `TreeCanvas` animation engine.
7. **Benchmark UI Completeness**: Added single-size workload breakdown chart, complete timing table (including HT Update/Delete & Batch), structural/hash metrics table, log/linear comparison scale toggle, and CSV/JSON export.
8. **Expanded Test Coverage**: Added 5 unit tests covering trace pivot/direction/UID metadata, RB double-black fix-up traces, CSV escaping/round-trip, employee validation rejection, and AVL two-child deletion traces (**49/49 PASS**).
