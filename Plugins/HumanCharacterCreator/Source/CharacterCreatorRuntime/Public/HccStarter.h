#pragma once
#include "HccStarterCatalog.h"
#include <array>
#include <cmath>

namespace hcc {
inline Appearance starterLook(const std::string& profile, const std::string& character) {
    Appearance a;
    if (defaults(starter(),profile,character,a).empty()) {
        a.equipment = {{"Outfit","OutfitSport"},{"Hair","Hair"}};
    }
    return a;
}

// The training set exposes more of the torso than the other outfits.
// Show the underlying skin for that cut, and the base garments when bare.
struct BodyLayers {
    bool coveredSkin;
    bool baseGarments;
};

inline BodyLayers bodyLayers(const Appearance& look) {
    const auto outfit = look.equipment.find("Outfit");
    return {outfit != look.equipment.end() && outfit->second == "OutfitSport",
            (coverage(starter(),look) & 1u) == 0};
}

inline const StyleEntry* findStyle(std::string_view id) {
    for (const auto& item : styles) if (item.code==id) return &item;
    return nullptr;
}
inline std::string_view styleId(const Appearance& look,const std::string& slot) {
    const auto i=look.equipment.find(slot);
    return i==look.equipment.end() ? std::string_view{} : std::string_view(i->second);
}

// Suppress only complete named regions when an outer armor layer is present.
// DayTrim and SportBand cross regions. Retain them unless both are tucked.
inline bool underlayerVisible(const Appearance& look,std::string_view slot) {
    const auto plate=[&](const char* key) { return styleId(look,key).starts_with("ARM-"); };
    const bool top=studioValue(look.render,"TuckTop") && (look.equipment.contains("Chest") || plate("Layer3"));
    const bool legs=studioValue(look.render,"TuckLegs") &&
        (look.equipment.contains("Legs") || (plate("Layer7") && plate("Layer8")));
    const bool shoes=studioValue(look.render,"TuckShoes") && (look.equipment.contains("Feet") || plate("Layer9"));
    if (slot=="DayShirt" || slot=="SportTank" || slot=="TrailLeather" || slot=="TrailBrass") return !top;
    if (slot=="DayTrousers" || slot=="SportShorts") return !legs;
    if (slot=="DayShoes" || slot=="TrailBoots") return !shoes;
    if (slot=="DayTrim" || slot=="TrailTwill" || slot=="SportBand" || slot=="SportPiping") return !top || !legs;
    return true;
}
inline unsigned styleValue(const Appearance& look,const std::string& slot,unsigned fallback) {
    const auto id=styleId(look,slot);
    for (const auto& item : styleChoices)
        if (id==item.code && slot==item.slot) return item.value;
    return fallback;
}
inline bool hairCovered(const Appearance& look) {
    const auto* cape=findStyle(styleId(look,"Cape"));
    const auto hat=styleId(look,"Layer1");
    return look.equipment.contains("Head") || (cape && cape->hood) ||
           (hat.starts_with("ARM-") && hat<"ARM-14") ||
           (hat.starts_with("MENS-") && hat<"MENS-04");
}
inline std::string chooseStyle(Session& session,const std::string& slot,const std::string& id) {
    if (!session.ready()) return "No appearance loaded";
    auto next=session.current();
    if (id.empty()) next.equipment.erase(slot);
    else next.equipment[slot]=id;
    if (slot=="Hair" && (id.empty() || id=="Hair")) next.equipment.erase("Dye");
    if (slot=="Wings" && id.empty()) {
        next.equipment.erase("Fold"); next.equipment.erase("Span");
    }
    if (const auto* item=findStyle(id); item && item->hood) {
        next.equipment.erase("Head"); next.equipment.erase("Layer1"); next.equipment.erase("Horns");
    }
    if (slot=="Head" && !id.empty()) {
        next.equipment.erase("Layer1"); next.equipment.erase("Horns");
        const auto* cape=findStyle(styleId(next,"Cape"));
        if (cape && cape->hood) next.equipment.erase("Cape");
    }
    return session.apply(next);
}
// Style geometry has its own loader. Only legacy equipment resolves to skeletal paths.
inline bool meshSlot(std::string_view slot) {
    return !vaultSlot(slot) && slot!="Finish" && slot!="Face" && slot!="Wings" && slot!="Span" && slot!="Fold" && slot!="Dye";
}

// Keep hair selected while a helm conceals it. The body is always the pose leader.
inline std::vector<std::string> visibleParts(const Appearance& look) {
    std::vector<std::string> parts{"Body"};
    const bool helmet = hairCovered(look);
    for (const auto& [slot,item] : look.equipment) {
        if (!meshSlot(slot) || findStyle(item) || (slot=="Hair" && helmet)) continue;
        parts.push_back(item);
    }
    return parts;
}

inline const HeadPreset* findHead(std::string_view id) {
    for (const auto& head : headPresets) if (id==head.id) return &head;
    return nullptr;
}

inline std::string_view headId(const Appearance& look) {
    const auto it=look.equipment.find("Face");
    return it==look.equipment.end() ? std::string_view{} : std::string_view(it->second);
}

inline const HeadPreset* selectedHead(const Appearance& look) {
    const auto id=headId(look);
    return id.empty() ? nullptr : findHead(id);
}

inline bool isHeadControl(std::string_view id) {
    for (const char* control : headControls) if (id==control) return true;
    return false;
}

// Saved IDs and morphs are independent so later edits survive reopening.
// Picking or clearing a face preserves the edited skin tint.
inline void setHead(Appearance& look, const HeadPreset* head) {
    if (head) look.equipment["Face"]=head->id;
    else look.equipment.erase("Face");
    for (std::size_t i=0;i<std::size(headControls);++i)
        look.morphs[headControls[i]]=head ? head->values[i] : 0.f;
    look.materials.try_emplace("SkinTone",starter().controls.at("SkinTone").initial);
}

inline std::string applyHead(Session& session, std::string_view id) {
    if (!session.ready()) return "Session is not initialized";
    const auto* head=findHead(id);
    auto next=session.current();
    if (!id.empty() && (!head || next.profile!=head->profile))
        return "Unknown head or incompatible profile";
    setHead(next,head);
    return session.apply(next);
}

// Skin and covered skin use the same linear multiplier. Normalize the
// sheet sample against the source diffuse to preserve surface detail.
inline std::array<float,3> skinTint(const Appearance& look) {
    const float t=look.materials.at("SkinTone");
    const auto* head=selectedHead(look);
    if (!head) return {1.f-.78f*t,1.f-.86f*t,1.f-.89f*t};
    constexpr std::array<float,3> diffuse{.64f,.40f,.30f};
    const float tone=(std::max)(.2f,1.f-.8f*t);
    auto tint=head->rgb;
    for (std::size_t i=0;i<tint.size();++i) {
        const float channel=tint[i];
        const float linear=channel<=.04045f ? channel/12.92f :
            std::pow((channel+.055f)/1.055f,2.4f);
        tint[i]=tone*linear/diffuse[i];
    }
    return tint;
}

inline std::string_view armorFinish(const Appearance& look) {
    const auto it = look.equipment.find("Finish");
    return it==look.equipment.end() ? std::string_view{} : std::string_view(it->second);
}

// Dawnwarden uses all nine slots. Clearing those slots also removes pieces
// from another style without losing the user's hair or underlying outfit.
inline void clearArmor(Choices& equipment) {
    for (const auto& part : dawnwarden) {
        auto active=equipment.find(part.slot);
        if (active!=equipment.end() && !findStyle(active->second)) equipment.erase(active);
    }
}

inline std::string chooseVault(Session& session,const std::string& slot,const std::string& id) {
    if (!session.ready()) return "No appearance loaded";
    auto next=session.current();
    auto& eq=next.equipment;
    const bool all=slot=="Suit";
    if (all) {
        if (!id.empty() && !findVaultSuit(id)) return "Unknown suit";
        if (!id.empty()) {
            clearArmor(eq); eq.erase("Finish"); eq["Outfit"]="OutfitSport";
        }
        for (int i=1;i<=9;i++) {
            const auto number=std::to_string(i);
            if (id.empty()) eq.erase("Layer"+number);
            else eq["Layer"+number]=id+"."+number;
        }
    } else {
        if (!vaultSlot(slot)) return "Unknown vault slot";
        if (id.empty()) eq.erase(slot);
        else {
            if (slot=="Horns" && hairCovered(next)) {
                eq.erase("Head"); eq.erase("Layer1");
                if (const auto* cape=findStyle(styleId(next,"Cape")); cape && cape->hood) eq.erase("Cape");
            }
            if (slot.starts_with("Layer")) {
                static constexpr const char* regions[]={"Head","Shoulders","Chest","Hands","Hands","Belt","Legs","Legs","Feet"};
                eq.erase(regions[slot[5]-'1']);
            }
            eq[slot]=id;
        }
    }
    if (!id.empty() && (all || slot=="Layer1")) {
        if (const auto* cape=findStyle(styleId(next,"Cape")); cape && cape->hood) eq.erase("Cape");
        if (hairCovered(next)) eq.erase("Horns");
    }
    return session.apply(next);
}

inline bool setArmor(Choices& equipment, std::string_view styleId) {
    const ArmorSet* selected=nullptr;
    for (const auto& style : armorSets)
        if (styleId==style.id) selected=&style;
    if (!selected) return false;
    for (int i=1;i<=9;i++) equipment.erase("Layer"+std::to_string(i));
    equipment.erase("Horns");
    clearArmor(equipment);
    equipment["Outfit"]="OutfitB";
    if (styleId!="Dawn") equipment.erase("Finish");
    for (const auto& part : selected->parts) equipment[part.slot]=part.item;
    if (equipment.contains("Head") && equipment.contains("Cape")) {
        const auto* cape=findStyle(equipment.at("Cape"));
        if (cape && cape->hood) equipment.erase("Cape");
    }
    return true;
}

// Validate the complete replacement before recording one undo step. An
// empty style removes armor, leaving the prior Dawnwarden finish available.
inline std::string equipArmor(Session& session, std::string_view styleId) {
    auto next=session.current();
    if (styleId.empty()) clearArmor(next.equipment);
    else if (!setArmor(next.equipment,styleId)) return "Unknown armor set";
    return session.apply(next);
}

// Keep the original Dawnwarden API and finish behavior for existing hosts.
inline void setDawnwarden(Choices& equipment, bool equip) {
    if (equip) setArmor(equipment,"Dawn");
    else clearArmor(equipment);
}

inline std::string equipDawnwarden(Session& session, bool equip) {
    return equipArmor(session,equip ? "Dawn" : "");
}

// Profile edits retain compatible pieces. Loading a file still uses strict
// catalog validation and never silently drops incompatible equipment.
inline std::string switchStarterProfile(Session& session, const std::string& profile) {
    auto next=session.current();
    next.profile=profile;
    const auto& items=starter().items;
    std::erase_if(next.equipment,[&](const auto& choice) {
        const auto it=items.find(choice.second);
        return it!=items.end() && !it->second.profiles.contains(profile);
    });
    return session.apply(next);
}

// Derive the underlayer tint from the equipped chest piece, including in a
// mixed look. No override leaves the original trail material intact.
inline std::optional<std::array<float,3>> trailTint(const Appearance& look, std::string_view slot) {
    const auto layer=look.equipment.find("Outfit");
    const auto chest=look.equipment.find("Chest");
    if (layer==look.equipment.end() || layer->second!="OutfitB" || chest==look.equipment.end()) return {};
    using RGB = std::array<float,3>;
    const auto& id=chest->second;
    if (id=="SamuraiChest") {
        if (slot=="TrailLeather") return RGB{.015f,.022f,.05f};
        if (slot=="TrailTwill") return RGB{.016f,.023f,.035f};
        if (slot=="TrailBoots") return RGB{.023f,.015f,.011f};
    } else if (id=="ObsidianChest" || id=="MirrorChest") {
        if (slot=="TrailLeather") return RGB{.315f,.006f,.024f};
        if (slot=="TrailTwill") return RGB{.144f,.006f,.018f};
        if (slot=="TrailBoots") return RGB{.17f,.016f,.04f};
    }
    return {};
}

// Preserve the full manual range. Unlocked random body draws stay in the
// center half of the slider, while face and material draws stay unchanged.
inline std::string randomizeStarter(Session& session, std::uint32_t seed) {
    return session.randomize(seed, [](const Control& control,float value) {
        return control.group=="Body" && control.low<0.f ? value*.5f : value;
    });
}

inline float bodyStrength(float value) {
    const float magnitude = value < 0.f ? -value : value;
    return (magnitude + 3.f*magnitude*magnitude*magnitude)*.25f;
}

inline float statureScale(float value) {
    return 1.f + (value < 0.f ? -.65f : 1.f)*bodyStrength(value);
}

// Rest-pose camera landmarks in cm, derived from the same length fields
// as Tools/Art/sizing.py. They are estimates, independent of live animation.
struct StarterFrame {
    float crown = 170.f;
    float faceCenter = 159.f;
    float headScale = 1.f;
    float chestCenter = 125.f;
    float rearCenter = 84.f;
    float bodyScale = 1.f;
};

struct StarterPose {
    Values weights;
    float scale = 1.f;
    float expressionScale = 1.f;
    StarterFrame frame;
};

// Project a validated starter look onto nonnegative shape keys. Both sides
// are always written so crossing neutral clears the previously active target.
inline StarterPose starterPose(const Appearance& look) {
    StarterPose pose;
    pose.weights = look.morphs;
    for (const auto& binding : bodyControls) {
        const auto input = look.morphs.find(binding.id);
        if (input == look.morphs.end()) return {};
        const float value = input->second;
        pose.weights.erase(binding.id);
        if (!*binding.negative) {
            pose.scale = statureScale(value);
        } else {
            const float amount = bodyStrength(value);
            pose.weights.emplace(binding.negative, value < 0 ? amount : 0.f);
            pose.weights.emplace(binding.positive, value > 0 ? amount : 0.f);
        }
    }

    auto& w = pose.weights;
    // Keep local edits proportional to their parent when it shrinks. Only
    // the rendered weights change, leaving saved inputs fully reversible.
    pose.expressionScale = 1.f - .70f*w.at("HeadSizeSmall");
    for (const auto& [id,spec] : starter().controls)
        if (!spec.material && spec.group!="Body" && w.contains(id)) w.at(id) *= pose.expressionScale;
    for (const char* id : {"EyeScale","NoseScale","MouthScale","EarScale"}) {
        w.at(id) *= pose.expressionScale;
        w.at(std::string(id)+"Small") *= pose.expressionScale;
    }
    for (const char* id : {"FingerLength","FingerLengthSmall"})
        w.at(id) *= 1.f - .72f*w.at("HandSizeSmall");
    for (const char* id : {"ToeLength","ToeLengthSmall"})
        w.at(id) *= 1.f - .72f*w.at("FootSizeSmall");

    // Read every driver before applying adjustments, keeping order independent.
    const auto original = w;
    for (const auto& link : sizeInteractions)
        w.at(link.target) *= 1.f - link.strength * original.at(link.source);

    const float unit = (look.profile=="Female" ? 158.97865f : 173.04001f)*pose.scale/100.f;
    const float shin = 32.f*w.at("ShinLength") - 15.f*w.at("ShinLengthSmall");
    const float thigh = 32.f*w.at("ThighLength") - 14.f*w.at("ThighLengthSmall");
    const float torso = 32.f*w.at("TorsoLength") - 15.f*w.at("TorsoLengthSmall");
    const float lift = 10.f*w.at("NeckLength") - 3.f*w.at("NeckLengthSmall") + torso + thigh + shin;
    const float head = 1.f + 2.3f*w.at("HeadSize") - .70f*w.at("HeadSizeSmall");
    pose.frame.crown = unit*(100.f + lift + 30.705f*w.at("HeadSize") - 9.345f*w.at("HeadSizeSmall"));
    pose.frame.faceCenter = unit*(87.f + lift + 6.5f*head);
    pose.frame.headScale = head*pose.scale;
    // The thigh extends from 29 to 51 and the torso from 53 to 81 in
    // hundredths of neutral height. Interior landmarks travel proportionally.
    pose.frame.rearCenter = unit*(49.5f + shin + thigh*((49.5f-29.f)/(51.f-29.f)));
    pose.frame.chestCenter = unit*(73.5f + shin + thigh + torso*((73.5f-53.f)/(81.f-53.f)));
    pose.frame.bodyScale = pose.scale;
    return pose;
}

// Catalog 2 already had BreastSize and Glutes. These lists define the
// twelve additional controls per region in their native panel order.
inline constexpr const char* chestDetails[] = {
    "BreastCleavage", "BreastSpacing", "BreastWidth", "BreastHeight",
    "BreastProjection", "BreastLift", "BreastUpper", "BreastLower",
    "BreastRoundness", "BreastAngle", "BreastBalance", "BreastLevel"
};
inline constexpr const char* rearDetails[] = {
    "GluteCrease", "GluteSpacing", "GluteWidth", "GluteHeight",
    "GluteProjection", "GluteLift", "GluteUpper", "GluteLower",
    "GluteRoundness", "GluteAngle", "GluteBalance", "GluteLevel"
};

// Keep the full legacy contract only for strict validation on load.
inline const Catalog& starterV4() {
    static const Catalog data = [] {
        Catalog old = starter();
        old.version = 4;
        old.schema = 1;
        return old;
    }();
    return data;
}
inline const Catalog& starterV3() {
    static const Catalog data = [] {
        Catalog old = starterV4();
        old.version = 3;
        std::erase_if(old.items,[](const auto& entry){return vaultSlot(entry.second.slot);});
        for (const auto& head : headPresets) old.items.erase(head.id);
        for (const auto& s : styles) old.items.erase(s.code);
        for (const auto& option : styleChoices) old.items.erase(option.code);
        old.controls.emplace("Beauty", Control{"Body",-1,1,0,false,old.profiles});
        return old;
    }();
    return data;
}

inline const Catalog& starterV2() {
    static const Catalog data = [] {
        Catalog old = starterV3();
        old.version = 2;
        old.items.erase("OutfitSport");
        for (const auto& style : armorSets)
            for (const auto& part : style.parts) old.items.erase(part.item);
        for (const char* finish : armorFinishes) old.items.erase(finish);
        for (const char* id : chestDetails) old.controls.erase(id);
        for (const char* id : rearDetails) old.controls.erase(id);
        old.controls.erase("Beauty");
        return old;
    }();
    return data;
}

// Version 1 shared the face, skin and equipment definitions with version 2.
// Its ten original body controls were independent and unsigned.
inline const Catalog& starterV1() {
    static const Catalog data = [] {
        Catalog old = starterV2();
        old.version = 1;
        for (const auto& binding : bodyControls) old.controls.erase(binding.id);
        for (const char* id : {"BuildLean", "BuildHeavy", "Muscle", "NeckSize", "UpperArmSize",
                               "ChestSize", "WaistSize", "HipSize", "ThighSize", "CalfSize"})
            old.controls.emplace(id, Control{"Body",0,1,0,false,old.profiles});
        return old;
    }();
    return data;
}

// Only the application knows how to combine the two old mass controls.
// Validate against the complete old catalog before migrating anything.
inline std::string decodeStarter(std::string_view wire, Appearance& out) {
    // The generic migrator validates every old input, then initializes all
    // added controls from the current catalog without changing existing values.
    if (wire.starts_with("HCC 1\ncatalog 4\n"))
        return decode(starter(),wire,out,starterV4(),Migration{});
    if (wire.starts_with("HCC 1\ncatalog 3\n")) {
        Migration changes;
        changes.controls.emplace("Beauty","");
        return decode(starter(),wire,out,starterV3(),changes);
    }
    if (wire.starts_with("HCC 1\ncatalog 2\n"))
        return decode(starter(),wire,out,starterV2(),Migration{});
    if (!wire.starts_with("HCC 1\ncatalog 1\n")) return decode(starter(), wire, out);
    Appearance old;
    auto error = decode(starterV1(), wire, old);
    if (!error.empty()) return error;
    Appearance next;
    error = defaults(starter(), old.profile, old.character, next);
    if (!error.empty()) return error;
    next.seed = old.seed;
    next.materials = std::move(old.materials);
    next.equipment = std::move(old.equipment);
    const float mass = old.morphs.at("BuildHeavy") - old.morphs.at("BuildLean");
    // Subtracting two adjacent normal floats can produce a subnormal.
    next.morphs["BodyMass"] = detail::validFloat(mass) ? mass : 0.f;
    for (const auto& [id, value] : old.morphs)
        if (id != "BuildLean" && id != "BuildHeavy") next.morphs[id] = value;
    error = validate(starter(), next);
    if (error.empty()) out = std::move(next);
    return error;
}
} // namespace hcc
