// Build with -std=c++20 and the CharacterCreatorRuntime/Public include path.
#include "HccMatrix.h"
#include <cstdio>
#include <cstdlib>
#include <set>

namespace {
using namespace hcc;
constexpr auto Chest = SizeRegion::Chest;
constexpr auto Pelvis = SizeRegion::Pelvis;
static_assert(SizeStepCount == 20 && NeutralSizeStep == 5);
#define REQUIRE(expr) do { if (!(expr)) { \
    std::fprintf(stderr,"FAIL Matrix.cpp:%d %s\n",__LINE__,#expr); std::exit(1); \
} } while (false)

void roundTrip(const Appearance& look, int upper, int lower) {
    std::string bytes, again;
    Appearance saved;
    REQUIRE(encode(starter(),look,bytes).empty());
    REQUIRE(decodeStarter(bytes,saved).empty());
    REQUIRE(saved == look && sizeStep(saved,Chest) == upper && sizeStep(saved,Pelvis) == lower);
    REQUIRE(encode(starter(),saved,again).empty() && again == bytes);
}

void wardrobe(const Appearance& initial) {
    REQUIRE(initial.equipment.at("Outfit") == "OutfitSport");
    REQUIRE(visibleParts(initial) == std::vector<std::string>({"Body","Hair","OutfitSport"}));
    Session session;
    REQUIRE(session.begin(starter(),initial).empty());
    for (const std::string outfit : {"OutfitSport","OutfitA","OutfitB",""}) {
        REQUIRE(session.equip("Outfit",outfit).empty());
        const auto layers = bodyLayers(session.current());
        REQUIRE(layers.coveredSkin == (outfit == "OutfitSport"));
        REQUIRE(layers.baseGarments == outfit.empty());
        roundTrip(session.current(),5,5);
    }
    REQUIRE(equipDawnwarden(session,true).empty());
    REQUIRE(session.current().equipment.at("Outfit") == "OutfitB");
    REQUIRE(session.apply(initial).empty() && session.current() == initial);
    REQUIRE(sizeStep(session.current(),Chest) == 5 && sizeStep(session.current(),Pelvis) == 5);
}

void checkProfile(const std::string& profile) {
    auto base = starterLook(profile,"Chart");
    wardrobe(base);
    const bool female = profile == "Female";
    REQUIRE(sizeColumns(profile,Chest).size() == (female ? 4u : 6u));
    REQUIRE(sizeColumns(profile,Pelvis).size() == (female ? 3u : 4u));
    base.seed = 1234;
    base.equipment["Finish"] = "Ember";
    base.equipment["Legs"] = "DawnLegs";
    base.materials.at("SkinTone") = .43f;
    for (auto& [id,value] : base.morphs) value = .123f;
    REQUIRE(sizeStep(base,Chest) == 0 && sizeStep(base,Pelvis) == 0);
    roundTrip(base,0,0);
    Session session;
    REQUIRE(session.begin(starter(),base).empty());
    for (int bad : {-1,0,21,999}) {
        REQUIRE(!applySizeStep(session,Chest,bad).empty() && !applySizeStep(session,Pelvis,bad).empty());
        REQUIRE(session.current() == base && !session.canUndo());
    }
    std::set<Values> pairs;
    unsigned dressed = 0;
    for (int upper=1; upper<=20; ++upper) {
        for (int lower=1; lower<=20; ++lower) {
            REQUIRE(session.begin(starter(),base).empty());
            REQUIRE(applySizeStep(session,Chest,upper).empty());
            const auto one = session.current();
            REQUIRE(sizeStep(one,Chest) == upper && sizeStep(one,Pelvis) == 0);
            REQUIRE(applySizeStep(session,Pelvis,lower).empty());
            const auto pair = session.current();
            auto expected = base;
            for (const auto region : {Chest,Pelvis}) {
                const int row = (region == Chest ? upper : lower) - 1;
                for (const auto& c : sizeColumns(profile,region)) {
                    expected.morphs.at(c.id) = static_cast<float>(c.hundredths[row] / 100.0);
                }
            }
            REQUIRE(pair == expected && pairs.insert(pair.morphs).second);
            roundTrip(pair,upper,lower);
            // A full set must leave all Matrix edits intact. Also confirm
            // that switching back to sportswear restores its skin mask.
            for (const auto& style : armorSets) {
                if (!style.profiles.contains(profile)) continue;
                Session dressedSession;
                REQUIRE(dressedSession.begin(starter(),pair).empty());
                REQUIRE(equipArmor(dressedSession,style.id).empty());
                const auto suited = dressedSession.current();
                REQUIRE(suited.morphs==pair.morphs && suited.materials==pair.materials);
                REQUIRE(suited.equipment.at("Outfit")=="OutfitB");
                REQUIRE(!bodyLayers(suited).coveredSkin && !bodyLayers(suited).baseGarments);
                roundTrip(suited,upper,lower);
                REQUIRE(dressedSession.equip("Outfit","OutfitSport").empty());
                const auto& sport = dressedSession.current();
                REQUIRE(bodyLayers(sport).coveredSkin && !bodyLayers(sport).baseGarments);
                REQUIRE(!trailTint(sport,"TrailLeather"));
                roundTrip(sport,upper,lower);
                REQUIRE(dressedSession.undo() && dressedSession.current()==suited);
                REQUIRE(dressedSession.undo() && dressedSession.current()==pair);
                ++dressed;
            }
            REQUIRE(session.undo() && session.current() == one);
            REQUIRE(session.undo() && session.current() == base && !session.canUndo());
            REQUIRE(session.redo() && session.redo() && session.current() == pair);
            REQUIRE(session.apply(base).empty());
            REQUIRE(applySizeStep(session,Pelvis,lower).empty());
            REQUIRE(sizeStep(session.current(),Chest) == 0 && sizeStep(session.current(),Pelvis) == lower);
            REQUIRE(applySizeStep(session,Chest,upper).empty() && session.current() == pair);
        }
    }
    REQUIRE(pairs.size() == 400);
    REQUIRE(dressed==(female ? 1600u : 800u));
    std::printf("PASS %s %u armor and chart combinations, layer changes and preset round trips\n",
                profile.c_str(),dressed);
    const auto extreme = session.current();
    REQUIRE(extreme.morphs.at("BreastSize") == (female ? .98f : .61f));
    REQUIRE(extreme.morphs.at("Glutes") == (female ? .97f : .82f));
    for (const auto region : {Chest,Pelvis}) {
        for (const auto& c : sizeColumns(profile,region)) {
            REQUIRE(session.setValue(c.id,.125f).empty());
            roundTrip(session.current(),region == Chest ? 0 : 20,region == Pelvis ? 0 : 20);
            REQUIRE(session.undo() && session.current() == extreme);
        }
    }
    auto switched = extreme;
    switched.profile = female ? "Male" : "Female";
    REQUIRE(session.apply(switched).empty());
    roundTrip(session.current(),0,0);
    REQUIRE(session.undo() && session.current() == extreme);
    std::printf("PASS %s 400 distinct pairs in both edit orders, exact presets, custom edits, history, profile switch and wardrobe masks\n",profile.c_str());
}
} // namespace

int main() {
    checkProfile("Female");
    checkProfile("Male");
    std::puts("PASS 800 native size combinations");
}
