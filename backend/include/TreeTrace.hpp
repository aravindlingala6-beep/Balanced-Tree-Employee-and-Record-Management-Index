#pragma once

#include <string>
#include <vector>
#include <sstream>
#include "JsonUtil.hpp"

namespace empindex {

struct TreeTraceStep {
    std::string action;      // e.g. "COMPARE", "INSERT", "ROTATE_LL", "ROTATE_RR", "ROTATE_LR", "ROTATE_RL", "RECOLOR", "DELETE", "FOUND", "NOT_FOUND", "COMPLETE"
    std::string title;       // Short label for badge
    std::string description; // Human-readable explanation
    int highlightId = -1;    // Active node ID
    int secondaryId = -1;    // Secondary node (e.g. rotated child, uncle, parent)
    int pivotId = -1;        // Exact rotation pivot node ID (for curved arc animation)
    std::string rotationDir; // "LEFT", "RIGHT", or ""
    std::string treeJson;    // Serialized JSON snapshot of the tree at this step

    std::string toJson() const {
        std::ostringstream oss;
        oss << "{\"action\":" << json::quote(action)
            << ",\"title\":" << json::quote(title)
            << ",\"description\":" << json::quote(description)
            << ",\"highlightId\":" << highlightId
            << ",\"secondaryId\":" << secondaryId
            << ",\"pivotId\":" << pivotId
            << ",\"rotationDir\":" << json::quote(rotationDir)
            << ",\"tree\":" << (treeJson.empty() ? "null" : treeJson)
            << "}";
        return oss.str();
    }
};

inline std::string traceToJson(const std::vector<TreeTraceStep>& steps) {
    std::ostringstream oss;
    oss << "[";
    for (size_t i = 0; i < steps.size(); ++i) {
        if (i > 0) oss << ",";
        oss << steps[i].toJson();
    }
    oss << "]";
    return oss.str();
}

} // namespace empindex

