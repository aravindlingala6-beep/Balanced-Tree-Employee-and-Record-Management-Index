#include <fstream>
#include <iomanip>
#include <iostream>
#include <string>
#include <vector>
#include "BenchmarkEngine.hpp"
#include "Storage.hpp"

using namespace empindex;

int main(int argc, char** argv) {
    int iterations = 2;
    std::string order = "random";
    std::string outJson = "data/latest_benchmark.json";

    if (argc >= 2) iterations = std::max(1, std::stoi(argv[1]));
    if (argc >= 3) order = argv[2];
    if (argc >= 4) outJson = argv[3];

    auto sizes = BenchmarkEngine::defaultSizes();
    std::cout << "Running real C++17 benchmark suite (" << iterations << " iterations, order=" << order << ")...\n";
    std::cout << std::left
              << std::setw(9) << "Size"
              << std::setw(11) << "AVL Ins"
              << std::setw(11) << "RB Ins"
              << std::setw(11) << "HT Ins"
              << std::setw(11) << "AVL Srch"
              << std::setw(11) << "RB Srch"
              << std::setw(11) << "HT Srch"
              << std::setw(8) << "AVL H"
              << std::setw(8) << "RB H"
              << std::setw(10) << "AVL Rot"
              << std::setw(10) << "RB Rot" << "\n";
    std::cout << std::string(111, '-') << "\n";

    BenchmarkSuiteResult suite;
    suite.timestamp = currentTimestamp();
    suite.order = order;
    suite.iterations = iterations;
    suite.seed = 42;

    auto t0 = std::chrono::steady_clock::now();
    for (size_t sz : sizes) {
        int iters = (sz >= 200000 && iterations > 2) ? 2 : iterations;
        auto r = BenchmarkEngine::runSingleSize(sz, iters, 42, order);
        std::cout << std::left << std::fixed << std::setprecision(2)
                  << std::setw(9) << r.datasetSize
                  << std::setw(11) << r.avlInsertMs
                  << std::setw(11) << r.rbInsertMs
                  << std::setw(11) << r.hashInsertMs
                  << std::setw(11) << r.avlSearchMs
                  << std::setw(11) << r.rbSearchMs
                  << std::setw(11) << r.hashSearchMs
                  << std::setw(8) << r.avlHeight
                  << std::setw(8) << r.rbHeight
                  << std::setw(10) << (r.avlInsertRotations + r.avlDeleteRotations)
                  << std::setw(10) << (r.rbInsertRotations + r.rbDeleteRotations) << "\n";
        std::cout.flush();
        suite.rows.push_back(std::move(r));
    }
    auto t1 = std::chrono::steady_clock::now();
    suite.totalElapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

    Storage::ensureDir(outJson);
    std::ofstream ofs(outJson, std::ios::trunc);
    if (ofs.is_open()) {
        ofs << suite.toJson();
        std::cout << "\nSaved benchmark results to " << outJson
                  << " (total time: " << suite.totalElapsedMs << " ms)\n";
    }
    return 0;
}

