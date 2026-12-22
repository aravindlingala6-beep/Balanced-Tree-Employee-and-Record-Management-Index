#pragma once

#include <string>
#include <vector>
#include <sstream>
#include "Employee.hpp"
#include "JsonUtil.hpp"

namespace empindex {

enum class BatchOpType { INSERT, UPDATE, DELETE_OP };

inline std::string batchOpTypeToString(BatchOpType t) {
    switch (t) {
        case BatchOpType::INSERT: return "INSERT";
        case BatchOpType::UPDATE: return "UPDATE";
        case BatchOpType::DELETE_OP: return "DELETE";
    }
    return "UNKNOWN";
}

struct BatchOperation {
    int seqId = 0;
    BatchOpType type = BatchOpType::INSERT;
    Employee employee;
    int targetId = 0;
    std::string enqueuedAt;

    std::string toJson() const {
        std::ostringstream oss;
        oss << "{\"seqId\":" << seqId
            << ",\"type\":" << json::quote(batchOpTypeToString(type))
            << ",\"targetId\":" << targetId
            << ",\"employee\":" << json::employeeToJson(employee)
            << ",\"enqueuedAt\":" << json::quote(enqueuedAt)
            << "}";
        return oss.str();
    }
};

// Manual FIFO Linked-List Queue for Batch Employee Operations
class BatchQueue {
private:
    struct Node {
        BatchOperation data;
        Node* next = nullptr;
        explicit Node(const BatchOperation& op) : data(op) {}
    };

    Node* front_ = nullptr;
    Node* rear_ = nullptr;
    size_t size_ = 0;
    int nextSeqId_ = 1;

public:
    BatchQueue() = default;
    ~BatchQueue() { clear(); }

    BatchQueue(const BatchQueue&) = delete;
    BatchQueue& operator=(const BatchQueue&) = delete;

    void enqueue(BatchOperation op) {
        op.seqId = nextSeqId_++;
        if (op.targetId == 0) op.targetId = op.employee.id;
        Node* node = new Node(op);
        if (!rear_) {
            front_ = rear_ = node;
        } else {
            rear_->next = node;
            rear_ = node;
        }
        ++size_;
    }

    bool dequeue(BatchOperation& out) {
        if (!front_) return false;
        Node* temp = front_;
        out = temp->data;
        front_ = front_->next;
        if (!front_) rear_ = nullptr;
        delete temp;
        --size_;
        return true;
    }

    bool peek(BatchOperation& out) const {
        if (!front_) return false;
        out = front_->data;
        return true;
    }

    void clear() {
        while (front_) {
            Node* next = front_->next;
            delete front_;
            front_ = next;
        }
        rear_ = nullptr;
        size_ = 0;
    }

    size_t size() const { return size_; }
    bool empty() const { return size_ == 0; }

    std::vector<BatchOperation> listAll() const {
        std::vector<BatchOperation> out;
        out.reserve(size_);
        for (Node* cur = front_; cur; cur = cur->next) {
            out.push_back(cur->data);
        }
        return out;
    }
};

} // namespace empindex

