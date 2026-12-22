#pragma once

#include <algorithm>
#include <sstream>
#include <string>
#include <vector>
#include "AVLTree.hpp"
#include "RedBlackTree.hpp"
#include "HashTable.hpp"
#include "Employee.hpp"
#include "JsonUtil.hpp"

namespace empindex {

struct FullValidationReport {
    bool overallPass = true;
    std::string timestamp;
    size_t expectedCount = 0;
    AVLValidationResult avl;
    RBValidationResult rb;
    bool hashMatchesRef = true;
    bool avlMatchesRef = true;
    bool rbMatchesRef = true;
    bool rangeQueryMatchesRef = true;
    std::vector<std::string> referenceErrors;
    std::string note;

    std::string toJson() const {
        auto vecStrJson = [](const std::vector<std::string>& v) {
            std::ostringstream os;
            os << "[";
            for (size_t i = 0; i < v.size(); ++i) {
                if (i > 0) os << ",";
                os << json::quote(v[i]);
            }
            os << "]";
            return os.str();
        };

        std::ostringstream oss;
        oss << "{\"overallPass\":" << (overallPass ? "true" : "false")
            << ",\"status\":" << json::quote(overallPass ? "PASS" : "FAIL")
            << ",\"timestamp\":" << json::quote(timestamp)
            << ",\"expectedCount\":" << expectedCount
            << ",\"avl\":{"
            << "\"valid\":" << (avl.valid ? "true" : "false")
            << ",\"bstOrderOk\":" << (avl.bstOrderOk ? "true" : "false")
            << ",\"heightOk\":" << (avl.heightOk ? "true" : "false")
            << ",\"balanceFactorOk\":" << (avl.balanceFactorOk ? "true" : "false")
            << ",\"nodeCount\":" << avl.nodeCount
            << ",\"treeHeight\":" << avl.treeHeight
            << ",\"errors\":" << vecStrJson(avl.errors)
            << "},"
            << "\"rb\":{"
            << "\"valid\":" << (rb.valid ? "true" : "false")
            << ",\"bstOrderOk\":" << (rb.bstOrderOk ? "true" : "false")
            << ",\"rootBlackOk\":" << (rb.rootBlackOk ? "true" : "false")
            << ",\"nilBlackOk\":" << (rb.nilBlackOk ? "true" : "false")
            << ",\"nilIntegrityOk\":" << (rb.nilIntegrityOk ? "true" : "false")
            << ",\"parentLinksOk\":" << (rb.parentLinksOk ? "true" : "false")
            << ",\"noDoubleRedOk\":" << (rb.noDoubleRedOk ? "true" : "false")
            << ",\"blackHeightOk\":" << (rb.blackHeightOk ? "true" : "false")
            << ",\"nodeCount\":" << rb.nodeCount
            << ",\"treeHeight\":" << rb.treeHeight
            << ",\"blackHeight\":" << rb.blackHeight
            << ",\"errors\":" << vecStrJson(rb.errors)
            << "},"
            << "\"reference\":{"
            << "\"avlMatchesRef\":" << (avlMatchesRef ? "true" : "false")
            << ",\"rbMatchesRef\":" << (rbMatchesRef ? "true" : "false")
            << ",\"hashMatchesRef\":" << (hashMatchesRef ? "true" : "false")
            << ",\"rangeQueryMatchesRef\":" << (rangeQueryMatchesRef ? "true" : "false")
            << ",\"errors\":" << vecStrJson(referenceErrors)
            << "},"
            << "\"note\":" << json::quote(note)
            << "}";
        return oss.str();
    }
};

class Validator {
public:
    static FullValidationReport runFullCheck(const AVLTree& avl,
                                             const RedBlackTree& rb,
                                             const HashTable& hash,
                                             const std::vector<Employee>& sortedRef,
                                             const std::string& ts = "") {
        FullValidationReport rep;
        rep.timestamp = ts;
        rep.expectedCount = sortedRef.size();
        rep.avl = avl.validate();
        rep.rb = rb.validate();

        // Sanity-check that sortedRef itself is strictly ascending without duplicate IDs
        bool refSortedOk = true;
        for (size_t i = 1; i < sortedRef.size(); ++i) {
            if (sortedRef[i].id <= sortedRef[i - 1].id) {
                refSortedOk = false;
                if (rep.referenceErrors.size() < 20) {
                    rep.referenceErrors.push_back("Reference dataset is not strictly sorted/unique at index " +
                                                  std::to_string(i) + " (ID " + std::to_string(sortedRef[i].id) + ")");
                }
                break;
            }
        }

        // Compare AVL inorder against sorted reference
        auto avlRecords = avl.inorder();
        if (avlRecords.size() != sortedRef.size()) {
            rep.avlMatchesRef = false;
            rep.referenceErrors.push_back("AVL size " + std::to_string(avlRecords.size()) +
                                          " != reference size " + std::to_string(sortedRef.size()));
        } else {
            for (size_t i = 0; i < sortedRef.size(); ++i) {
                if (!avlRecords[i].equals(sortedRef[i])) {
                    rep.avlMatchesRef = false;
                    if (rep.referenceErrors.size() < 20) {
                        rep.referenceErrors.push_back("AVL record mismatch at index " + std::to_string(i) +
                                                      " (expected ID " + std::to_string(sortedRef[i].id) +
                                                      ", got " + std::to_string(avlRecords[i].id) + ")");
                    }
                    break;
                }
            }
        }

        // Compare RB inorder against sorted reference
        auto rbRecords = rb.inorder();
        if (rbRecords.size() != sortedRef.size()) {
            rep.rbMatchesRef = false;
            rep.referenceErrors.push_back("RB size " + std::to_string(rbRecords.size()) +
                                          " != reference size " + std::to_string(sortedRef.size()));
        } else {
            for (size_t i = 0; i < sortedRef.size(); ++i) {
                if (!rbRecords[i].equals(sortedRef[i])) {
                    rep.rbMatchesRef = false;
                    if (rep.referenceErrors.size() < 20) {
                        rep.referenceErrors.push_back("RB record mismatch at index " + std::to_string(i) +
                                                      " (expected ID " + std::to_string(sortedRef[i].id) +
                                                      ", got " + std::to_string(rbRecords[i].id) + ")");
                    }
                    break;
                }
            }
        }

        // Compare Hash table contents against sorted reference
        if (hash.size() != sortedRef.size()) {
            rep.hashMatchesRef = false;
            rep.referenceErrors.push_back("Hash Table size " + std::to_string(hash.size()) +
                                          " != reference size " + std::to_string(sortedRef.size()));
        } else {
            for (size_t i = 0; i < sortedRef.size(); ++i) {
                const Employee* found = hash.search(sortedRef[i].id);
                if (!found || !found->equals(sortedRef[i])) {
                    rep.hashMatchesRef = false;
                    if (rep.referenceErrors.size() < 20) {
                        rep.referenceErrors.push_back("Hash Table mismatch for ID " + std::to_string(sortedRef[i].id));
                    }
                    break;
                }
            }
        }

        // Verify range query matches reference slice
        if (!sortedRef.empty()) {
            size_t loIdx = sortedRef.size() / 4;
            size_t hiIdx = (sortedRef.size() * 3) / 4;
            int lowId = sortedRef[loIdx].id;
            int highId = sortedRef[hiIdx].id;

            std::vector<Employee> refRange;
            for (const auto& e : sortedRef) {
                if (e.id >= lowId && e.id <= highId) refRange.push_back(e);
            }
            auto avlRange = avl.rangeQuery(lowId, highId);
            auto rbRange = rb.rangeQuery(lowId, highId);

            if (avlRange.size() != refRange.size() || rbRange.size() != refRange.size()) {
                rep.rangeQueryMatchesRef = false;
                rep.referenceErrors.push_back("Range query size mismatch for [" + std::to_string(lowId) +
                                              ", " + std::to_string(highId) + "]");
            } else {
                for (size_t i = 0; i < refRange.size(); ++i) {
                    if (!avlRange[i].equals(refRange[i]) || !rbRange[i].equals(refRange[i])) {
                        rep.rangeQueryMatchesRef = false;
                        rep.referenceErrors.push_back("Range query content mismatch at offset " + std::to_string(i));
                        break;
                    }
                }
            }
        }

        rep.overallPass = rep.avl.valid && rep.rb.valid && refSortedOk &&
                          rep.avlMatchesRef && rep.rbMatchesRef &&
                          rep.hashMatchesRef && rep.rangeQueryMatchesRef;
        rep.note = rep.overallPass
            ? "All AVL invariants, all 5 Red-Black properties, Hash Table lookups, and range queries matched the sorted reference dataset."
            : "One or more invariant or cross-index consistency checks failed.";
        return rep;
    }
};

} // namespace empindex

