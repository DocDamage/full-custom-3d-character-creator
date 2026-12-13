#pragma once

#include "Preset.h"
#include <deque>

namespace hcc {

// Single-owner editing session. Each successful change is one undo step.
// For slider drags submit only the final candidate with apply().
class Session {
    static constexpr std::size_t HistoryLimit = 64;
    Catalog catalog;
    Appearance state;
    std::deque<Appearance> past, future;
    IdSet locks;

    const Control* findControl(const std::string& id) const {
        if (!validId(id)) return nullptr;
        const auto it = catalog.controls.find(id);
        return (it != catalog.controls.end() && it->second.profiles.contains(state.profile))
            ? &it->second : nullptr;
    }

    static void push(std::deque<Appearance>& stack, Appearance& source) {
        if (stack.size() == HistoryLimit) stack.pop_front();
        stack.push_back(std::move(source));
    }

    bool step(std::deque<Appearance>& from, std::deque<Appearance>& to) {
        if (from.empty()) return false;
        push(to, state);
        state = std::move(from.back());
        from.pop_back();
        return true;
    }

    static float sample(std::uint64_t& cursor, const Control& spec) {
        // SplitMix64 high 24 bits, independent of stdlib distribution choices.
        auto value = (cursor += 0x9e3779b97f4a7c15ULL);
        value = (value ^ (value >> 30)) * 0xbf58476d1ce4e5b9ULL;
        value = (value ^ (value >> 27)) * 0x94d049bb133111ebULL;
        value ^= value >> 31;
        const auto fraction = static_cast<double>(value >> 40) / 16777216.0;
        const double low = spec.low, high = spec.high;
        const auto result = static_cast<float>(low * (1.0 - fraction) + high * fraction);
        return detail::validFloat(result) ? result : 0.0f;
    }

public:
    std::string begin(const Catalog& source, const Appearance& initial) {
        std::string bytes;
        auto error = encode(source, initial, bytes);
        if (!error.empty()) return error;
        catalog = source;
        state = initial;
        past.clear();
        future.clear();
        locks.clear();
        return {};
    }

    const Appearance& current() const { return state; }
    bool ready() const { return catalog.version != 0; }
    bool canUndo() const { return !past.empty(); }
    bool canRedo() const { return !future.empty(); }
    bool undo() { return step(past, future); }
    bool redo() { return step(future, past); }

    std::string apply(const Appearance& next) {
        if (!ready()) return "Session is not initialized";
        auto error = detail::checkAppearance(catalog, next);
        if (!error.empty() || state == next) return error;
        if (next.schema==2) {
            std::string bytes;
            error=encode(catalog,next,bytes);
            if (!error.empty()) return error;
        }
        push(past, state);
        state = next;
        future.clear();
        return {};
    }

    std::string setRender(const Render& render) {
        auto next=state;
        next.render=render;
        return apply(next);
    }

    std::string setValue(const std::string& id, float value) {
        const auto* spec = findControl(id);
        if (!spec) return "Unsupported control";
        auto next = state;
        (spec->material ? next.materials : next.morphs).insert_or_assign(id, value);
        return apply(next);
    }

    std::string equip(const std::string& slot, const std::string& id) {
        if (!validId(slot) || (!id.empty() && !validId(id))) return "Invalid equipment ID";
        auto next = state;
        if (id.empty()) next.equipment.erase(slot);
        else next.equipment.insert_or_assign(slot, id);
        return apply(next);
    }

    std::string resetValue(const std::string& id) {
        const auto* spec = findControl(id);
        if (!spec) return "Unsupported control";
        return setValue(id, spec->initial);
    }

    std::string resetGroup(const std::string& group) {
        auto next = state;
        bool matched = false;
        for (const auto& [id, spec] : catalog.controls) {
            if (spec.group != group || !spec.profiles.contains(state.profile)) continue;
            (spec.material ? next.materials : next.morphs).insert_or_assign(id, spec.initial);
            matched = true;
        }
        if (!matched) return "Unknown or unsupported group";
        return apply(next);
    }

    std::string resetAll() {
        Appearance next;
        auto error = defaults(catalog, state.profile, state.character, next);
        if (!error.empty()) return error;
        return apply(next);
    }

    bool locked(const std::string& id) const { return locks.contains(id); }

    std::string setLocked(const std::string& id, bool enabled) {
        if (!findControl(id)) return "Unsupported control";
        if (enabled) locks.insert(id);
        else locks.erase(id);
        return {};
    }

    // A host can adjust unlocked draws while preserving the draw order,
    // validation, lock semantics and a single undo transaction.
    std::string randomize(std::uint32_t seed,
                          float (*adjust)(const Control&,float) = nullptr) {
        auto next = state;
        next.seed = seed;
        std::uint64_t cursor = seed;
        for (const auto& [id, spec] : catalog.controls) {
            if (!spec.profiles.contains(state.profile)) continue;
            // Consume a draw for locked controls too, so unlocking one
            // channel does not shuffle the values of unrelated channels.
            const auto value = sample(cursor, spec);
            if (!locked(id)) {
                const auto selected = adjust ? adjust(spec,value) : value;
                (spec.material ? next.materials : next.morphs).insert_or_assign(id, selected);
            }
        }
        return apply(next);
    }
};

} // namespace hcc
