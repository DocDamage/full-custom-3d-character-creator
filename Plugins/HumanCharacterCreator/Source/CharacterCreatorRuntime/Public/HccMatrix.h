#pragma once
#include "HccStarter.h"
#include "HccSizeData.h"
#include <span>

namespace hcc {
enum class SizeRegion { Chest, Pelvis };

inline std::span<const SizeColumn> sizeColumns(std::string_view profile, SizeRegion region) {
    if (profile == "Female") {
        if (region == SizeRegion::Chest) return FemaleChest;
        if (region == SizeRegion::Pelvis) return FemalePelvis;
    }
    if (profile == "Male") {
        if (region == SizeRegion::Chest) return MaleChest;
        if (region == SizeRegion::Pelvis) return MalePelvis;
    }
    return {};
}

inline float sizeInput(std::int8_t value) {
    // Round once to binary32, matching browser presets even under fast math.
    return static_cast<float>(value / 100.0);
}

// Return zero for a custom mix. Derive the selection from the actual saved
// sliders so profile changes, manual edits, undo and old presets all agree.
inline int sizeStep(const Appearance& look, SizeRegion region) {
    const auto chart = sizeColumns(look.profile, region);
    if (chart.empty()) return 0;
    for (int i = 0; i < SizeStepCount; ++i) {
        bool match = true;
        for (const auto& column : chart) {
            const auto input = look.morphs.find(column.id);
            if (input == look.morphs.end() || input->second != sizeInput(column.hundredths[i])) {
                match = false;
                break;
            }
        }
        if (match) return i + 1;
    }
    return 0;
}

// A whole row is a single undo step. No other input or metadata is changed.
inline std::string applySizeStep(Session& session, SizeRegion region, int step) {
    if (step < 1 || step > SizeStepCount) return "Choose a size from 01 to 20";
    const auto chart = sizeColumns(session.current().profile, region);
    if (chart.empty()) return "No size chart for this selection";
    auto next = session.current();
    for (const auto& column : chart)
        next.morphs.insert_or_assign(column.id, sizeInput(column.hundredths[step - 1]));
    return session.apply(next);
}
} // namespace hcc
