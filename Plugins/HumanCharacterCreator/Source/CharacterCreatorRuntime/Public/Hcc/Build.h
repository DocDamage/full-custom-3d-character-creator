#pragma once

#include "Preset.h"
#include <algorithm>
#include <list>
#include <vector>

namespace hcc {

struct Request {
    std::uint64_t token;
    Appearance appearance;
    std::uint32_t quality;
    std::string key;
};

enum class Completion { Unknown, Stale, Failed, Commit };

// Per-character state machine, confined to its owning thread. It never
// launches work, touches UObjects, or assumes a particular engine callback.
class BuildQueue {
    std::uint64_t sequence = 0;
    std::uint64_t active = 0;
    std::optional<Request> pending;

public:
    BuildQueue() = default;
    BuildQueue(const BuildQueue&) = delete;
    BuildQueue& operator=(const BuildQueue&) = delete;

    std::string submit(const Catalog& catalog, const Appearance& state, std::uint32_t quality) {
        if (sequence == (std::numeric_limits<std::uint64_t>::max)()) return "Token limit reached";
        std::string identity;
        // Render settings belong in thumbnail keys, never in mesh identity.
        auto error=validate(catalog,state);
        if (!error.empty()) return error;
        auto geometry=state;
        geometry.render={};
        error = key(catalog, geometry, quality, identity);
        if (!error.empty()) return error;
        pending = Request{++sequence, state, quality, std::move(identity)};
        return {};
    }

    bool busy() const { return active != 0; }
    bool waiting() const { return pending.has_value(); }

    std::optional<Request> start() {
        if (busy() || !pending) return std::nullopt;
        active = pending->token;
        auto task = std::move(pending);
        pending.reset();
        return task;
    }

    [[nodiscard]] Completion finish(std::uint64_t token, bool success) {
        if (!active || active != token) return Completion::Unknown;
        active = 0;
        if (token != sequence) return Completion::Stale;
        return success ? Completion::Commit : Completion::Failed;
    }

    // Invalidate callbacks at owner teardown. The host controls the actual
    // lifetime/cancellation of engine resources, including abandoned work.
    void cancel() {
        pending.reset();
        active = 0;
    }
};

// Small per-owner cache. Entries charge the full key plus the caller's
// measured payload size. Full string equality also handles hash collisions.
// List order breaks frequency ties in favor of recently accessed entries.
template<class Value>
class Cache {
    struct Entry {
        std::string key;
        Value payload;
        std::size_t charge;
        std::uint64_t hits;
        bool pinned;
    };
    using Storage = std::list<Entry>;
    using Position = typename Storage::iterator;
    Storage records;
    std::size_t entryLimit, byteLimit, used = 0;

    Position findKey(const std::string& identity) {
        return std::find_if(records.begin(), records.end(),
            [&](const Entry& record) { return record.key == identity; });
    }

public:
    Cache(std::size_t entries, std::size_t memory) : entryLimit(entries), byteLimit(memory) {}
    Cache(const Cache&) = delete;
    Cache& operator=(const Cache&) = delete;
    std::size_t count() const { return records.size(); }
    std::size_t bytes() const { return used; }

    Value* get(const std::string& identity) {
        auto item = findKey(identity);
        if (item == records.end()) return nullptr;
        if (item->hits != (std::numeric_limits<std::uint64_t>::max)()) ++item->hits;
        if (item != records.begin()) records.splice(records.begin(), records, item);
        return &item->payload;
    }

    bool pin(const std::string& identity, bool enabled) {
        const auto item = findKey(identity);
        if (item == records.end()) return false;
        item->pinned = enabled;
        return true;
    }

    // Duplicate keys are immutable. Preflight eviction so a rejected put
    // cannot discard usable records, even with multiple pinned entries.
    bool put(std::string identity, Value value, std::size_t payloadBytes) {
        if (!entryLimit || !payloadBytes || identity.empty() ||
            identity.size() > MaxPresetBytes + 32 || identity.size() > byteLimit ||
            payloadBytes > byteLimit - identity.size() || findKey(identity) != records.end())
            return false;
        const auto charge = payloadBytes + identity.size();
        auto remaining = used;
        if (records.size() == entryLimit || remaining > byteLimit - charge) {
            std::vector<Position> victims;
            for (auto it = records.begin(); it != records.end(); ++it)
                if (!it->pinned) victims.push_back(it);
            std::stable_sort(victims.begin(), victims.end(),
                [](const Position& a, const Position& b) { return a->hits > b->hits; });
            auto keep = victims.size();
            while (records.size() - (victims.size() - keep) >= entryLimit ||
                   remaining > byteLimit - charge) {
                if (!keep) return false;
                remaining -= victims[--keep]->charge;
            }
            while (keep < victims.size()) records.erase(victims[keep++]);
        }
        records.push_front({std::move(identity), std::move(value), charge, 0, false});
        used = remaining + charge;
        return true;
    }
};

} // namespace hcc
