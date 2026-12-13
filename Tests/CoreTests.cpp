// Synthetic data only. These tests do not load assets or an engine.
#include "Hcc/Core.h"
#include <cstdio>
#include <cstdlib>
#include <memory>
#include <random>

namespace core_test {

using namespace hcc;
static unsigned long checks = 0;
static void check(bool ok, const char* expr, int line) {
    ++checks;
    if (!ok) {
        std::fprintf(stderr, "CoreTests.cpp:%d failure: %s\n", line, expr);
        std::exit(EXIT_FAILURE);
    }
}
#define HCC_TEST(expr) ::core_test::check(static_cast<bool>(expr), #expr, __LINE__)
#define HCC_OK(expr) HCC_TEST((expr).empty())
#define HCC_BAD(expr) HCC_TEST(!(expr).empty())

static Catalog fixture() {
    Catalog c;
    c.version = 7;
    c.profiles = {"alpha", "beta"};
    c.controls = {
        {"a", {"body", -1, 1, 0, false, c.profiles}},
        {"b", {"body", 0, 1, .5f, false, {"alpha"}}},
        {"c", {"tint", 0, 1, .25f, true, c.profiles}},
        {"d", {"tint", -1, 1, 0, true, {"beta"}}}
    };
    c.items = {
        {"cap", {"head", c.profiles, 1, 0}},
        {"coat", {"torso", c.profiles, 2, 0}},
        {"hood", {"torso", c.profiles, 3, 1}},
        {"boots", {"feet", {"alpha"}, 4, 0}},
        {"bib", {"collar", c.profiles, 8, 2}},
        {"trim", {"neck", c.profiles, 2, 0}}
    };
    return c;
}

static Appearance base(const Catalog& c, const char* profile = "alpha") {
    Appearance a;
    HCC_OK(defaults(c, profile, "char-001", a));
    return a;
}

static void validation() {
    Catalog c = fixture();
    auto a = base(c);
    HCC_TEST(a.morphs.size() == 2 && a.materials.size() == 1 && a.equipment.empty());
    HCC_TEST(validId(std::string(64, 'x')) && !validId(std::string(65, 'x')));
    HCC_TEST(!validId("") && !validId("\n") && !validId("\xc3\xa9") && !validId("a/b"));
    HCC_TEST(validId("Ab_c.d-0"));
    HCC_OK(validate(c, a));
    HCC_BAD(validateCatalog(Catalog{}));
    auto temp = c;
    temp.profiles.insert("invalid name");
    HCC_BAD(validateCatalog(temp));
    temp = c;
    temp.controls["a"].high = temp.controls["a"].low;
    HCC_BAD(validateCatalog(temp));
    temp = c;
    temp.controls["b"].initial = std::numeric_limits<float>::infinity();
    HCC_BAD(validateCatalog(temp));
    temp = c;
    temp.controls["b"].profiles = {"gamma"};
    HCC_BAD(validateCatalog(temp));
    temp = c;
    temp.items["boots"].profiles.clear();
    HCC_BAD(validateCatalog(temp));
    temp = c;
    temp.controls["a"].initial = -2;
    HCC_BAD(validateCatalog(temp));
    temp = c;
    temp.items["cap"].slot = "";
    HCC_BAD(validateCatalog(temp));
    for (float value : {-1.0001f, 1.0001f, std::numeric_limits<float>::quiet_NaN(),
                        std::numeric_limits<float>::infinity(), -std::numeric_limits<float>::infinity(),
                        std::bit_cast<float>(1u)}) {
        auto invalid = a;
        invalid.morphs["a"] = value;
        HCC_BAD(validate(c, invalid));
    }
    auto invalid = a;
    invalid.morphs.erase("a");
    HCC_BAD(validate(c, invalid));
    invalid.materials["a"] = 0;
    HCC_BAD(validate(c, invalid));
    invalid = a;
    invalid.materials["d"] = 0;
    HCC_BAD(validate(c, invalid));
    invalid = a;
    invalid.schema++;
    HCC_BAD(validate(c, invalid));
    invalid = a;
    invalid.character = "";
    HCC_BAD(validate(c, invalid));
    invalid = a;
    invalid.version++;
    HCC_BAD(validate(c, invalid));
    HCC_BAD(defaults(c, "missing", "char", a));
    HCC_TEST(a == base(c));
    a.equipment = {{"head", "cap"}, {"torso", "coat"}, {"feet", "boots"}};
    HCC_OK(validate(c, a));
    HCC_TEST(coverage(c, a) == 7);
    a.equipment["neck"] = "trim"; // permitted overlap
    HCC_OK(validate(c, a));
    a.equipment["torso"] = "hood";
    HCC_BAD(validate(c, a));
    HCC_TEST(!coverage(c, a));
    a.equipment = {{"collar", "bib"}, {"torso", "coat"}};
    HCC_BAD(validate(c, a));
    a.equipment = {{"feet", "coat"}};
    HCC_BAD(validate(c, a));
    a.equipment = {{"feet", "missing"}};
    HCC_BAD(validate(c, a));
    auto b = base(c, "beta");
    b.equipment = {{"feet", "boots"}};
    HCC_BAD(validate(c, b));
    std::puts("PASS catalog validation, profile support, ranges, slots, coverage and conflicts");
}

static std::string changed(std::string text, const std::string& before, const std::string& after) {
    const auto start = text.find(before);
    HCC_TEST(start != std::string::npos);
    text.replace(start, before.size(), after);
    return text;
}

static void codec() {
    const auto c = fixture();
    auto a = base(c);
    a.morphs["a"] = -0.f;
    a.equipment = {{"head", "cap"}, {"torso", "coat"}};
    a.seed = 4294967295u;
    std::string wire;
    HCC_OK(encode(c, a, wire));
    HCC_TEST(wire ==
        "HCC 1\ncatalog 7\nprofile alpha\ncharacter char-001\nseed 4294967295\n"
        "morphs 2\na 00000000\nb 3f000000\nmaterials 1\nc 3e800000\n"
        "equipment 2\nhead cap\ntorso coat\nend\n");
    auto state = base(c, "beta");
    HCC_OK(decode(c, wire, state));
    HCC_TEST(state == a);
    std::string copy;
    HCC_OK(encode(c, state, copy));
    HCC_TEST(wire == copy);
    std::string k1, k2;
    HCC_OK(key(c, a, 0, k1));
    HCC_OK(key(c, state, 1, k2));
    HCC_TEST(k1 != k2);
    auto next = c;
    ++next.version;
    ++state.version;
    HCC_OK(key(next, state, 0, k2));
    HCC_TEST(k1 != k2);
    HCC_BAD(encode(c, state, copy));
    HCC_TEST(copy == wire);
    auto reject = [&](std::string_view text) {
        HCC_BAD(decode(c, text, state));
        HCC_TEST(state.version == next.version);
    };
    for (std::size_t end = 0; end < wire.size(); ++end) reject(std::string_view(wire).substr(0, end));
    reject(std::string(MaxPresetBytes + 1, 'a'));
    reject(wire + '\0');
    reject(wire + "unexpected");
    reject(changed(wire, "HCC 1", "HCC 0"));
    reject(changed(wire, "catalog 7", "catalog 07"));
    reject(changed(wire, "seed 4294967295", "seed 4294967296"));
    reject(changed(wire, "seed 4294967295", "seed +2"));
    reject(changed(wire, "char-001", "name with spaces"));
    reject(changed(wire, "morphs 2", "morphs 513"));
    reject(changed(wire, "equipment 2", "equipment 65"));
    reject(changed(wire, "torso coat", "head cap"));
    reject(changed(wire, "b 3f000000", "a 3f000000"));
    reject(changed(wire, "head cap\ntorso coat", "torso coat\nhead cap"));
    reject(changed(wire, "torso coat", "torso hood"));
    for (const char* raw : {"7f800000", "ff800000", "7fc00000", "7fb00000", "80000000",
                            "40000000", "00000001", "G0000000", "3F000000", "0", "-0", "nan"})
        reject(changed(wire, "00000000", raw));

    // Malformed input must never mutate state. Every accepted byte string
    // must be canonical and reproduce itself exactly when re-encoded.
    std::mt19937 rng(897u);
    for (int i = 0; i < 10000; ++i) {
        std::string mutation = wire;
        for (auto n = 1 + rng() % 6; n; --n)
            mutation[rng() % mutation.size()] = static_cast<char>(rng() & 255);
        const auto before = state;
        if (decode(c, mutation, state).empty()) {
            HCC_OK(validate(c, state));
            HCC_OK(encode(c, state, copy));
            HCC_TEST(copy == mutation);
        } else HCC_TEST(before == state);
    }
    std::puts("PASS canonical round trip, keys, every truncation, 10000 seeded byte mutations");
}

static void limits() {
    Catalog c;
    c.version = 1;
    c.profiles = {std::string(MaxIdBytes, 'p')};
    const auto longId = [](std::size_t value) {
        auto text = std::to_string(value);
        return std::string(MaxIdBytes - text.size(), 'x') + text;
    };
    for (std::size_t i = 0; i < MaxControls; ++i)
        c.controls.emplace(longId(i), Control{"group", -1, 1, .25f, i % 2 != 0, c.profiles});
    for (std::size_t i = 0; i < MaxItems; ++i)
        c.items.emplace(longId(i), Item{longId(i), c.profiles, 0, 0});
    Appearance a, b;
    HCC_OK(defaults(c, *c.profiles.begin(), std::string(MaxIdBytes, 'c'), a));
    for (std::size_t i = 0; i < MaxEquipped; ++i) a.equipment[longId(i)] = longId(i);
    std::string wire;
    HCC_OK(encode(c, a, wire));
    HCC_TEST(wire.size() <= MaxPresetBytes);
    HCC_OK(decode(c, wire, b));
    HCC_TEST(a == b);
    a.equipment[longId(MaxEquipped)] = longId(MaxEquipped);
    HCC_BAD(validate(c, a));
    c.items.emplace("excess", Item{"slot", c.profiles, 0, 0});
    HCC_BAD(validateCatalog(c));
    c.items.erase("excess");
    c.controls.emplace("excess", Control{"group", -1, 1, 0, false, c.profiles});
    HCC_BAD(validateCatalog(c));
    std::puts("PASS maximum-size supported preset and above-limit rejection");
}

static void migrations() {
    const auto oldCatalog = fixture();
    auto source = base(oldCatalog);
    source.morphs["a"] = -.25f;
    source.equipment = {{"head", "cap"}, {"feet", "boots"}};
    source.seed = 123;
    std::string wire;
    HCC_OK(encode(oldCatalog, source, wire));
    Catalog current;
    current.version = 8;
    current.profiles = {"new"};
    current.controls = {
        {"shape", {"body", -1, 1, 0, false, current.profiles}},
        {"added", {"body", -1, 1, .75f, false, current.profiles}},
        {"c", {"tint", 0, 1, .25f, true, current.profiles}}
    };
    current.items = {{"hat", {"hatSlot", current.profiles, 1, 0}}};
    Migration m{1, {{"alpha", "new"}}, {{"a", "shape"}, {"b", ""}}, {{"cap", "hat"}, {"boots", ""}}};
    Appearance target;
    HCC_BAD(decode(current, wire, target));
    HCC_OK(decode(current, wire, target, oldCatalog, m));
    HCC_TEST(target.version == 8 && target.profile == "new" && target.seed == 123);
    HCC_TEST(target.morphs.size() == 2 && target.morphs["shape"] == -.25f &&
             target.morphs["added"] == .75f);
    HCC_TEST(target.equipment.size() == 1 && target.equipment["hatSlot"] == "hat");
    const auto saved = target;
    auto bad = m;
    bad.controls["b"] = "shape";
    HCC_BAD(decode(current, wire, target, oldCatalog, bad));
    bad = m;
    bad.items.erase("boots");
    HCC_BAD(decode(current, wire, target, oldCatalog, bad));
    bad = m;
    bad.controls["x"] = "shape";
    HCC_BAD(decode(current, wire, target, oldCatalog, bad));
    HCC_BAD(decode(current, changed(wire, "b 3f000000", "b 40800000"), target, oldCatalog, m));
    current.controls["shape"].low = 0;
    HCC_BAD(decode(current, wire, target, oldCatalog, m));
    HCC_TEST(target == saved);
    auto legacy = changed(changed(wire, "HCC 1", "HCC 0"), "seed 123\n", "");
    HCC_BAD(decode(oldCatalog, legacy, target));
    Migration upgrade;
    upgrade.fromSchema = 0;
    HCC_OK(decode(oldCatalog, legacy, target, oldCatalog, upgrade));
    source.seed.reset();
    HCC_TEST(target == source);
    std::puts("PASS schema and catalog migration, rename, retire, initialization and rollback");
}

static void editing() {
    const auto c = fixture();
    const auto original = base(c);
    Session s;
    HCC_BAD(s.apply(original));
    HCC_BAD(s.randomize(1));
    HCC_TEST(!s.ready() && !s.undo() && !s.redo());
    HCC_OK(s.begin(c, original));
    HCC_OK(s.setValue("a", 0));
    HCC_TEST(!s.canUndo());
    HCC_OK(s.setValue("a", -.5f));
    HCC_BAD(s.setValue("a", -2));
    HCC_BAD(s.setValue("d", .5f));
    HCC_BAD(s.setLocked("d", true));
    HCC_OK(s.setLocked("a", true));
    HCC_OK(s.equip("head", "cap"));
    HCC_BAD(s.equip("torso", "hood"));
    HCC_TEST(s.current().equipment.size() == 1);
    HCC_OK(s.randomize(1234));
    const auto rolled = s.current();
    HCC_TEST(rolled.morphs.find("a")->second == -.5f && rolled.seed == 1234);
    HCC_TEST(s.undo() && !s.current().seed && s.redo() && rolled == s.current());
    HCC_TEST(s.undo());
    HCC_OK(s.setLocked("a", false));
    HCC_OK(s.randomize(1234));
    HCC_TEST(rolled.materials == s.current().materials);
    HCC_TEST(rolled.morphs.find("b")->second == s.current().morphs.find("b")->second);
    HCC_TEST(!s.canRedo() && !s.locked("a"));
    HCC_OK(s.resetValue("b"));
    HCC_TEST(s.current().morphs.find("b")->second == .5f);
    HCC_OK(s.resetGroup("body"));
    HCC_BAD(s.resetGroup("missing"));
    HCC_TEST(s.current().morphs == original.morphs && s.current().materials == rolled.materials);
    HCC_OK(s.equip("head", ""));
    HCC_TEST(s.current().equipment.empty());
    HCC_OK(s.resetAll());
    HCC_TEST(s.current() == original);
    HCC_BAD(s.begin(c, Appearance{}));
    HCC_TEST(s.current() == original && s.canUndo());
    HCC_OK(s.apply(base(c, "beta")));
    HCC_TEST(s.current().profile == "beta");
    HCC_TEST(s.undo() && s.current() == original);
    HCC_OK(s.begin(c, original));
    for (unsigned seed = 0; seed < 1000; ++seed) {
        HCC_OK(s.randomize(seed));
        HCC_OK(validate(c, s.current()));
        std::string wire;
        HCC_OK(encode(c, s.current(), wire));
        Appearance roundtrip;
        HCC_OK(decode(c, wire, roundtrip));
        HCC_TEST(roundtrip == s.current());
    }
    unsigned steps = 0;
    while (s.undo()) ++steps;
    HCC_TEST(steps == 64);
    while (s.redo()) --steps;
    HCC_TEST(!steps && s.current().seed == 999);
    std::puts("PASS session edits, locks, undo/redo, resets and 1000 seeded round trips");
}

static void scheduling() {
    const auto c = fixture();
    auto a = base(c);
    BuildQueue q;
    HCC_TEST(!q.start() && q.finish(0, true) == Completion::Unknown);
    HCC_OK(q.submit(c, a, 0));
    auto first = q.start();
    HCC_TEST(first && first->appearance == a && q.busy() && !q.waiting());
    HCC_BAD(q.submit(c, Appearance{}, 0));
    HCC_TEST(q.finish(first->token, true) == Completion::Commit);
    HCC_TEST(q.finish(first->token, true) == Completion::Unknown);
    HCC_OK(q.submit(c, a, 1));
    first = q.start();
    HCC_TEST(first && q.finish(first->token, false) == Completion::Failed);
    std::uint64_t watermark = first->token;
    for (unsigned cycle = 0; cycle < 10; ++cycle) {
        HCC_OK(q.submit(c, a, 0));
        first = q.start();
        HCC_TEST(first && first->token > watermark);
        for (unsigned swap = 0; swap < 50; ++swap) {
            a.seed = swap;
            HCC_OK(q.submit(c, a, swap));
            HCC_TEST(q.busy() && q.waiting() && !q.start());
        }
        a.seed.reset(); // submitted snapshots must not change
        HCC_TEST(q.finish(watermark, true) == Completion::Unknown && q.busy());
        HCC_TEST(q.finish(first->token, cycle % 2 != 0) == Completion::Stale);
        auto last = q.start();
        HCC_TEST(last && last->token == first->token + 50 && last->appearance.seed == 49);
        HCC_TEST(last->quality == 49 && !q.waiting());
        std::string identity;
        HCC_OK(key(c, last->appearance, last->quality, identity));
        HCC_TEST(identity == last->key);
        HCC_TEST(q.finish(last->token, true) == Completion::Commit && !q.busy());
        HCC_OK(q.submit(c, a, 1));
        first = q.start();
        HCC_TEST(first);
        HCC_OK(q.submit(c, a, 2));
        q.cancel();
        watermark = first->token;
        HCC_TEST(!q.waiting() && !q.busy() && !q.start());
        HCC_TEST(q.finish(watermark, true) == Completion::Unknown);
    }
    std::puts("PASS queue coalescing, stale callbacks, failures and 10 cycles of 50 swaps");
}

static void caching() {
    Cache<int> c(3, 30);
    HCC_TEST(c.put("a", 1, 9) && c.put("b", 2, 9) && c.put("c", 3, 9));
    HCC_TEST(c.count() == 3 && c.bytes() == 30);
    HCC_TEST(c.get("a") && c.get("a") && *c.get("a") == 1);
    HCC_TEST(!c.put("a", 8, 1));
    HCC_TEST(c.put("d", 4, 9) && !c.get("b") && c.get("c"));
    HCC_TEST(c.pin("a", true) && c.pin("c", true));
    HCC_TEST(!c.put("x", 0, 10) && c.count() == 3 && c.get("d"));
    HCC_TEST(c.pin("c", false));
    HCC_TEST(c.put("x", 5, 19) && c.count() == 2 && !c.get("c") && !c.get("d"));
    HCC_TEST(!c.put("", 0, 1) && !c.put("y", 0, 0));
    HCC_TEST(!c.put("overflow", 0, (std::numeric_limits<std::size_t>::max)()));
    HCC_TEST(!c.pin("nonexistent", true));
    HCC_TEST(c.pin("a", false));
    Cache<std::unique_ptr<int>> owners(1, 100);
    HCC_TEST(owners.put("entry", std::make_unique<int>(42), 50));
    HCC_TEST(owners.get("entry") && **owners.get("entry") == 42);
    HCC_TEST(owners.put("new", std::make_unique<int>(24), 50) && !owners.get("entry"));
    for (int i = 0; i < 10000; ++i) {
        HCC_TEST(c.put(std::to_string(i), i, 1 + i % 24));
        HCC_TEST(c.count() <= 3 && c.bytes() <= 30);
    }
    std::puts("PASS LFU/LRU cache, pinning, eviction, overflow and 10000 bounded inserts");
}

} // namespace core_test

int main() {
    core_test::validation();
    core_test::codec();
    core_test::limits();
    core_test::migrations();
    core_test::editing();
    core_test::scheduling();
    core_test::caching();
    std::printf("PASS %lu checks (portable C++ only)\n", core_test::checks);
    return EXIT_SUCCESS;
}
