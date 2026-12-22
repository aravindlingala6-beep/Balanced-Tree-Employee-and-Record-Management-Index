#pragma once

#include <cstdint>
#include <string>
#include <vector>
#include <algorithm>
#include <sstream>
#include "Employee.hpp"
#include "JsonUtil.hpp"

namespace empindex {

struct HashStats {
    size_t bucketCount = 0;
    size_t elementCount = 0;
    size_t nonEmptyBuckets = 0;
    size_t maxChainLength = 0;
    double loadFactor = 0.0;
    double avgChainLength = 0.0;
    uint64_t collisions = 0;
    uint64_t comparisons = 0;
};

// Manual separate-chaining Hash Table keyed by Employee ID
class HashTable {
private:
    struct Node {
        Employee data;
        Node* next = nullptr;
        explicit Node(const Employee& e) : data(e) {}
    };

    std::vector<Node*> buckets_;
    size_t size_ = 0;
    mutable uint64_t collisions_ = 0;
    mutable uint64_t comparisons_ = 0;
    double maxLoadFactor_ = 0.75;
    bool autoRehash_ = true;

    // Knuth-style multiplicative / splitmix-inspired integer hash
    static size_t hashKey(int key, size_t bucketCount) {
        uint64_t x = static_cast<uint64_t>(static_cast<uint32_t>(key));
        x = (x ^ (x >> 16)) * 0x45d9f3bULL;
        x = (x ^ (x >> 16)) * 0x45d9f3bULL;
        x = x ^ (x >> 16);
        return static_cast<size_t>(x % bucketCount);
    }

    void rehash(size_t newBucketCount) {
        std::vector<Node*> newBuckets(newBucketCount, nullptr);
        for (Node* head : buckets_) {
            Node* cur = head;
            while (cur) {
                Node* next = cur->next;
                size_t idx = hashKey(cur->data.id, newBucketCount);
                cur->next = newBuckets[idx];
                newBuckets[idx] = cur;
                cur = next;
            }
        }
        buckets_.swap(newBuckets);
    }

public:
    explicit HashTable(size_t initialBuckets = 1031, bool autoRehash = true)
        : buckets_(std::max<size_t>(17, initialBuckets), nullptr),
          autoRehash_(autoRehash) {}

    ~HashTable() { clear(); }

    HashTable(const HashTable&) = delete;
    HashTable& operator=(const HashTable&) = delete;

    void clear(size_t newBuckets = 0) {
        for (Node*& head : buckets_) {
            Node* cur = head;
            while (cur) {
                Node* next = cur->next;
                delete cur;
                cur = next;
            }
            head = nullptr;
        }
        size_ = 0;
        if (newBuckets >= 17) {
            buckets_.assign(newBuckets, nullptr);
        }
    }

    void resetCounters() {
        collisions_ = 0;
        comparisons_ = 0;
    }

    size_t size() const { return size_; }
    bool empty() const { return size_ == 0; }
    size_t bucketCount() const { return buckets_.size(); }
    double loadFactor() const {
        return buckets_.empty() ? 0.0 : static_cast<double>(size_) / static_cast<double>(buckets_.size());
    }
    uint64_t collisions() const { return collisions_; }
    uint64_t comparisons() const { return comparisons_; }

    bool insert(const Employee& emp) {
        if (autoRehash_ && loadFactor() > maxLoadFactor_) {
            rehash(buckets_.size() * 2 + 1);
        }
        size_t idx = hashKey(emp.id, buckets_.size());
        Node* cur = buckets_[idx];
        bool hadExisting = (cur != nullptr);
        while (cur) {
            ++comparisons_;
            if (cur->data.id == emp.id) {
                return false; // Duplicate ID
            }
            cur = cur->next;
        }
        if (hadExisting) {
            ++collisions_;
        }
        Node* node = new Node(emp);
        node->next = buckets_[idx];
        buckets_[idx] = node;
        ++size_;
        return true;
    }

    const Employee* search(int id) const {
        size_t idx = hashKey(id, buckets_.size());
        Node* cur = buckets_[idx];
        while (cur) {
            ++comparisons_;
            if (cur->data.id == id) {
                return &cur->data;
            }
            cur = cur->next;
        }
        return nullptr;
    }

    bool update(const Employee& emp) {
        size_t idx = hashKey(emp.id, buckets_.size());
        Node* cur = buckets_[idx];
        while (cur) {
            ++comparisons_;
            if (cur->data.id == emp.id) {
                cur->data = emp;
                return true;
            }
            cur = cur->next;
        }
        return false;
    }

    bool remove(int id) {
        size_t idx = hashKey(id, buckets_.size());
        Node* cur = buckets_[idx];
        Node* prev = nullptr;
        while (cur) {
            ++comparisons_;
            if (cur->data.id == id) {
                if (prev) prev->next = cur->next;
                else buckets_[idx] = cur->next;
                delete cur;
                --size_;
                return true;
            }
            prev = cur;
            cur = cur->next;
        }
        return false;
    }

    HashStats stats() const {
        HashStats s;
        s.bucketCount = buckets_.size();
        s.elementCount = size_;
        s.loadFactor = loadFactor();
        s.collisions = collisions_;
        s.comparisons = comparisons_;
        for (Node* head : buckets_) {
            if (!head) continue;
            ++s.nonEmptyBuckets;
            size_t len = 0;
            for (Node* cur = head; cur; cur = cur->next) ++len;
            if (len > s.maxChainLength) s.maxChainLength = len;
        }
        s.avgChainLength = s.nonEmptyBuckets > 0
            ? static_cast<double>(size_) / static_cast<double>(s.nonEmptyBuckets)
            : 0.0;
        return s;
    }

    // Returns compact bucket distribution + sample chains for the UI explorer
    std::string toInspectorJson(size_t maxSampleBuckets = 64) const {
        HashStats s = stats();
        std::ostringstream oss;
        oss << "{\"bucketCount\":" << s.bucketCount
            << ",\"elementCount\":" << s.elementCount
            << ",\"nonEmptyBuckets\":" << s.nonEmptyBuckets
            << ",\"maxChainLength\":" << s.maxChainLength
            << ",\"loadFactor\":" << json::num(s.loadFactor, 4)
            << ",\"avgChainLength\":" << json::num(s.avgChainLength, 3)
            << ",\"collisions\":" << s.collisions
            << ",\"comparisons\":" << s.comparisons
            << ",\"chainHistogram\":[";

        // Histogram of chain lengths (0..10+)
        std::vector<size_t> hist(11, 0);
        for (Node* head : buckets_) {
            size_t len = 0;
            for (Node* cur = head; cur; cur = cur->next) ++len;
            if (len >= 10) hist[10]++;
            else hist[len]++;
        }
        for (size_t i = 0; i < hist.size(); ++i) {
            if (i > 0) oss << ",";
            oss << "{\"chainLength\":" << (i == 10 ? "\"10+\"" : json::quote(std::to_string(i)))
                << ",\"buckets\":" << hist[i] << "}";
        }
        oss << "],\"sampleBuckets\":[";

        size_t emitted = 0;
        for (size_t i = 0; i < buckets_.size() && emitted < maxSampleBuckets; ++i) {
            if (!buckets_[i]) continue;
            if (emitted > 0) oss << ",";
            oss << "{\"index\":" << i << ",\"items\":[";
            bool first = true;
            for (Node* cur = buckets_[i]; cur; cur = cur->next) {
                if (!first) oss << ",";
                first = false;
                oss << "{\"id\":" << cur->data.id
                    << ",\"fullName\":" << json::quote(cur->data.fullName)
                    << ",\"department\":" << json::quote(cur->data.department)
                    << "}";
            }
            oss << "]}";
            ++emitted;
        }
        oss << "]}";
        return oss.str();
    }

    size_t computeBucketIndex(int id) const {
        return hashKey(id, buckets_.size());
    }
};

} // namespace empindex

