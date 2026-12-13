#pragma once

#include "Model.h"
#include <charconv>
#include <system_error>
#include <utility>

namespace hcc {
namespace detail {

inline void appendNumber(std::string& text, std::uint32_t value) {
    char digits[10]; // UINT32_MAX in base 10
    const auto result = std::to_chars(digits, digits + sizeof(digits), value);
    text.append(digits, static_cast<std::size_t>(result.ptr - digits));
}

inline void appendField(std::string& text, const char* field, std::uint32_t value) {
    text += field;
    text += ' ';
    appendNumber(text, value);
    text += '\n';
}

inline void appendValues(std::string& text, const char* field, const Values& values) {
    appendField(text, field, static_cast<std::uint32_t>(values.size()));
    for (const auto& [id, value] : values) {
        text += id;
        text += ' ';
        const auto bits = value == 0 ? 0u : std::bit_cast<std::uint32_t>(value);
        for (int shift = 28; shift >= 0; shift -= 4)
            text += "0123456789abcdef"[(bits >> shift) & 15u];
        text += '\n';
    }
}

inline bool parseNumber(std::string_view text, std::uint32_t& out) {
    if (text.empty() || text.size() > 10 || (text.size() > 1 && text[0] == '0')) return false;
    const auto end = text.data() + text.size();
    const auto parsed = std::from_chars(text.data(), end, out, 10);
    return parsed.ec == std::errc{} && parsed.ptr == end;
}

inline bool parseFloat(std::string_view text, float& out) {
    if (text.size() != 8) return false;
    std::uint32_t bits = 0;
    for (const char ch : text) {
        bits <<= 4;
        if (ch >= '0' && ch <= '9') bits |= static_cast<std::uint32_t>(ch - '0');
        else if (ch >= 'a' && ch <= 'f') bits |= static_cast<std::uint32_t>(ch - 'a' + 10);
        else return false;
    }
    if (bits == 0x80000000u) return false; // canonical zero is unsigned
    out = std::bit_cast<float>(bits);
    return validFloat(out);
}

class Reader {
    std::string_view remaining;

    bool token(char delimiter, std::string_view& out) {
        const auto length = remaining.find(delimiter);
        if (!length || length == std::string_view::npos || length > MaxIdBytes) return false;
        out = remaining.substr(0, length);
        remaining.remove_prefix(length + 1);
        return true;
    }

    bool field(std::string_view name, std::string_view& out) {
        std::string_view found;
        return token(' ', found) && found == name && token('\n', out);
    }

    bool identifier(std::string_view name, std::string& out) {
        std::string_view value;
        if (!field(name, value) || !validId(value)) return false;
        out.assign(value);
        return true;
    }

    bool number(std::string_view name, std::uint32_t& out) {
        std::string_view value;
        return field(name, value) && parseNumber(value, out);
    }

    bool readValues(std::string_view name, Values& out, std::size_t limit) {
        std::uint32_t count = 0;
        if (!number(name, count) || count > limit) return false;
        for (std::uint32_t i = 0; i < count; ++i) {
            std::string_view id, raw;
            float value = 0;
            if (!token(' ', id) || !validId(id) || !token('\n', raw) || !parseFloat(raw, value) ||
                (!out.empty() && id <= out.rbegin()->first)) return false;
            out.emplace(std::string(id), value);
        }
        return true;
    }

public:
    explicit Reader(std::string_view bytes) : remaining(bytes) {}

    // Internal use with a fresh, empty candidate, never a live appearance.
    std::string read(const Catalog& catalog, std::uint32_t schema, Appearance& candidate) {
        if (remaining.size() > MaxPresetBytes) return "Preset exceeds byte limit";
        std::uint32_t version = 0;
        if (!number("HCC", version) || version != schema || schema > CurrentSchema ||
            !number("catalog", candidate.version) || candidate.version != catalog.version)
            return "Unsupported preset header, schema or catalog version";
        if (!identifier("profile", candidate.profile) || !identifier("character", candidate.character))
            return "Invalid preset identity";
        candidate.schema = schema==0 ? 1 : schema;
        if (schema >= 1) {
            std::string_view seed;
            if (!field("seed", seed)) return "Missing seed field";
            if (seed != "-") {
                std::uint32_t value = 0;
                if (!parseNumber(seed, value)) return "Invalid seed";
                candidate.seed = value;
            }
        }
        if (!readValues("morphs", candidate.morphs, MaxControls) ||
            !readValues("materials", candidate.materials, MaxControls - candidate.morphs.size()))
            return "Invalid, excessive or unordered control data";
        std::uint32_t count = 0;
        if (!number("equipment", count) || count > MaxEquipped) return "Invalid equipment count";
        for (std::uint32_t i = 0; i < count; ++i) {
            std::string_view slot, id;
            if (!token(' ', slot) || !validId(slot) || !token('\n', id) || !validId(id) ||
                (!candidate.equipment.empty() && slot <= candidate.equipment.rbegin()->first))
                return "Invalid or unordered equipment data";
            candidate.equipment.emplace(std::string(slot), std::string(id));
        }
        if (schema==2) {
            auto& r=candidate.render;
            std::uint32_t revision=0;
            if (!identifier("shader",r.style) || !number("defaults",revision) || revision!=shaderRevision)
                return "Invalid shader or defaults revision";
            if (!number("tweaks",count) || count>std::size(shaderControls)) return "Invalid shader control count";
            for (std::uint32_t i=0;i<count;++i) {
                std::string_view style,key,raw;
                std::uint32_t value=0;
                if (!token(' ',style) || !token(' ',key) || !token('\n',raw) || !parseNumber(raw,value))
                    return "Malformed shader control";
                TweakKey pair{style,key};
                if (!r.tweaks.empty() && pair<=r.tweaks.rbegin()->first) return "Duplicate or unordered shader control";
                r.tweaks.emplace(std::move(pair),value);
            }
            if (!number("colors",count) || count>768) return "Invalid color area count";
            for (std::uint32_t i=0;i<count;++i) {
                std::string_view id,enabled,mode,hex;
                if (!token(' ',id) || !token(' ',enabled) || !token(' ',mode) || !token('\n',hex) ||
                    (enabled!="0" && enabled!="1") || (!r.colors.empty() && id<=r.colors.rbegin()->first))
                    return "Invalid, duplicate or unordered color area";
                r.colors.emplace(std::string(id),ColorRule{std::string(mode),enabled=="1",hex=="-" ? "" : std::string(hex)});
            }
        }
        if (remaining != "end\n") return "Missing terminator or unexpected trailing data";
        return checkAppearance(catalog, candidate);
    }
};
} // namespace detail

inline std::string encode(const Catalog& catalog, const Appearance& state, std::string& out) {
    auto error = validate(catalog, state);
    if (!error.empty()) return error;
    std::string text;
    detail::appendField(text, "HCC", state.schema);
    detail::appendField(text, "catalog", state.version);
    text += "profile " + state.profile + "\ncharacter " + state.character + "\n";
    if (state.seed) detail::appendField(text, "seed", *state.seed);
    else text += "seed -\n";
    detail::appendValues(text, "morphs", state.morphs);
    detail::appendValues(text, "materials", state.materials);
    detail::appendField(text, "equipment", static_cast<std::uint32_t>(state.equipment.size()));
    for (const auto& [slot, id] : state.equipment) text += slot + ' ' + id + '\n';
    if (state.schema==2) {
        const auto& r=state.render;
        text += "shader "+r.style+"\n";
        detail::appendField(text,"defaults",shaderRevision);
        detail::appendField(text,"tweaks",static_cast<std::uint32_t>(r.tweaks.size()));
        for (const auto& [key,v] : r.tweaks) {
            text+=key.first+' ';
            detail::appendField(text,key.second.c_str(),v);
        }
        detail::appendField(text,"colors",static_cast<std::uint32_t>(r.colors.size()));
        for (const auto& [id,row] : r.colors)
            text+=id+(row.enabled ? " 1 " : " 0 ")+row.mode+' '+(row.hex.empty() ? "-" : row.hex)+'\n';
    }
    text += "end\n";
    if (text.size() > MaxPresetBytes) return "Preset exceeds byte limit";
    out = std::move(text);
    return {};
}

inline std::string decode(const Catalog& catalog, std::string_view wire, Appearance& out) {
    auto error = validateCatalog(catalog);
    if (!error.empty()) return error;
    Appearance candidate;
    error = detail::Reader(wire).read(catalog, catalog.schema, candidate);
    if (error.empty()) out = std::move(candidate);
    return error;
}

// The catalog version doubles as an asset revision. Use full strings for
// identity so two values with the same short hash can never alias.
inline std::string key(const Catalog& catalog, const Appearance& state,
                       std::uint32_t quality, std::string& out) {
    auto error = encode(catalog, state, out);
    if (error.empty()) detail::appendField(out, "quality", quality);
    return error;
}

// Migration tables are trusted application data. An empty destination
// explicitly retires a control or item. Unlisted IDs must still be supported.
struct Migration {
    std::uint32_t fromSchema = 1;
    Choices profiles, controls, items;
};

namespace detail {
inline const std::string& remap(const Choices& names, const std::string& oldId) {
    const auto it = names.find(oldId);
    return it == names.end() ? oldId : it->second;
}

template<class Definitions>
inline bool validTable(const Choices& names, const Definitions& source, const Definitions& dest,
                       bool canRetire) {
    if (names.size() > source.size()) return false;
    for (const auto& [oldId, newId] : names) {
        if (!validId(oldId) || !source.contains(oldId)) return false;
        if (canRetire && newId.empty()) continue;
        if (!validId(newId) || !dest.contains(newId)) return false;
    }
    return true;
}
} // namespace detail

inline std::string decode(const Catalog& catalog, std::string_view wire, Appearance& out,
                          const Catalog& previous, const Migration& changes) {
    auto error = validateCatalog(previous);
    if (!error.empty()) return error;
    error = validateCatalog(catalog);
    if (!error.empty()) return error;
    if (previous.version > catalog.version ||
        (previous.version == catalog.version && changes.fromSchema == catalog.schema))
        return "Migration requires an older source";
    if (!detail::validTable(changes.profiles, previous.profiles, catalog.profiles, false) ||
        !detail::validTable(changes.controls, previous.controls, catalog.controls, true) ||
        !detail::validTable(changes.items, previous.items, catalog.items, true))
        return "Invalid migration table";
    Appearance source, candidate;
    error = detail::Reader(wire).read(previous, changes.fromSchema, source);
    if (!error.empty()) return error;
    error = defaults(catalog, detail::remap(changes.profiles, source.profile),
                     source.character, candidate);
    if (!error.empty()) return error;
    candidate.seed = source.seed;
    candidate.render = std::move(source.render);
    IdSet written;
    for (const auto* inputs : {&source.morphs, &source.materials}) {
        auto& outputs = inputs == &source.morphs ? candidate.morphs : candidate.materials;
        for (const auto& [oldId, value] : *inputs) {
            const auto& id = detail::remap(changes.controls, oldId);
            if (id.empty()) continue;
            const auto dest = outputs.find(id);
            if (dest == outputs.end() || !written.insert(id).second)
                return "Missing, incompatible or ambiguous control migration for " + oldId;
            dest->second = value;
        }
    }
    for (const auto& entry : source.equipment) {
        const auto& id = detail::remap(changes.items, entry.second);
        if (id.empty()) continue;
        const auto item = catalog.items.find(id);
        if (item == catalog.items.end() || !candidate.equipment.emplace(item->second.slot, id).second)
            return "Missing or conflicting equipment migration";
    }
    error = detail::checkAppearance(catalog, candidate);
    if (error.empty()) out = std::move(candidate);
    return error;
}

} // namespace hcc
