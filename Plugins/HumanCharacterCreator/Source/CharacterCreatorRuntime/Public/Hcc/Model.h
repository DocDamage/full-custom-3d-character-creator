#pragma once

#include "Render.h"
#include <bit>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>

namespace hcc {

inline constexpr std::uint32_t CurrentSchema = 2;
inline constexpr std::size_t MaxIdBytes = 64;
inline constexpr std::size_t MaxProfiles = 64;
inline constexpr std::size_t MaxControls = 512;
inline constexpr std::size_t MaxItems = 2048;
inline constexpr std::size_t MaxEquipped = 64;
inline constexpr std::size_t MaxPresetBytes = 65536;

using IdSet = std::set<std::string>;
using Values = std::map<std::string, float>;
using Choices = std::map<std::string, std::string>;

struct Control {
    std::string group;
    float low = 0, high = 0, initial = 0;
    bool material = false;
    IdSet profiles;
};

struct Item {
    std::string slot;
    IdSet profiles;
    std::uint64_t covers = 0, excludes = 0;
    // Optional dependent settings require an equipped style in the named slot.
    std::string parentSlot{};
};

struct Catalog {
    std::uint32_t version = 0;
    IdSet profiles;
    std::map<std::string, Control> controls;
    std::map<std::string, Item> items;
    std::uint32_t schema = 1; // Generic hosts opt into the rendering extension explicitly.
};

struct Appearance {
    std::uint32_t schema = CurrentSchema, version = 0;
    std::string profile, character;
    Values morphs, materials;
    Choices equipment;
    std::optional<std::uint32_t> seed;
    Render render{};
    bool operator==(const Appearance&) const = default;
};

inline bool validId(std::string_view id) {
    if (id.empty() || id.size() > MaxIdBytes) return false;
    for (char ch : id) {
        if ((ch < 'A' || ch > 'Z') && (ch < 'a' || ch > 'z') &&
            (ch < '0' || ch > '9') && ch != '_' && ch != '-' && ch != '.') return false;
    }
    return true;
}

namespace detail {
static_assert(sizeof(float) == 4 && std::numeric_limits<float>::is_iec559,
              "The HCC wire protocol requires IEEE 754 binary32");

// Bit tests remain effective with finite-math optimization. Exclude denormals
// because a process in flush-to-zero mode may silently compare them as zero.
inline bool validFloat(float value) {
    const auto bits = std::bit_cast<std::uint32_t>(value) & 0x7fffffffu;
    return bits == 0 || (bits >= 0x00800000u && bits < 0x7f800000u);
}

inline bool validSupport(const IdSet& supported, const IdSet& profiles) {
    if (supported.empty() || supported.size() > profiles.size()) return false;
    for (const auto& id : supported) {
        if (!validId(id) || !profiles.contains(id)) return false;
    }
    return true;
}
} // namespace detail

// All fallible operations return an empty diagnostic on success.
inline std::string validateCatalog(const Catalog& catalog) {
    if (!catalog.schema || catalog.schema>CurrentSchema) return "Unsupported catalog schema";
    if (!catalog.version) return "Missing catalog version";
    if (catalog.profiles.empty() || catalog.profiles.size() > MaxProfiles ||
        catalog.controls.size() > MaxControls || catalog.items.size() > MaxItems)
        return "Catalog counts outside limits";
    for (const auto& id : catalog.profiles)
        if (!validId(id)) return "Invalid profile ID";
    for (const auto& [id, spec] : catalog.controls) {
        if (!validId(id) || !validId(spec.group)) return "Invalid control ID or group";
        if (!detail::validSupport(spec.profiles, catalog.profiles))
            return "Invalid control profile list for " + id;
        if (!detail::validFloat(spec.low) || !detail::validFloat(spec.high) ||
            !detail::validFloat(spec.initial) || spec.low >= spec.high ||
            spec.initial < spec.low || spec.initial > spec.high)
            return "Invalid range or default for " + id;
    }
    for (const auto& [id, item] : catalog.items) {
        if (!validId(id) || !validId(item.slot)) return "Invalid item ID or slot";
        if (!detail::validSupport(item.profiles, catalog.profiles))
            return "Invalid item profile list for " + id;
    }
    return {};
}

namespace detail {
// Internal fast path. The caller owns a previously validated immutable catalog.
inline std::string checkAppearance(const Catalog& catalog, const Appearance& state) {
    if (state.schema != catalog.schema || state.version != catalog.version)
        return "Unsupported schema or catalog version";
    if (state.schema==1 && state.render!=Render{}) return "Shader controls require HCC 2";
    if (auto error=checkRender(state.render); !error.empty()) return error;
    if (!validId(state.character) || !validId(state.profile) ||
        !catalog.profiles.contains(state.profile)) return "Invalid character or profile";
    if (state.morphs.size() > MaxControls || state.materials.size() > MaxControls ||
        state.morphs.size() + state.materials.size() > MaxControls ||
        state.equipment.size() > MaxEquipped) return "Appearance counts outside limits";
    std::size_t expected = 0;
    for (const auto& [id, spec] : catalog.controls) {
        if (!spec.profiles.contains(state.profile)) continue;
        ++expected;
        const auto& values = spec.material ? state.materials : state.morphs;
        const auto it = values.find(id);
        if (it == values.end()) return "Missing value for " + id;
        if (!validFloat(it->second) || it->second < spec.low || it->second > spec.high)
            return "Invalid value for " + id;
    }
    if (expected != state.morphs.size() + state.materials.size())
        return "Unknown, misplaced or unsupported control";
    std::uint64_t occupied = 0, blocked = 0;
    for (const auto& [slot, id] : state.equipment) {
        if (!validId(slot) || !validId(id)) return "Invalid slot or item ID";
        const auto it = catalog.items.find(id);
        if (it == catalog.items.end()) return "Unknown item " + id;
        const auto& item = it->second;
        if (!item.parentSlot.empty()) {
            const auto parent=state.equipment.find(item.parentSlot);
            if (parent==state.equipment.end() || parent->second==item.parentSlot)
                return "Missing parent equipment for " + id;
        }
        if (item.slot != slot) return "Wrong slot for " + id;
        if (!item.profiles.contains(state.profile)) return "Unsupported profile for " + id;
        if ((item.covers & blocked) || (item.excludes & occupied))
            return "Region conflict with earlier equipment for " + id;
        occupied |= item.covers;
        blocked |= item.excludes;
    }
    return {};
}
} // namespace detail

inline std::string validate(const Catalog& catalog, const Appearance& state) {
    auto error = validateCatalog(catalog);
    if (!error.empty()) return error;
    return detail::checkAppearance(catalog, state);
}

inline std::string defaults(const Catalog& catalog, std::string profile, std::string character,
                            Appearance& out) {
    auto error = validateCatalog(catalog);
    if (!error.empty()) return error;
    if (!validId(profile) || !catalog.profiles.contains(profile) || !validId(character))
        return "Invalid character or profile";
    Appearance result;
    result.profile = std::move(profile);
    result.character = std::move(character);
    result.version = catalog.version;
    result.schema = catalog.schema;
    for (const auto& [id, spec] : catalog.controls) {
        if (spec.profiles.contains(result.profile))
            (spec.material ? result.materials : result.morphs).emplace(id, spec.initial);
    }
    out = std::move(result);
    return {};
}

inline std::uint64_t coverage(const Catalog& catalog, const Appearance& state) {
    if (!validate(catalog, state).empty()) return 0;
    std::uint64_t mask = 0;
    for (const auto& choice : state.equipment) mask |= catalog.items.find(choice.second)->second.covers;
    return mask;
}

} // namespace hcc
