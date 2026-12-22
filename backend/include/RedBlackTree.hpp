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

enum class RBColor : uint8_t { RED = 0, BLACK = 1 };

struct RBNode {
    uint64_t uid = 0;
    Employee data;
    RBColor color = RBColor::RED;
    RBNode* left = nullptr;
    RBNode* right = nullptr;
    RBNode* parent = nullptr;

    static uint64_t nextUid() {
        static std::atomic<uint64_t> counter{1};
        return counter.fetch_add(1, std::memory_order_relaxed);
    }

    explicit RBNode(const Employee& emp, RBColor c = RBColor::RED)
        : uid(nextUid()), data(emp), color(c) {}
};

struct RBValidationResult {
    bool valid = true;
    bool bstOrderOk = true;
    bool rootBlackOk = true;
    bool nilBlackOk = true;
    bool nilIntegrityOk = true;
    bool parentLinksOk = true;
    bool noDoubleRedOk = true;
    bool blackHeightOk = true;
    size_t nodeCount = 0;
    int treeHeight = 0;
    int blackHeight = 0;
    std::vector<std::string> errors;
};

struct RBCounters {
    uint64_t comparisons = 0;
    uint64_t rotations = 0;
    uint64_t leftRotations = 0;
    uint64_t rightRotations = 0;
    uint64_t recolorings = 0;
};

class RedBlackTree {
private:
    RBNode* nil_ = nullptr;
    RBNode* root_ = nullptr;
    size_t size_ = 0;
    mutable RBCounters counters_;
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

    struct NilResetGuard {
        RBNode* nil;
        explicit NilResetGuard(RBNode* n) : nil(n) {}
        ~NilResetGuard() {
            if (nil) {
                nil->color = RBColor::BLACK;
                nil->left = nil;
                nil->right = nil;
                nil->parent = nil;
            }
        }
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

    void leftRotate(RBNode* x) {
        if (!x || x == nil_ || x->right == nil_) return;
        RBNode* y = x->right;
        x->right = y->left;
        if (y->left != nil_) {
            y->left->parent = x;
        }
        y->parent = x->parent;
        if (x->parent == nil_) {
            root_ = y;
        } else if (x == x->parent->left) {
            x->parent->left = y;
        } else {
            x->parent->right = y;
        }
        y->left = x;
        x->parent = y;
        ++counters_.rotations;
        ++counters_.leftRotations;
    }

    void rightRotate(RBNode* y) {
        if (!y || y == nil_ || y->left == nil_) return;
        RBNode* x = y->left;
        y->left = x->right;
        if (x->right != nil_) {
            x->right->parent = y;
        }
        x->parent = y->parent;
        if (y->parent == nil_) {
            root_ = x;
        } else if (y == y->parent->right) {
            y->parent->right = x;
        } else {
            y->parent->left = x;
        }
        x->right = y;
        y->parent = x;
        ++counters_.rotations;
        ++counters_.rightRotations;
    }

    void insertFixup(RBNode* z) {
        while (z->parent->color == RBColor::RED) {
            if (trace_) {
                recordStep("IMBALANCE", "Double-RED Violation (#" + std::to_string(z->data.id) + " & #" + std::to_string(z->parent->data.id) + ")",
                           "RED node #" + std::to_string(z->data.id) + " has RED parent #" +
                           std::to_string(z->parent->data.id) + " (violates Property 4). Inspecting uncle...",
                           z->data.id, z->parent->data.id);
            }
            if (z->parent == z->parent->parent->left) {
                RBNode* y = z->parent->parent->right; // uncle
                if (y->color == RBColor::RED) {
                    // Case 1: Uncle is RED -> recolor
                    z->parent->color = RBColor::BLACK;
                    y->color = RBColor::BLACK;
                    z->parent->parent->color = RBColor::RED;
                    counters_.recolorings += 3;
                    if (trace_) {
                        recordStep("RECOLOR", "Case 1: Red Uncle #" + std::to_string(y->data.id),
                                   "Parent #" + std::to_string(z->parent->data.id) + " and uncle #" +
                                   std::to_string(y->data.id) + " recolored BLACK; grandparent #" +
                                   std::to_string(z->parent->parent->data.id) + " recolored RED.",
                                   z->parent->parent->data.id, y->data.id);
                    }
                    z = z->parent->parent;
                } else {
                    if (z == z->parent->right) {
                        // Case 2: Triangle -> left rotate parent
                        z = z->parent;
                        int pivotId = z->data.id;
                        leftRotate(z);
                        if (trace_) {
                            recordStep("ROTATE_LEFT", "Case 2: Left-Rotate #" + std::to_string(pivotId),
                                       "Inner right child with BLACK uncle. Left-rotated #" +
                                       std::to_string(pivotId) + " to form a straight line (Case 3).",
                                       z->parent->data.id, pivotId, pivotId, "LEFT");
                        }
                    }
                    // Case 3: Line -> recolor first, then right rotate grandparent
                    z->parent->color = RBColor::BLACK;
                    z->parent->parent->color = RBColor::RED;
                    counters_.recolorings += 2;
                    RBNode* gp = z->parent->parent;
                    if (trace_) {
                        recordStep("RECOLOR", "Case 3a: Recolor Parent & Grandparent",
                                   "Recolored parent #" + std::to_string(z->parent->data.id) + " BLACK and grandparent #" +
                                   std::to_string(gp->data.id) + " RED. Next: Right-rotate #" + std::to_string(gp->data.id) + ".",
                                   z->parent->data.id, gp->data.id, gp->data.id, "RIGHT");
                    }
                    rightRotate(gp);
                    if (trace_) {
                        recordStep("ROTATE_RIGHT", "Case 3b: Right-Rotate #" + std::to_string(gp->data.id),
                                   "Right-rotated grandparent #" + std::to_string(gp->data.id) +
                                   ". Subtree root is now #" + std::to_string(z->parent->data.id) + " (BLACK).",
                                   z->parent->data.id, gp->data.id, gp->data.id, "RIGHT");
                    }
                }
            } else {
                RBNode* y = z->parent->parent->left; // uncle
                if (y->color == RBColor::RED) {
                    // Mirror Case 1
                    z->parent->color = RBColor::BLACK;
                    y->color = RBColor::BLACK;
                    z->parent->parent->color = RBColor::RED;
                    counters_.recolorings += 3;
                    if (trace_) {
                        recordStep("RECOLOR", "Case 1 (Mirror): Red Uncle #" + std::to_string(y->data.id),
                                   "Parent #" + std::to_string(z->parent->data.id) + " and uncle #" +
                                   std::to_string(y->data.id) + " recolored BLACK; grandparent #" +
                                   std::to_string(z->parent->parent->data.id) + " recolored RED.",
                                   z->parent->parent->data.id, y->data.id);
                    }
                    z = z->parent->parent;
                } else {
                    if (z == z->parent->left) {
                        // Mirror Case 2
                        z = z->parent;
                        int pivotId = z->data.id;
                        rightRotate(z);
                        if (trace_) {
                            recordStep("ROTATE_RIGHT", "Case 2 (Mirror): Right-Rotate #" + std::to_string(pivotId),
                                       "Inner left child with BLACK uncle. Right-rotated #" +
                                       std::to_string(pivotId) + " to form a straight line (Case 3).",
                                       z->parent->data.id, pivotId, pivotId, "RIGHT");
                        }
                    }
                    // Mirror Case 3: recolor first, then left rotate grandparent
                    z->parent->color = RBColor::BLACK;
                    z->parent->parent->color = RBColor::RED;
                    counters_.recolorings += 2;
                    RBNode* gp = z->parent->parent;
                    if (trace_) {
                        recordStep("RECOLOR", "Case 3a (Mirror): Recolor Parent & Grandparent",
                                   "Recolored parent #" + std::to_string(z->parent->data.id) + " BLACK and grandparent #" +
                                   std::to_string(gp->data.id) + " RED. Next: Left-rotate #" + std::to_string(gp->data.id) + ".",
                                   z->parent->data.id, gp->data.id, gp->data.id, "LEFT");
                    }
                    leftRotate(gp);
                    if (trace_) {
                        recordStep("ROTATE_LEFT", "Case 3b (Mirror): Left-Rotate #" + std::to_string(gp->data.id),
                                   "Left-rotated grandparent #" + std::to_string(gp->data.id) +
                                   ". Subtree root is now #" + std::to_string(z->parent->data.id) + " (BLACK).",
                                   z->parent->data.id, gp->data.id, gp->data.id, "LEFT");
                    }
                }
            }
        }
        if (root_->color != RBColor::BLACK) {
            root_->color = RBColor::BLACK;
            ++counters_.recolorings;
            if (trace_) {
                recordStep("RECOLOR", "Ensure Root BLACK (#" + std::to_string(root_->data.id) + ")",
                           "Property 2 requires the root node to always be BLACK.", root_->data.id);
            }
        }
    }

    void transplant(RBNode* u, RBNode* v) {
        if (u->parent == nil_) {
            root_ = v;
        } else if (u == u->parent->left) {
            u->parent->left = v;
        } else {
            u->parent->right = v;
        }
        v->parent = u->parent;
    }

    RBNode* minimum(RBNode* x) const {
        while (x->left != nil_) x = x->left;
        return x;
    }

    void deleteFixup(RBNode* x) {
        while (x != root_ && x->color == RBColor::BLACK) {
            if (x == x->parent->left) {
                RBNode* w = x->parent->right;
                if (trace_) {
                    int dbId = (x != nil_) ? x->data.id : (x->parent != nil_ ? x->parent->data.id : -1);
                    recordStep("IMBALANCE", "Double-Black Deficit (Left of #" + std::to_string(x->parent->data.id) + ")",
                               "Black-height deficit at " + (x != nil_ ? ("#" + std::to_string(x->data.id)) : std::string("NIL leaf")) +
                               ". Inspecting right sibling " + (w != nil_ ? ("#" + std::to_string(w->data.id)) : std::string("NIL")) + ".",
                               dbId, w != nil_ ? w->data.id : -1);
                }
                if (w->color == RBColor::RED) {
                    // Case 1: Sibling w is RED
                    w->color = RBColor::BLACK;
                    x->parent->color = RBColor::RED;
                    counters_.recolorings += 2;
                    int pId = x->parent->data.id;
                    if (trace_) {
                        recordStep("RECOLOR", "Delete Case 1a: Recolor Red Sibling",
                                   "Sibling #" + std::to_string(w->data.id) + " was RED. Recolored sibling BLACK and parent #" +
                                   std::to_string(pId) + " RED before rotating.",
                                   pId, w->data.id, pId, "LEFT");
                    }
                    leftRotate(x->parent);
                    if (trace_) {
                        recordStep("ROTATE_LEFT", "Delete Case 1b: Left-Rotate Parent #" + std::to_string(pId),
                                   "Left-rotated parent #" + std::to_string(pId) + " to bring a BLACK sibling closer.",
                                   w != nil_ ? w->data.id : -1, pId, pId, "LEFT");
                    }
                    w = x->parent->right;
                }
                if (w->left->color == RBColor::BLACK && w->right->color == RBColor::BLACK) {
                    // Case 2: Both sibling's children are BLACK
                    if (w != nil_) {
                        w->color = RBColor::RED;
                        ++counters_.recolorings;
                    }
                    if (trace_) {
                        recordStep("RECOLOR", "Delete Case 2: Recolor Sibling RED",
                                   "Both children of sibling are BLACK. Recolored sibling #" +
                                   (w != nil_ ? std::to_string(w->data.id) : std::string("NIL")) + " RED and pushed double-black upward.",
                                   w != nil_ ? w->data.id : -1, x->parent->data.id);
                    }
                    x = x->parent;
                } else {
                    if (w->right->color == RBColor::BLACK) {
                        // Case 3: Sibling's right child is BLACK
                        w->left->color = RBColor::BLACK;
                        w->color = RBColor::RED;
                        counters_.recolorings += 2;
                        int wId = w != nil_ ? w->data.id : -1;
                        if (trace_) {
                            recordStep("RECOLOR", "Delete Case 3a: Recolor Sibling & Near Child",
                                       "Recolored sibling's near child BLACK and sibling #" +
                                       std::to_string(wId) + " RED before right-rotating sibling.",
                                       wId, w->left != nil_ ? w->left->data.id : -1, wId, "RIGHT");
                        }
                        rightRotate(w);
                        RBNode* newW = x->parent->right;
                        if (trace_) {
                            recordStep("ROTATE_RIGHT", "Delete Case 3b: Right-Rotate Sibling #" + std::to_string(wId),
                                       "Rotated sibling #" + std::to_string(wId) + " right to transform into Case 4.",
                                       newW != nil_ ? newW->data.id : -1, wId, wId, "RIGHT");
                        }
                        w = newW;
                    }
                    // Case 4: Sibling's right child is RED
                    w->color = x->parent->color;
                    x->parent->color = RBColor::BLACK;
                    w->right->color = RBColor::BLACK;
                    counters_.recolorings += 3;
                    int pId = x->parent->data.id;
                    if (trace_) {
                        recordStep("RECOLOR", "Delete Case 4a: Recolor Sibling/Parent/Far Child",
                                   "Copied parent color to sibling #" + std::to_string(w->data.id) +
                                   ", set parent & far child BLACK. Next: Left-rotate parent #" + std::to_string(pId) + ".",
                                   pId, w != nil_ ? w->data.id : -1, pId, "LEFT");
                    }
                    leftRotate(x->parent);
                    if (trace_) {
                        recordStep("ROTATE_LEFT", "Delete Case 4b: Left-Rotate Parent #" + std::to_string(pId),
                                   "Completed final rotation. Black height restored everywhere.",
                                   w != nil_ ? w->data.id : -1, pId, pId, "LEFT");
                    }
                    x = root_;
                }
            } else {
                RBNode* w = x->parent->left;
                if (trace_) {
                    int dbId = (x != nil_) ? x->data.id : (x->parent != nil_ ? x->parent->data.id : -1);
                    recordStep("IMBALANCE", "Double-Black Deficit (Right of #" + std::to_string(x->parent->data.id) + ")",
                               "Black-height deficit at " + (x != nil_ ? ("#" + std::to_string(x->data.id)) : std::string("NIL leaf")) +
                               ". Inspecting left sibling " + (w != nil_ ? ("#" + std::to_string(w->data.id)) : std::string("NIL")) + ".",
                               dbId, w != nil_ ? w->data.id : -1);
                }
                if (w->color == RBColor::RED) {
                    w->color = RBColor::BLACK;
                    x->parent->color = RBColor::RED;
                    counters_.recolorings += 2;
                    int pId = x->parent->data.id;
                    if (trace_) {
                        recordStep("RECOLOR", "Delete Case 1a (Mirror): Recolor Red Sibling",
                                   "Sibling #" + std::to_string(w->data.id) + " was RED. Recolored sibling BLACK and parent #" +
                                   std::to_string(pId) + " RED before rotating.",
                                   pId, w->data.id, pId, "RIGHT");
                    }
                    rightRotate(x->parent);
                    if (trace_) {
                        recordStep("ROTATE_RIGHT", "Delete Case 1b (Mirror): Right-Rotate Parent #" + std::to_string(pId),
                                   "Right-rotated parent #" + std::to_string(pId) + " to bring a BLACK sibling closer.",
                                   w != nil_ ? w->data.id : -1, pId, pId, "RIGHT");
                    }
                    w = x->parent->left;
                }
                if (w->right->color == RBColor::BLACK && w->left->color == RBColor::BLACK) {
                    if (w != nil_) {
                        w->color = RBColor::RED;
                        ++counters_.recolorings;
                    }
                    if (trace_) {
                        recordStep("RECOLOR", "Delete Case 2 (Mirror): Recolor Sibling RED",
                                   "Both children of sibling are BLACK. Recolored sibling #" +
                                   (w != nil_ ? std::to_string(w->data.id) : std::string("NIL")) + " RED and pushed double-black upward.",
                                   w != nil_ ? w->data.id : -1, x->parent->data.id);
                    }
                    x = x->parent;
                } else {
                    if (w->left->color == RBColor::BLACK) {
                        w->right->color = RBColor::BLACK;
                        w->color = RBColor::RED;
                        counters_.recolorings += 2;
                        int wId = w != nil_ ? w->data.id : -1;
                        if (trace_) {
                            recordStep("RECOLOR", "Delete Case 3a (Mirror): Recolor Sibling & Near Child",
                                       "Recolored sibling's near child BLACK and sibling #" +
                                       std::to_string(wId) + " RED before left-rotating sibling.",
                                       wId, w->right != nil_ ? w->right->data.id : -1, wId, "LEFT");
                        }
                        leftRotate(w);
                        RBNode* newW = x->parent->left;
                        if (trace_) {
                            recordStep("ROTATE_LEFT", "Delete Case 3b (Mirror): Left-Rotate Sibling #" + std::to_string(wId),
                                       "Left-rotated sibling #" + std::to_string(wId) + " to transform into Case 4.",
                                       newW != nil_ ? newW->data.id : -1, wId, wId, "LEFT");
                        }
                        w = newW;
                    }
                    w->color = x->parent->color;
                    x->parent->color = RBColor::BLACK;
                    w->left->color = RBColor::BLACK;
                    counters_.recolorings += 3;
                    int pId = x->parent->data.id;
                    if (trace_) {
                        recordStep("RECOLOR", "Delete Case 4a (Mirror): Recolor Sibling/Parent/Far Child",
                                   "Copied parent color to sibling #" + std::to_string(w->data.id) +
                                   ", set parent & far child BLACK. Next: Right-rotate parent #" + std::to_string(pId) + ".",
                                   pId, w != nil_ ? w->data.id : -1, pId, "RIGHT");
                    }
                    rightRotate(x->parent);
                    if (trace_) {
                        recordStep("ROTATE_RIGHT", "Delete Case 4b (Mirror): Right-Rotate Parent #" + std::to_string(pId),
                                   "Completed final rotation. Black height restored everywhere.",
                                   w != nil_ ? w->data.id : -1, pId, pId, "RIGHT");
                    }
                    x = root_;
                }
            }
        }
        if (x != nil_ && x->color != RBColor::BLACK) {
            x->color = RBColor::BLACK;
            ++counters_.recolorings;
            if (trace_) {
                recordStep("RECOLOR", "Absorb Double-Black at #" + std::to_string(x->data.id),
                           "Recolored RED node #" + std::to_string(x->data.id) + " to BLACK to absorb the extra black and restore Property 5.",
                           x->data.id);
            }
        } else {
            x->color = RBColor::BLACK;
        }
    }

    RBNode* findNode(int id) const {
        RBNode* cur = root_;
        while (cur != nil_) {
            ++counters_.comparisons;
            if (id < cur->data.id) {
                cur = cur->left;
            } else if (id > cur->data.id) {
                ++counters_.comparisons;
                cur = cur->right;
            } else {
                ++counters_.comparisons;
                return cur;
            }
        }
        return nil_;
    }

    void inorderCollect(RBNode* node, std::vector<Employee>& out) const {
        if (node == nil_) return;
        inorderCollect(node->left, out);
        out.push_back(node->data);
        inorderCollect(node->right, out);
    }

    void inorderVisit(RBNode* node, const std::function<void(const Employee&)>& fn) const {
        if (node == nil_) return;
        inorderVisit(node->left, fn);
        fn(node->data);
        inorderVisit(node->right, fn);
    }

    void rangeCollect(RBNode* node, int low, int high, std::vector<Employee>& out) const {
        if (node == nil_) return;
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

    int calcHeight(RBNode* node) const {
        if (node == nil_) return 0;
        return 1 + std::max(calcHeight(node->left), calcHeight(node->right));
    }

    // Returns {height, blackHeight}
    std::pair<int, int> validateSubtree(RBNode* node, RBNode* expectedParent,
                                        const int* minKey, const int* maxKey,
                                        int depth, RBValidationResult& res) const {
        if (node == nil_) {
            if (node->color != RBColor::BLACK) {
                res.valid = false;
                res.nilBlackOk = false;
                if (res.errors.size() < 20) res.errors.push_back("NIL sentinel is not BLACK!");
            }
            return {0, 1}; // NIL counts as 1 black node on path
        }

        if (depth > 200) {
            res.valid = false;
            res.blackHeightOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("Cycle or excessive RB depth detected (>200) at ID " +
                                     std::to_string(node->data.id));
            }
            return {depth, 0};
        }

        ++res.nodeCount;

        // Parent link consistency check
        if (node->parent != expectedParent) {
            res.valid = false;
            res.parentLinksOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("Parent pointer mismatch at node ID " + std::to_string(node->data.id));
            }
        }

        // Property 1: color is RED or BLACK
        if (node->color != RBColor::RED && node->color != RBColor::BLACK) {
            res.valid = false;
            res.errors.push_back("Invalid node color at ID " + std::to_string(node->data.id));
        }

        // BST ordering
        if ((minKey && node->data.id <= *minKey) || (maxKey && node->data.id >= *maxKey)) {
            res.valid = false;
            res.bstOrderOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("BST ordering violated at ID " + std::to_string(node->data.id));
            }
        }

        // Property 4: Red node cannot have red children
        if (node->color == RBColor::RED) {
            if (node->left->color == RBColor::RED || node->right->color == RBColor::RED) {
                res.valid = false;
                res.noDoubleRedOk = false;
                if (res.errors.size() < 20) {
                    res.errors.push_back("Double-RED violation at ID " + std::to_string(node->data.id));
                }
            }
        }

        auto left = validateSubtree(node->left, node, minKey, &node->data.id, depth + 1, res);
        auto right = validateSubtree(node->right, node, &node->data.id, maxKey, depth + 1, res);

        // Property 5: Equal black height
        if (left.second != right.second) {
            res.valid = false;
            res.blackHeightOk = false;
            if (res.errors.size() < 20) {
                res.errors.push_back("Black-height mismatch at ID " + std::to_string(node->data.id) +
                                     ": left=" + std::to_string(left.second) +
                                     " right=" + std::to_string(right.second));
            }
        }

        int h = 1 + std::max(left.first, right.first);
        int bh = left.second + (node->color == RBColor::BLACK ? 1 : 0);
        return {h, bh};
    }

    std::string serializeNode(RBNode* node, int depth, int maxDepth) const {
        if (node == nil_ || depth > maxDepth) {
            return "{\"isNil\":true,\"color\":\"BLACK\"}";
        }
        std::ostringstream oss;
        oss << "{\"uid\":" << node->uid
            << ",\"id\":" << node->data.id
            << ",\"name\":" << json::quote(node->data.fullName)
            << ",\"department\":" << json::quote(node->data.department)
            << ",\"color\":" << (node->color == RBColor::RED ? "\"RED\"" : "\"BLACK\"")
            << ",\"isNil\":false"
            << ",\"parentId\":" << (node->parent != nil_ ? node->parent->data.id : -1)
            << ",\"left\":" << serializeNode(node->left, depth + 1, maxDepth)
            << ",\"right\":" << serializeNode(node->right, depth + 1, maxDepth)
            << "}";
        return oss.str();
    }

    void destroyAllNodes() {
        if (!root_ || root_ == nil_) {
            root_ = nil_;
            size_ = 0;
            return;
        }
        std::vector<RBNode*> stack;
        stack.push_back(root_);
        while (!stack.empty()) {
            RBNode* cur = stack.back();
            stack.pop_back();
            if (cur->left != nil_) stack.push_back(cur->left);
            if (cur->right != nil_) stack.push_back(cur->right);
            delete cur;
        }
        root_ = nil_;
        size_ = 0;
    }

public:
    RedBlackTree() {
        nil_ = new RBNode(Employee{}, RBColor::BLACK);
        nil_->left = nil_;
        nil_->right = nil_;
        nil_->parent = nil_;
        root_ = nil_;
    }

    ~RedBlackTree() {
        destroyAllNodes();
        delete nil_;
        nil_ = nullptr;
    }

    RedBlackTree(const RedBlackTree&) = delete;
    RedBlackTree& operator=(const RedBlackTree&) = delete;

    RedBlackTree(RedBlackTree&& other)
        : nil_(other.nil_), root_(other.root_), size_(other.size_), counters_(other.counters_), trace_(nullptr) {
        // Leave moved-from object with a fresh empty sentinel so destructor/operations stay safe
        other.nil_ = new RBNode(Employee{}, RBColor::BLACK);
        other.nil_->left = other.nil_;
        other.nil_->right = other.nil_;
        other.nil_->parent = other.nil_;
        other.root_ = other.nil_;
        other.size_ = 0;
        other.counters_ = RBCounters{};
        other.trace_ = nullptr;
    }

    RedBlackTree& operator=(RedBlackTree&& other) {
        if (this != &other) {
            destroyAllNodes();
            delete nil_;
            nil_ = other.nil_;
            root_ = other.root_;
            size_ = other.size_;
            counters_ = other.counters_;
            trace_ = nullptr;
            other.nil_ = new RBNode(Employee{}, RBColor::BLACK);
            other.nil_->left = other.nil_;
            other.nil_->right = other.nil_;
            other.nil_->parent = other.nil_;
            other.root_ = other.nil_;
            other.size_ = 0;
            other.counters_ = RBCounters{};
            other.trace_ = nullptr;
        }
        return *this;
    }

    void clear() {
        destroyAllNodes();
        nil_->color = RBColor::BLACK;
        nil_->left = nil_;
        nil_->right = nil_;
        nil_->parent = nil_;
    }

    void resetCounters() {
        counters_ = RBCounters{};
    }

    RBCounters getCounters() const {
        return counters_;
    }

    size_t size() const { return size_; }
    bool empty() const { return size_ == 0; }
    int height() const { return calcHeight(root_); }

    bool insert(const Employee& emp) {
        RBNode* y = nil_;
        RBNode* x = root_;
        while (x != nil_) {
            y = x;
            ++counters_.comparisons;
            if (emp.id < x->data.id) {
                if (trace_) {
                    recordStep("COMPARE", "Compare " + std::to_string(emp.id) + " < " + std::to_string(x->data.id),
                               "Moving left from node #" + std::to_string(x->data.id) + ".", x->data.id);
                }
                x = x->left;
            } else if (emp.id > x->data.id) {
                ++counters_.comparisons;
                if (trace_) {
                    recordStep("COMPARE", "Compare " + std::to_string(emp.id) + " > " + std::to_string(x->data.id),
                               "Moving right from node #" + std::to_string(x->data.id) + ".", x->data.id);
                }
                x = x->right;
            } else {
                ++counters_.comparisons;
                if (trace_) {
                    recordStep("DUPLICATE", "Duplicate ID #" + std::to_string(emp.id),
                               "Employee ID #" + std::to_string(emp.id) + " already exists. Rejection.", x->data.id);
                }
                return false;
            }
        }

        RBNode* z = new RBNode(emp, RBColor::RED);
        z->left = nil_;
        z->right = nil_;
        z->parent = y;
        if (y == nil_) {
            root_ = z;
        } else if (z->data.id < y->data.id) {
            y->left = z;
        } else {
            y->right = z;
        }
        ++size_;

        if (trace_) {
            recordStep("INSERT", "Inserted #" + std::to_string(emp.id) + " as RED",
                       "New node #" + std::to_string(emp.id) + " attached as a RED leaf. Checking Red-Black properties...",
                       z->data.id, y != nil_ ? y->data.id : -1);
        }

        insertFixup(z);
        return true;
    }

    bool insertWithTrace(const Employee& emp, std::vector<TreeTraceStep>& outTrace) {
        outTrace.clear();
        TraceScope guard(&trace_, &outTrace);
        recordStep("START", "Insert #" + std::to_string(emp.id),
                   "Starting Red-Black insertion for " + emp.fullName + " (ID #" + std::to_string(emp.id) + ").", emp.id);
        uint64_t rotBefore = counters_.rotations;
        uint64_t recBefore = counters_.recolorings;
        bool ok = insert(emp);
        if (ok) {
            recordStep("COMPLETE", "Insertion Complete",
                       "Applied " + std::to_string(counters_.rotations - rotBefore) + " rotation(s) and " +
                       std::to_string(counters_.recolorings - recBefore) + " recoloring(s). Tree height: " +
                       std::to_string(height()) + ". All 5 RB invariants preserved.", emp.id);
        }
        return ok;
    }

    const Employee* search(int id) const {
        RBNode* node = findNode(id);
        return node != nil_ ? &node->data : nullptr;
    }

    const Employee* searchWithTrace(int id, std::vector<TreeTraceStep>& outTrace) const {
        outTrace.clear();
        TraceScope guard(&trace_, &outTrace);
        recordStep("START", "Search #" + std::to_string(id),
                   "Starting Red-Black Tree search for ID #" + std::to_string(id) + ".",
                   root_ != nil_ ? root_->data.id : -1);
        RBNode* cur = root_;
        int steps = 0;
        while (cur != nil_) {
            ++steps;
            ++counters_.comparisons;
            if (id < cur->data.id) {
                recordStep("COMPARE", "Go Left from #" + std::to_string(cur->data.id),
                           std::to_string(id) + " < " + std::to_string(cur->data.id) + " → follow left pointer.",
                           cur->data.id, cur->left != nil_ ? cur->left->data.id : -1);
                cur = cur->left;
            } else if (id > cur->data.id) {
                ++counters_.comparisons;
                recordStep("COMPARE", "Go Right from #" + std::to_string(cur->data.id),
                           std::to_string(id) + " > " + std::to_string(cur->data.id) + " → follow right pointer.",
                           cur->data.id, cur->right != nil_ ? cur->right->data.id : -1);
                cur = cur->right;
            } else {
                ++counters_.comparisons;
                recordStep("FOUND", "Found #" + std::to_string(id) + "!",
                           "Located " + cur->data.fullName + " (" + (cur->color == RBColor::RED ? "RED" : "BLACK") +
                           " node) in " + std::to_string(steps) + " visit(s).", cur->data.id);
                return &cur->data;
            }
        }
        recordStep("NOT_FOUND", "ID #" + std::to_string(id) + " not found",
                   "Reached NIL sentinel leaf after " + std::to_string(steps) + " visit(s).", -1);
        return nullptr;
    }

    bool update(const Employee& emp) {
        RBNode* node = findNode(emp.id);
        if (node == nil_) return false;
        node->data = emp;
        return true;
    }

    bool remove(int id) {
        RBNode* z = findNode(id);
        if (z == nil_) {
            if (trace_) {
                recordStep("NOT_FOUND", "ID #" + std::to_string(id) + " not found",
                           "Cannot delete: ID #" + std::to_string(id) + " is not in the Red-Black Tree.", -1);
            }
            return false;
        }

        if (trace_) {
            recordStep("DELETE", "Target #" + std::to_string(id) + " located",
                       "Deleting " + std::string(z->color == RBColor::RED ? "RED" : "BLACK") +
                       " node #" + std::to_string(id) + ".", z->data.id);
        }

        RBNode* y = z;
        RBColor yOriginalColor = y->color;
        RBNode* x = nil_;
        bool replacedWithSucc = false;
        int succId = -1;

        if (z->left == nil_) {
            x = z->right;
            transplant(z, z->right);
        } else if (z->right == nil_) {
            x = z->left;
            transplant(z, z->left);
        } else {
            y = minimum(z->right);
            yOriginalColor = y->color;
            x = y->right;
            replacedWithSucc = true;
            succId = y->data.id;
            if (y->parent == z) {
                x->parent = y;
            } else {
                transplant(y, y->right);
                y->right = z->right;
                y->right->parent = y;
            }
            transplant(z, y);
            y->left = z->left;
            y->left->parent = y;
            y->color = z->color;
        }

        NilResetGuard nilGuard(nil_);
        delete z;
        --size_;

        if (trace_) {
            if (replacedWithSucc) {
                recordStep("DELETE", "Replaced #" + std::to_string(id) + " with Successor #" + std::to_string(succId),
                           "Spliced inorder successor #" + std::to_string(succId) + " into #" + std::to_string(id) +
                           "'s position and inherited its " + (y->color == RBColor::RED ? "RED" : "BLACK") +
                           " color. Removed original node #" + std::to_string(id) + ".",
                           succId, x != nil_ ? x->data.id : -1);
            } else {
                recordStep("DELETE", "Removed #" + std::to_string(id),
                           "Removed " + std::string(yOriginalColor == RBColor::RED ? "RED" : "BLACK") +
                           " node #" + std::to_string(id) + " and spliced its child " +
                           (x != nil_ ? ("#" + std::to_string(x->data.id)) : std::string("NIL")) + " in place.",
                           x != nil_ ? x->data.id : -1);
            }
        }

        if (yOriginalColor == RBColor::BLACK) {
            if (trace_) {
                recordStep("RECOLOR", "Black node removed — fix-up required",
                           "A BLACK node was removed from the tree, which may violate Property 5 (equal black height). Running deleteFixup.",
                           x != nil_ ? x->data.id : (x->parent != nil_ ? x->parent->data.id : -1));
            }
            deleteFixup(x);
        }
        return true;
    }

    bool removeWithTrace(int id, std::vector<TreeTraceStep>& outTrace) {
        outTrace.clear();
        TraceScope guard(&trace_, &outTrace);
        recordStep("START", "Delete #" + std::to_string(id),
                   "Starting Red-Black deletion for ID #" + std::to_string(id) + ".", id);
        uint64_t rotBefore = counters_.rotations;
        uint64_t recBefore = counters_.recolorings;
        bool ok = remove(id);
        if (ok) {
            recordStep("COMPLETE", "Deletion Complete",
                       "Removed #" + std::to_string(id) + " using " +
                       std::to_string(counters_.rotations - rotBefore) + " rotation(s) and " +
                       std::to_string(counters_.recolorings - recBefore) + " recoloring(s). Tree height: " +
                       std::to_string(height()) + ".", -1);
        }
        return ok;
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

    RBValidationResult validate() const {
        RBValidationResult res;
        if (nil_->color != RBColor::BLACK) {
            res.valid = false;
            res.nilBlackOk = false;
            res.errors.push_back("NIL sentinel color is not BLACK.");
        }
        if (nil_->left != nil_ || nil_->right != nil_ || nil_->parent != nil_) {
            res.valid = false;
            res.nilIntegrityOk = false;
            res.errors.push_back("NIL sentinel links corrupted (left/right/parent must point to NIL).");
        }
        if (root_ == nil_) {
            res.nodeCount = 0;
            res.treeHeight = 0;
            res.blackHeight = 1;
            if (size_ != 0) {
                res.valid = false;
                res.errors.push_back("Root is NIL but tracked size=" + std::to_string(size_));
            }
            return res;
        }
        if (root_->color != RBColor::BLACK) {
            res.valid = false;
            res.rootBlackOk = false;
            res.errors.push_back("Root node #" + std::to_string(root_->data.id) + " is not BLACK.");
        }
        auto p = validateSubtree(root_, nil_, nullptr, nullptr, 0, res);
        res.treeHeight = p.first;
        res.blackHeight = p.second;
        if (res.nodeCount != size_) {
            res.valid = false;
            res.errors.push_back("Node count mismatch: counted=" + std::to_string(res.nodeCount) +
                                 " tracked=" + std::to_string(size_));
        }
        return res;
    }

    std::string toJson(int maxDepth = 10) const {
        if (root_ == nil_) return "null";
        return serializeNode(root_, 0, maxDepth);
    }
};

} // namespace empindex

