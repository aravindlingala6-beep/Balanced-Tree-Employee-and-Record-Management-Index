#pragma once

#include <algorithm>
#include <atomic>
#include <cstdint>
#include <functional>
#include <sstream>
#include <string>
#include <vector>
#include "Employee.hpp"
#include "JsonUtil.hpp"
#include "TreeTrace.hpp"

namespace empindex {

struct AVLNode {
    uint64_t uid = 0;
    Employee data;
    AVLNode* left = nullptr;
    AVLNode* right = nullptr;
    int height = 1;

    static uint64_t nextUid() {
        static std::atomic<uint64_t> counter{1};
        return counter.fetch_add(1, std::memory_order_relaxed);
    }

    explicit AVLNode(const Employee& emp) : uid(nextUid()), data(emp) {}
};

struct AVLValidationResult {
    bool valid = true;
    bool bstOrderOk = true;
    bool heightOk = true;
    bool balanceFactorOk = true;
    size_t nodeCount = 0;
    int treeHeight = 0;
    std::vector<std::string> errors;
};

struct AVLCounters {
    uint64_t comparisons = 0;
    uint64_t rotations = 0;
    uint64_t llRotations = 0;
    uint64_t rrRotations = 0;
    uint64_t lrRotations = 0;
    uint64_t rlRotations = 0;
};

class AVLTree {
private:
    AVLNode* root_ = nullptr;
    size_t size_ = 0;
    mutable AVLCounters counters_;

    // Optional trace recording (disabled during benchmarks for zero overhead)
    mutable std::vector<TreeTraceStep>* trace_ = nullptr;

    struct TraceScope {
        std::vector<TreeTraceStep>** slot;
        explicit TraceScope(std::vector<TreeTraceStep>** s, std::vector<TreeTraceStep>* t) : slot(s) {
            *slot = t;
        }
        ~TraceScope() { *slot = nullptr; }
        TraceScope(const TraceScope&) = delete;
        TraceScope& operator=(const TraceScope&) = delete;
    };

    void recordStep(const std::string& action, const std::string& title,
                    const std::string& desc, int highlightId = -1, int secondaryId = -1,
                    int pivotId = -1, const std::string& rotationDir = "") const {
        if (!trace_) return;
        TreeTraceStep step;
        step.action = action;
        step.title = title;
        step.description = desc;
        step.highlightId = highlightId;
        step.secondaryId = secondaryId;
        step.pivotId = pivotId;
        step.rotationDir = rotationDir;
        step.treeJson = serializeNode(root_, 0, 20);
        trace_->push_back(std::move(step));
    }

    static int nodeHeight(const AVLNode* n) {
        return n ? n->height : 0;
    }

    static void updateHeight(AVLNode* n) {
        if (n) {
            n->height = 1 + std::max(nodeHeight(n->left), nodeHeight(n->right));
        }
    }

    static int getBalance(const AVLNode* n) {
        return n ? (nodeHeight(n->left) - nodeHeight(n->right)) : 0;
    }

    AVLNode* rotateRight(AVLNode* y, bool countAsRotation = true) {
        if (!y || !y->left) return y;
        AVLNode* x = y->left;
        AVLNode* T2 = x->right;

        x->right = y;
        y->left = T2;

        updateHeight(y);
        updateHeight(x);

        if (countAsRotation) {
            ++counters_.rotations;
        }
        return x;
    }

    AVLNode* rotateLeft(AVLNode* x, bool countAsRotation = true) {
        if (!x || !x->right) return x;
        AVLNode* y = x->right;
        AVLNode* T2 = y->left;

        y->left = x;
        x->right = T2;

        updateHeight(x);
        updateHeight(y);

        if (countAsRotation) {
            ++counters_.rotations;
        }
        return y;
    }

    AVLNode* minValueNode(AVLNode* node) const {
        AVLNode* cur = node;
        while (cur && cur->left) cur = cur->left;
        return cur;
    }

    void insertNode(AVLNode*& node, const Employee& emp, bool& inserted) {
        if (!node) {
            node = new AVLNode(emp);
            inserted = true;
            ++size_;
            if (trace_) {
                recordStep("INSERT", "Inserted Leaf #" + std::to_string(emp.id),
                           "Attached new employee #" + std::to_string(emp.id) + " (" + emp.fullName +
                           ") as a leaf node (height = 1, BF = 0). Unwinding to check balance factors...",
                           emp.id);
            }
            return;
        }

        ++counters_.comparisons;
        if (emp.id < node->data.id) {
            if (trace_) {
                recordStep("COMPARE", "Compare " + std::to_string(emp.id) + " < " + std::to_string(node->data.id),
                           "Key " + std::to_string(emp.id) + " < #" + std::to_string(node->data.id) + ". Descending left.",
                           node->data.id, node->left ? node->left->data.id : -1);
            }
            insertNode(node->left, emp, inserted);
        } else if (emp.id > node->data.id) {
            ++counters_.comparisons;
            if (trace_) {
                recordStep("COMPARE", "Compare " + std::to_string(emp.id) + " > " + std::to_string(node->data.id),
                           "Key " + std::to_string(emp.id) + " > #" + std::to_string(node->data.id) + ". Descending right.",
                           node->data.id, node->right ? node->right->data.id : -1);
            }
            insertNode(node->right, emp, inserted);
        } else {
            ++counters_.comparisons;
            inserted = false;
            if (trace_) {
                recordStep("DUPLICATE", "Duplicate ID #" + std::to_string(emp.id),
                           "Employee ID #" + std::to_string(emp.id) + " already exists in the AVL Tree. Insertion rejected.",
                           node->data.id);
            }
            return;
        }

        if (!inserted) return;

        int oldH = node->height;
        int oldBf = getBalance(node);
        updateHeight(node);
        int bf = getBalance(node);

        // Left-Left (LL)
        if (bf > 1 && emp.id < node->left->data.id) {
            ++counters_.llRotations;
            int pivotId = node->data.id;
            int childId = node->left->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "LL Imbalance at #" + std::to_string(pivotId) + " (BF = +" + std::to_string(bf) + ")",
                           "Node #" + std::to_string(pivotId) + " is left-heavy (BF = +" + std::to_string(bf) +
                           ") and left child #" + std::to_string(childId) + " is left-heavy. Ready for Right Rotation (LL).",
                           pivotId, childId, pivotId, "RIGHT");
            }
            node = rotateRight(node);
            if (trace_) {
                recordStep("ROTATE_LL", "LL Right Rotation Complete (#" + std::to_string(pivotId) + ")",
                           "Rotated #" + std::to_string(pivotId) + " right; #" + std::to_string(childId) +
                           " is now the subtree root. Heights & balance factors updated.",
                           childId, pivotId, pivotId, "RIGHT");
            }
            return;
        }

        // Right-Right (RR)
        if (bf < -1 && emp.id > node->right->data.id) {
            ++counters_.rrRotations;
            int pivotId = node->data.id;
            int childId = node->right->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "RR Imbalance at #" + std::to_string(pivotId) + " (BF = " + std::to_string(bf) + ")",
                           "Node #" + std::to_string(pivotId) + " is right-heavy (BF = " + std::to_string(bf) +
                           ") and right child #" + std::to_string(childId) + " is right-heavy. Ready for Left Rotation (RR).",
                           pivotId, childId, pivotId, "LEFT");
            }
            node = rotateLeft(node);
            if (trace_) {
                recordStep("ROTATE_RR", "RR Left Rotation Complete (#" + std::to_string(pivotId) + ")",
                           "Rotated #" + std::to_string(pivotId) + " left; #" + std::to_string(childId) +
                           " is now the subtree root. Heights & balance factors updated.",
                           childId, pivotId, pivotId, "LEFT");
            }
            return;
        }

        // Left-Right (LR)
        if (bf > 1 && emp.id > node->left->data.id) {
            ++counters_.lrRotations;
            int pivotId = node->data.id;
            int childId = node->left->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "LR Imbalance at #" + std::to_string(pivotId) + " (BF = +" + std::to_string(bf) + ")",
                           "Node #" + std::to_string(pivotId) + " is left-heavy with right-heavy child #" +
                           std::to_string(childId) + ". Double rotation (LR) step 1: Left-rotate child.",
                           pivotId, childId, childId, "LEFT");
            }
            node->left = rotateLeft(node->left);
            updateHeight(node);
            if (trace_) {
                recordStep("ROTATE_LR", "LR Step 1: Left-Rotated Child #" + std::to_string(childId),
                           "Converted LR zig-zag into straight LL line. Now performing step 2: Right-rotate #" +
                           std::to_string(pivotId) + ".",
                           node->left->data.id, childId, childId, "LEFT");
            }
            node = rotateRight(node);
            if (trace_) {
                recordStep("ROTATE_LR", "LR Step 2: Right-Rotated #" + std::to_string(pivotId),
                           "Completed LR double rotation. New subtree root is #" + std::to_string(node->data.id) +
                           ". Balance restored.",
                           node->data.id, pivotId, pivotId, "RIGHT");
            }
            return;
        }

        // Right-Left (RL)
        if (bf < -1 && emp.id < node->right->data.id) {
            ++counters_.rlRotations;
            int pivotId = node->data.id;
            int childId = node->right->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "RL Imbalance at #" + std::to_string(pivotId) + " (BF = " + std::to_string(bf) + ")",
                           "Node #" + std::to_string(pivotId) + " is right-heavy with left-heavy child #" +
                           std::to_string(childId) + ". Double rotation (RL) step 1: Right-rotate child.",
                           pivotId, childId, childId, "RIGHT");
            }
            node->right = rotateRight(node->right);
            updateHeight(node);
            if (trace_) {
                recordStep("ROTATE_RL", "RL Step 1: Right-Rotated Child #" + std::to_string(childId),
                           "Converted RL zig-zag into straight RR line. Now performing step 2: Left-rotate #" +
                           std::to_string(pivotId) + ".",
                           node->right->data.id, childId, childId, "RIGHT");
            }
            node = rotateLeft(node);
            if (trace_) {
                recordStep("ROTATE_RL", "RL Step 2: Left-Rotated #" + std::to_string(pivotId),
                           "Completed RL double rotation. New subtree root is #" + std::to_string(node->data.id) +
                           ". Balance restored.",
                           node->data.id, pivotId, pivotId, "LEFT");
            }
            return;
        }

        if (trace_ && (node->height != oldH || bf != oldBf)) {
            recordStep("BALANCE", "Update Height/BF at #" + std::to_string(node->data.id),
                       "Node #" + std::to_string(node->data.id) + ": height " + std::to_string(oldH) +
                       " → " + std::to_string(node->height) + ", BF = " + (bf > 0 ? "+" : "") +
                       std::to_string(bf) + " (balanced).",
                       node->data.id);
        }
    }

    void deleteNode(AVLNode*& node, int id, bool& deleted) {
        if (!node) {
            deleted = false;
            return;
        }

        ++counters_.comparisons;
        if (id < node->data.id) {
            if (trace_) {
                recordStep("COMPARE", "Search left for #" + std::to_string(id),
                           std::to_string(id) + " < #" + std::to_string(node->data.id) + ", descending left.",
                           node->data.id, node->left ? node->left->data.id : -1);
            }
            deleteNode(node->left, id, deleted);
        } else if (id > node->data.id) {
            ++counters_.comparisons;
            if (trace_) {
                recordStep("COMPARE", "Search right for #" + std::to_string(id),
                           std::to_string(id) + " > #" + std::to_string(node->data.id) + ", descending right.",
                           node->data.id, node->right ? node->right->data.id : -1);
            }
            deleteNode(node->right, id, deleted);
        } else {
            ++counters_.comparisons;
            deleted = true;
            if (!node->left || !node->right) {
                AVLNode* temp = node->left ? node->left : node->right;
                if (!temp) {
                    AVLNode* toDel = node;
                    node = nullptr;
                    delete toDel;
                    --size_;
                    if (trace_) {
                        recordStep("DELETE", "Removed leaf #" + std::to_string(id),
                                   "Deleted leaf node #" + std::to_string(id) + ". Unwinding ancestors to check balance factors.",
                                   -1);
                    }
                    return;
                } else {
                    int promotedId = temp->data.id;
                    AVLNode* toDel = node;
                    node = temp;
                    delete toDel;
                    --size_;
                    if (trace_) {
                        recordStep("DELETE", "Bypassed #" + std::to_string(id) + " → #" + std::to_string(promotedId),
                                   "Removed single-child node #" + std::to_string(id) + " and promoted child #" +
                                   std::to_string(promotedId) + ".",
                                   promotedId);
                    }
                    return;
                }
            } else {
                AVLNode* succ = minValueNode(node->right);
                int succId = succ->data.id;
                node->data = succ->data;
                if (trace_) {
                    recordStep("DELETE", "Copied Successor #" + std::to_string(succId) + " into #" + std::to_string(id),
                               "Node #" + std::to_string(id) + " had two children. Replaced it with inorder successor #" +
                               std::to_string(succId) + "; now removing duplicate from right subtree.",
                               succId);
                }
                bool dummy = false;
                deleteNode(node->right, succId, dummy);
            }
        }

        if (!deleted || !node) return;

        int oldH = node->height;
        int oldBf = getBalance(node);
        updateHeight(node);
        int bf = getBalance(node);

        // LL
        if (bf > 1 && getBalance(node->left) >= 0) {
            ++counters_.llRotations;
            int pivotId = node->data.id;
            int childId = node->left->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "LL Imbalance at #" + std::to_string(pivotId) + " (BF = +" + std::to_string(bf) + ")",
                           "After deletion, #" + std::to_string(pivotId) + " has BF = +" + std::to_string(bf) +
                           ". Performing single Right Rotation (LL).", pivotId, childId, pivotId, "RIGHT");
            }
            node = rotateRight(node);
            if (trace_) {
                recordStep("ROTATE_LL", "LL Right Rotation Complete",
                           "Promoted #" + std::to_string(childId) + " above #" + std::to_string(pivotId) + ".",
                           childId, pivotId, pivotId, "RIGHT");
            }
            return;
        }
        // LR
        if (bf > 1 && getBalance(node->left) < 0) {
            ++counters_.lrRotations;
            int pivotId = node->data.id;
            int childId = node->left->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "LR Imbalance at #" + std::to_string(pivotId) + " (BF = +" + std::to_string(bf) + ")",
                           "After deletion, #" + std::to_string(pivotId) + " needs LR double rotation.",
                           pivotId, childId, childId, "LEFT");
            }
            node->left = rotateLeft(node->left);
            updateHeight(node);
            if (trace_) {
                recordStep("ROTATE_LR", "LR Step 1: Left-Rotated #" + std::to_string(childId),
                           "Aligned subtree into LL shape. Next: Right-rotate #" + std::to_string(pivotId) + ".",
                           node->left->data.id, childId, childId, "LEFT");
            }
            node = rotateRight(node);
            if (trace_) {
                recordStep("ROTATE_LR", "LR Step 2: Right-Rotated #" + std::to_string(pivotId),
                           "Subtree balanced with new root #" + std::to_string(node->data.id) + ".",
                           node->data.id, pivotId, pivotId, "RIGHT");
            }
            return;
        }
        // RR
        if (bf < -1 && getBalance(node->right) <= 0) {
            ++counters_.rrRotations;
            int pivotId = node->data.id;
            int childId = node->right->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "RR Imbalance at #" + std::to_string(pivotId) + " (BF = " + std::to_string(bf) + ")",
                           "After deletion, #" + std::to_string(pivotId) + " has BF = " + std::to_string(bf) +
                           ". Performing single Left Rotation (RR).", pivotId, childId, pivotId, "LEFT");
            }
            node = rotateLeft(node);
            if (trace_) {
                recordStep("ROTATE_RR", "RR Left Rotation Complete",
                           "Promoted #" + std::to_string(childId) + " above #" + std::to_string(pivotId) + ".",
                           childId, pivotId, pivotId, "LEFT");
            }
            return;
        }
        // RL
        if (bf < -1 && getBalance(node->right) > 0) {
            ++counters_.rlRotations;
            int pivotId = node->data.id;
            int childId = node->right->data.id;
            if (trace_) {
                recordStep("IMBALANCE", "RL Imbalance at #" + std::to_string(pivotId) + " (BF = " + std::to_string(bf) + ")",
                           "After deletion, #" + std::to_string(pivotId) + " needs RL double rotation.",
                           pivotId, childId, childId, "RIGHT");
            }
            node->right = rotateRight(node->right);
            updateHeight(node);
            if (trace_) {
                recordStep("ROTATE_RL", "RL Step 1: Right-Rotated #" + std::to_string(childId),
                           "Aligned subtree into RR shape. Next: Left-rotate #" + std::to_string(pivotId) + ".",
                           node->right->data.id, childId, childId, "RIGHT");
            }
            node = rotateLeft(node);
            if (trace_) {
                recordStep("ROTATE_RL", "RL Step 2: Left-Rotated #" + std::to_string(pivotId),
                           "Subtree balanced with new root #" + std::to_string(node->data.id) + ".",
                           node->data.id, pivotId, pivotId, "LEFT");
            }
            return;
        }

        if (trace_ && (node->height != oldH || bf != oldBf)) {
            recordStep("BALANCE", "Update Height/BF at #" + std::to_string(node->data.id),
                       "Node #" + std::to_string(node->data.id) + ": height " + std::to_string(oldH) +
                       " → " + std::to_string(node->height) + ", BF = " + (bf > 0 ? "+" : "") +
                       std::to_string(bf) + " (balanced).",
                       node->data.id);
        }
    }

    static void inorderCollect(const AVLNode* node, std::vector<Employee>& out) {
        if (!node) return;
        inorderCollect(node->left, out);
        out.push_back(node->data);
        inorderCollect(node->right, out);
    }

    static void inorderVisit(const AVLNode* node, const std::function<void(const Employee&)>& fn) {
        if (!node) return;
        inorderVisit(node->left, fn);
        fn(node->data);
        inorderVisit(node->right, fn);
    }

    void rangeCollect(const AVLNode* node, int low, int high, std::vector<Employee>& out) const {
        if (!node) return;
        ++counters_.comparisons;
        if (low < node->data.id) {
            rangeCollect(node->left, low, high, out);
        }
        ++counters_.comparisons;
        if (node->data.id >= low && node->data.id <= high) {
            out.push_back(node->data);
        }
        ++counters_.comparisons;
        if (high > node->data.id) {
            rangeCollect(node->right, low, high, out);
        }
    }

    static void destroySubtree(AVLNode* node) {
        if (!node) return;
        // Iterative deletion avoids stack overflow on massive trees
        std::vector<AVLNode*> stack;
        stack.push_back(node);
        while (!stack.empty()) {
            AVLNode* cur = stack.back();
            stack.pop_back();
            if (cur->left) stack.push_back(cur->left);
            if (cur->right) stack.push_back(cur->right);
            delete cur;
        }
    }

    int validateSubtree(const AVLNode* node, const int* minKey, const int* maxKey,
                        int depth, AVLValidationResult& res) const {
        if (!node) return 0;
        if (depth > 200) {
            res.valid = false;
            res.heightOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("Cycle or excessive AVL depth detected (>200) at ID " +
                                     std::to_string(node->data.id));
            }
            return depth;
        }
        ++res.nodeCount;

        if ((minKey && node->data.id <= *minKey) || (maxKey && node->data.id >= *maxKey)) {
            res.valid = false;
            res.bstOrderOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("BST ordering violated at node ID " + std::to_string(node->data.id));
            }
        }

        int lh = validateSubtree(node->left, minKey, &node->data.id, depth + 1, res);
        int rh = validateSubtree(node->right, &node->data.id, maxKey, depth + 1, res);
        int expectedH = 1 + std::max(lh, rh);

        if (node->height <= 0 || node->height != expectedH) {
            res.valid = false;
            res.heightOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("Stored height mismatch at ID " + std::to_string(node->data.id) +
                                     ": stored=" + std::to_string(node->height) +
                                     " expected=" + std::to_string(expectedH));
            }
        }

        int bf = lh - rh;
        if (bf < -1 || bf > 1) {
            res.valid = false;
            res.balanceFactorOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("Balance factor violation at ID " + std::to_string(node->data.id) +
                                     ": bf=" + std::to_string(bf));
            }
        }

        return expectedH;
    }

    static std::string serializeNode(const AVLNode* node, int depth = 0, int maxDepth = 20) {
        if (!node || depth > maxDepth) return "null";
        std::ostringstream oss;
        oss << "{\"uid\":" << node->uid
            << ",\"id\":" << node->data.id
            << ",\"name\":" << json::quote(node->data.fullName)
            << ",\"department\":" << json::quote(node->data.department)
            << ",\"height\":" << node->height
            << ",\"bf\":" << getBalance(node)
            << ",\"left\":" << serializeNode(node->left, depth + 1, maxDepth)
            << ",\"right\":" << serializeNode(node->right, depth + 1, maxDepth)
            << "}";
        return oss.str();
    }

public:
    AVLTree() = default;
    ~AVLTree() { clear(); }

    AVLTree(const AVLTree&) = delete;
    AVLTree& operator=(const AVLTree&) = delete;

    AVLTree(AVLTree&& other) noexcept
        : root_(other.root_), size_(other.size_), counters_(other.counters_), trace_(nullptr) {
        other.root_ = nullptr;
        other.size_ = 0;
        other.counters_ = AVLCounters{};
        other.trace_ = nullptr;
    }

    AVLTree& operator=(AVLTree&& other) noexcept {
        if (this != &other) {
            clear();
            root_ = other.root_;
            size_ = other.size_;
            counters_ = other.counters_;
            trace_ = nullptr;
            other.root_ = nullptr;
            other.size_ = 0;
            other.counters_ = AVLCounters{};
            other.trace_ = nullptr;
        }
        return *this;
    }

    void clear() {
        destroySubtree(root_);
        root_ = nullptr;
        size_ = 0;
    }

    void resetCounters() {
        counters_ = AVLCounters{};
    }

    AVLCounters getCounters() const {
        return counters_;
    }

    size_t size() const { return size_; }
    bool empty() const { return size_ == 0; }
    int height() const { return nodeHeight(root_); }

    bool insert(const Employee& emp) {
        bool inserted = false;
        insertNode(root_, emp, inserted);
        return inserted;
    }

    bool insertWithTrace(const Employee& emp, std::vector<TreeTraceStep>& outTrace) {
        outTrace.clear();
        TraceScope guard(&trace_, &outTrace);
        recordStep("START", "Insert #" + std::to_string(emp.id),
                   "Starting AVL insertion for " + emp.fullName + " (ID #" + std::to_string(emp.id) + ").",
                   root_ ? root_->data.id : -1);
        uint64_t rotBefore = counters_.rotations;
        bool inserted = false;
        insertNode(root_, emp, inserted);
        uint64_t rotDiff = counters_.rotations - rotBefore;
        if (inserted) {
            recordStep("COMPLETE",
                       rotDiff > 0 ? ("Inserted & Rebalanced (" + std::to_string(rotDiff) + " rotation" + (rotDiff > 1 ? "s" : "") + ")")
                                   : "Inserted (Balanced)",
                       rotDiff > 0
                           ? "Node #" + std::to_string(emp.id) + " inserted and AVL balance restored with " + std::to_string(rotDiff) + " rotation(s). Tree height is now " + std::to_string(height()) + "."
                           : "Node #" + std::to_string(emp.id) + " inserted. All balance factors remain in {-1, 0, +1}. Tree height is " + std::to_string(height()) + ".",
                       emp.id);
        }
        return inserted;
    }

    const Employee* search(int id) const {
        AVLNode* cur = root_;
        while (cur) {
            ++counters_.comparisons;
            if (id < cur->data.id) {
                cur = cur->left;
            } else if (id > cur->data.id) {
                ++counters_.comparisons;
                cur = cur->right;
            } else {
                ++counters_.comparisons;
                return &cur->data;
            }
        }
        return nullptr;
    }

    const Employee* searchWithTrace(int id, std::vector<TreeTraceStep>& outTrace) const {
        outTrace.clear();
        TraceScope guard(&trace_, &outTrace);
        recordStep("START", "Search #" + std::to_string(id),
                   "Starting binary search for Employee ID #" + std::to_string(id) + " from root.",
                   root_ ? root_->data.id : -1);
        AVLNode* cur = root_;
        int steps = 0;
        while (cur) {
            ++steps;
            ++counters_.comparisons;
            if (id < cur->data.id) {
                recordStep("COMPARE", "Go Left from #" + std::to_string(cur->data.id),
                           std::to_string(id) + " < " + std::to_string(cur->data.id) + " → follow left child.",
                           cur->data.id, cur->left ? cur->left->data.id : -1);
                cur = cur->left;
            } else if (id > cur->data.id) {
                ++counters_.comparisons;
                recordStep("COMPARE", "Go Right from #" + std::to_string(cur->data.id),
                           std::to_string(id) + " > " + std::to_string(cur->data.id) + " → follow right child.",
                           cur->data.id, cur->right ? cur->right->data.id : -1);
                cur = cur->right;
            } else {
                ++counters_.comparisons;
                recordStep("FOUND", "Found #" + std::to_string(id) + "!",
                           "Located " + cur->data.fullName + " (" + cur->data.department + ") in " +
                           std::to_string(steps) + " node visit(s).", cur->data.id);
                return &cur->data;
            }
        }
        recordStep("NOT_FOUND", "ID #" + std::to_string(id) + " not found",
                   "Reached null leaf after " + std::to_string(steps) + " visit(s). Employee ID does not exist.", -1);
        return nullptr;
    }

    bool update(const Employee& emp) {
        AVLNode* cur = root_;
        while (cur) {
            ++counters_.comparisons;
            if (emp.id < cur->data.id) {
                cur = cur->left;
            } else if (emp.id > cur->data.id) {
                ++counters_.comparisons;
                cur = cur->right;
            } else {
                ++counters_.comparisons;
                cur->data = emp;
                return true;
            }
        }
        return false;
    }

    bool remove(int id) {
        bool deleted = false;
        deleteNode(root_, id, deleted);
        return deleted;
    }

    bool removeWithTrace(int id, std::vector<TreeTraceStep>& outTrace) {
        outTrace.clear();
        TraceScope guard(&trace_, &outTrace);
        recordStep("START", "Delete #" + std::to_string(id),
                   "Starting AVL deletion for Employee ID #" + std::to_string(id) + ".",
                   root_ ? root_->data.id : -1);
        uint64_t rotBefore = counters_.rotations;
        bool deleted = false;
        deleteNode(root_, id, deleted);
        uint64_t rotDiff = counters_.rotations - rotBefore;
        if (deleted) {
            recordStep("COMPLETE",
                       rotDiff > 0 ? ("Deleted & Rebalanced (" + std::to_string(rotDiff) + " rotation" + (rotDiff > 1 ? "s" : "") + ")")
                                   : "Deleted (Balanced)",
                       "Removed #" + std::to_string(id) + ". " +
                       (rotDiff > 0 ? ("Applied " + std::to_string(rotDiff) + " rotation(s). ") : "") +
                       "Tree height is now " + std::to_string(height()) + ".", -1);
        } else {
            recordStep("NOT_FOUND", "ID #" + std::to_string(id) + " not found",
                       "Cannot delete: Employee ID #" + std::to_string(id) + " does not exist in the AVL tree.", -1);
        }
        return deleted;
    }

    std::vector<Employee> inorder() const {
        std::vector<Employee> out;
        out.reserve(size_);
        inorderCollect(root_, out);
        return out;
    }

    void forEachInorder(const std::function<void(const Employee&)>& fn) const {
        inorderVisit(root_, fn);
    }

    std::vector<Employee> rangeQuery(int low, int high) const {
        std::vector<Employee> out;
        if (low > high) return out;
        rangeCollect(root_, low, high, out);
        return out;
    }

    AVLValidationResult validate() const {
        AVLValidationResult res;
        res.treeHeight = validateSubtree(root_, nullptr, nullptr, 0, res);
        if (res.nodeCount != size_) {
            res.valid = false;
            res.errors.push_back("Node count mismatch: counted=" + std::to_string(res.nodeCount) +
                                 " tracked=" + std::to_string(size_));
        }
        if (size_ == 0 && root_ != nullptr) {
            res.valid = false;
            res.errors.push_back("Size is 0 but root pointer is non-null.");
        }
        if (root_ && res.treeHeight != root_->height) {
            res.valid = false;
            res.heightOk = false;
        }
        return res;
    }

    std::string toJson(int maxDepth = 10) const {
        return serializeNode(root_, 0, maxDepth);
    }
};

} // namespace empindex

