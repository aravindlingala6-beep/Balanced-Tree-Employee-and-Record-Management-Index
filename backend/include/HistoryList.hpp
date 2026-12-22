#pragma once

#include <chrono>
#include <ctime>
#include <iomanip>
#include <sstream>
#include <string>
#include <vector>
#include "JsonUtil.hpp"

namespace empindex {

inline std::string currentTimestamp() {
    auto now = std::chrono::system_clock::now();
    auto tt = std::chrono::system_clock::to_time_t(now);
    std::tm buf{};
#ifdef _WIN32
    localtime_s(&buf, &tt);
#else
    localtime_r(&tt, &buf);
#endif
    std::ostringstream oss;
    oss << std::put_time(&buf, "%Y-%m-%d %H:%M:%S");
    return oss.str();
}

struct HistoryEntry {
    int entryId = 0;
    int employeeId = 0;
    std::string operation; // INSERT, UPDATE, DELETE, BATCH_INSERT, ...
    std::string previousValue;
    std::string updatedValue;
    std::string timestamp;

    std::string toJson() const {
        std::ostringstream oss;
        oss << "{\"entryId\":" << entryId
            << ",\"employeeId\":" << employeeId
            << ",\"operation\":" << json::quote(operation)
            << ",\"previousValue\":" << json::quote(previousValue)
            << ",\"updatedValue\":" << json::quote(updatedValue)
            << ",\"timestamp\":" << json::quote(timestamp)
            << "}";
        return oss.str();
    }
};

// Manual Singly Linked List for Employee Change History (newest-first head insertion)
class HistoryList {
private:
    struct Node {
        HistoryEntry data;
        Node* next = nullptr;
        explicit Node(const HistoryEntry& e) : data(e) {}
    };

    Node* head_ = nullptr;
    size_t size_ = 0;
    int nextEntryId_ = 1;
    size_t maxEntries_ = 5000;

    void trimTailIfNeeded() {
        if (size_ <= maxEntries_) return;
        Node* cur = head_;
        size_t keep = maxEntries_ - 1;
        for (size_t i = 0; i < keep && cur; ++i) {
            cur = cur->next;
        }
        if (cur && cur->next) {
            Node* toDelete = cur->next;
            cur->next = nullptr;
            while (toDelete) {
                Node* next = toDelete->next;
                delete toDelete;
                toDelete = next;
                --size_;
            }
        }
    }

public:
    explicit HistoryList(size_t maxEntries = 5000) : maxEntries_(maxEntries) {}
    ~HistoryList() { clear(); }

    HistoryList(const HistoryList&) = delete;
    HistoryList& operator=(const HistoryList&) = delete;

    void add(int employeeId, const std::string& operation,
             const std::string& previousValue, const std::string& updatedValue) {
        HistoryEntry entry;
        entry.entryId = nextEntryId_++;
        entry.employeeId = employeeId;
        entry.operation = operation;
        entry.previousValue = previousValue;
        entry.updatedValue = updatedValue;
        entry.timestamp = currentTimestamp();

        Node* node = new Node(entry);
        node->next = head_;
        head_ = node;
        ++size_;

        if (size_ > maxEntries_) {
            trimTailIfNeeded();
        }
    }

    void clear() {
        Node* cur = head_;
        while (cur) {
            Node* next = cur->next;
            delete cur;
            cur = next;
        }
        head_ = nullptr;
        size_ = 0;
    }

    size_t size() const { return size_; }
    bool empty() const { return size_ == 0; }

    std::vector<HistoryEntry> getAll(size_t limit = 500) const {
        std::vector<HistoryEntry> out;
        Node* cur = head_;
        while (cur && out.size() < limit) {
            out.push_back(cur->data);
            cur = cur->next;
        }
        return out;
    }

    std::vector<HistoryEntry> getByEmployeeId(int employeeId, size_t limit = 500) const {
        std::vector<HistoryEntry> out;
        Node* cur = head_;
        while (cur && out.size() < limit) {
            if (cur->data.employeeId == employeeId) {
                out.push_back(cur->data);
            }
            cur = cur->next;
        }
        return out;
    }
};

} // namespace empindex

