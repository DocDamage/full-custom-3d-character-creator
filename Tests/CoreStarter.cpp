// Portable smoke test and file tool using the project's generated catalog.
#include "HccFits.h"
#include <cstdio>
#include <fstream>
#include <filesystem>
#include <iterator>
#include <cmath>
#include <tuple>

namespace {
namespace fs = std::filesystem;
using namespace hcc;

bool fail(const std::string& why) {
    std::fprintf(stderr, "FAIL %s\n", why.c_str());
    return false;
}

bool checkFile(const fs::path& path) {
    std::ifstream input(path, std::ios::binary);
    if (!input) return fail("Cannot read " + path.string());
    std::string bytes(MaxPresetBytes + 1, '\0');
    input.read(bytes.data(), static_cast<std::streamsize>(bytes.size()));
    if (input.bad() || !input.eof()) return fail("Read error or file too large " + path.string());
    bytes.resize(static_cast<std::size_t>(input.gcount()));
    Appearance a;
    const auto error = decodeStarter(bytes, a);
    if (!error.empty()) return fail(path.string() + " " + error);
    std::string canonical;
    const bool legacy = bytes.starts_with("HCC 1\ncatalog 1\n") ||
                        bytes.starts_with("HCC 1\ncatalog 2\n") ||
                        bytes.starts_with("HCC 1\ncatalog 3\n") ||
                        bytes.starts_with("HCC 1\ncatalog 4\n");
    Appearance reread;
    if (!encode(starter(), a, canonical).empty() || (!legacy && canonical != bytes) ||
        !decodeStarter(canonical, reread).empty() || reread != a)
        return fail("Noncanonical preset " + path.string());
    std::printf("PASS %s (%s%s)\n", path.string().c_str(), a.profile.c_str(), legacy ? ", migrated" : "");
    return true;
}

bool migration(const std::string& profile) {
    Appearance source, migrated;
    if (!defaults(starterV1(),profile,"Legacy",source).empty() ||
        source.morphs.size()!=30 || source.version!=1) return fail("Legacy catalog");
    source.seed = 4294967295u;
    source.equipment = {{"Outfit","OutfitB"}};
    source.materials["SkinTone"] = .72f;
    source.morphs["NoseWidth"] = .4f;
    source.morphs["WaistSize"] = .65f;
    source.morphs["BuildLean"] = .75f;
    std::string bytes;
    for (const float heavy : {0.f,.25f,.75f,1.f}) {
        source.morphs["BuildHeavy"] = heavy;
        if (!encode(starterV1(),source,bytes).empty() || !decodeStarter(bytes,migrated).empty())
            return fail("Legacy decode");
        auto expected = starterLook(profile,"Legacy");
        expected.seed = source.seed;
        expected.equipment = source.equipment;
        expected.materials = source.materials;
        expected.morphs["NoseWidth"] = .4f;
        expected.morphs["WaistSize"] = .65f;
        expected.morphs["BodyMass"] = heavy - .75f;
        if (migrated != expected) return fail("Legacy migration");
    }
    const Appearance saved = migrated;
    auto corrupt = bytes;
    corrupt.replace(corrupt.find("WaistSize ")+10,8,"bf800000"); // invalid under catalog 1
    if (decodeStarter(corrupt,migrated).empty() || migrated!=saved ||
        decodeStarter(bytes+"!",migrated).empty() || migrated!=saved)
        return fail("Invalid legacy input accepted or original changed");
    return true;
}

bool migrationV2(const std::string& profile) {
    Appearance source, migrated;
    if (!defaults(starterV2(),profile,"Prior52",source).empty() ||
        source.morphs.size()!=52 || source.version!=2 || std::size(chestDetails)!=12 || std::size(rearDetails)!=12)
        return fail("Catalog 2 definition");
    source.seed=42u;
    source.equipment={{"Hair","Hair"},{"Outfit","OutfitB"}};
    source.materials["SkinTone"]=.72f;
    source.morphs["BreastSize"]=-.625f;
    source.morphs["Glutes"]=.385f;
    source.morphs["ChestSize"]=.75f;
    source.morphs["BodyMass"]=-.25f;
    source.morphs["Stature"]=1.f;
    source.morphs["NoseWidth"]=.125f;
    std::string bytes;
    if (!encode(starterV2(),source,bytes).empty() || !decodeStarter(bytes,migrated).empty())
        return fail("Catalog 2 decode");
    auto expected=source;
    expected.version=5;
    expected.schema=2;
    for (const char* id : chestDetails) {
        if (!expected.morphs.emplace(id,0.f).second) return fail("New control in prior catalog");
    }
    for (const char* id : rearDetails) {
        if (!expected.morphs.emplace(id,0.f).second) return fail("New rear control in prior catalog");
    }
    if (migrated!=expected || migrated.morphs.size()!=76)
        return fail("Catalog 2 lost values or initialized new details incorrectly");
    std::string current;
    Appearance restored;
    if (!encode(starter(),migrated,current).empty() || !decodeStarter(current,restored).empty() ||
        restored!=expected || !current.starts_with("HCC 2\ncatalog 5\n"))
        return fail("Catalog 2 to 5 round trip");
    // A valid catalog 3 ID cannot be smuggled into a catalog 2 record.
    auto unknown=bytes;
    unknown.replace(unknown.find("BreastSize "),10,"BreastLift");
    auto wrongRange=bytes;
    wrongRange.replace(wrongRange.find("BreastSize ")+11,8,"bf800001");
    auto missing=current;
    missing.replace(missing.find("catalog 5"),9,"catalog 2");
    auto future=current;
    future.replace(future.find("catalog 5"),9,"catalog 6");
    for (const auto& bad : {unknown,wrongRange,missing,future,bytes+"!"})
        if (decodeStarter(bad,migrated).empty() || migrated!=expected)
            return fail("Accepted invalid catalog record or changed destination");
    return true;
}

bool migrationV3(const std::string& profile) {
    Appearance old, migrated;
    if (!defaults(starterV3(),profile,"Prior77",old).empty() || old.morphs.size()!=77 ||
        old.version!=3 || starterV3().items.size()!=36) return fail("Catalog 3 definition");
    old.seed=4294967295u;
    old.materials["SkinTone"]=.32f;
    old.morphs["EarScale"]=-.5f;
    old.morphs["GluteProjection"]=.75f;
    old.morphs["ChinWidth"]=.125f;
    old.equipment={{"Hair","Hair"},{"Finish","Ember"}};
    setDawnwarden(old.equipment,true);
    auto expected=old;
    expected.version=5;
    expected.schema=2;
    expected.morphs.erase("Beauty");
    for (float value : {-1.f,-.001f,0.f,.999f,1.f}) {
        old.morphs.at("Beauty")=value;
        std::string bytes, current;
        if (!encode(starterV3(),old,bytes).empty() || !decodeStarter(bytes,migrated).empty() ||
            migrated!=expected || !encode(starter(),migrated,current).empty() ||
            current.find("Beauty")!=std::string::npos || !current.starts_with("HCC 2\ncatalog 5\n"))
            return fail("Catalog 3 changed other controls, equipment, materials or identity");
        auto invalid=bytes, missing=current, wrongVersion=bytes, unknown=bytes;
        const std::string withHead=bytes.substr(0,bytes.find("equipment "))+"equipment 1\nFace "+
            (profile=="Female" ? "FW01" : "MW01")+"\nend\n";
        invalid.replace(invalid.find("Beauty ")+7,8,"bf800001");
        missing.replace(missing.find("catalog 5"),9,"catalog 3");
        wrongVersion.replace(wrongVersion.find("catalog 3"),9,"catalog 4");
        unknown.replace(unknown.find("Beauty "),6,"Beaute");
        for (const auto& bad : {invalid,missing,wrongVersion,unknown,withHead,bytes+"!"})
            if (decodeStarter(bad,migrated).empty() || migrated!=expected)
                return fail("Permissive migration or non-atomic rejection of catalog 3");
    }
    return true;
}

bool heads(const std::string& profile) {
    static_assert(std::size(headPresets)==280 && std::size(headControls)==24);
    auto base=starterLook(profile,"HeadTest");
    base.seed=123u;
    for (auto& [id,value] : base.morphs) value=.125f;
    base.materials.at("SkinTone")=.67f;
    base.equipment["Finish"]="Ember";
    setDawnwarden(base.equipment,true);
    Session session;
    if (selectedHead(base) || !session.begin(starter(),base).empty() ||
        applyHead(session,"Unknown").empty() || session.canUndo() ||
        session.setValue("Beauty",0.f).empty() || session.setLocked("Beauty",true).empty())
        return fail("Default, retired or missing head");
    auto cleared=base;
    for (auto& [id,value] : cleared.morphs) {
        const auto& group=starter().controls.at(id).group;
        if (group=="Head" || group=="Nose" || group=="Mouth" || group=="Ears" ||
            id=="EyeScale" || id=="NoseScale" || id=="MouthScale" || id=="EarScale")
            value=0.f;
    }
    // Clearing or changing heads must preserve the custom tint in base.
    IdSet checked;
    std::set<int> sheets;
    std::set<Values> distinct;
    for (const auto& head : headPresets) {
        const std::string id=head.id;
        if (profile!=head.profile) {
            if (applyHead(session,id).empty() || session.current()!=base || session.canUndo())
                return fail("Unsupported head " + id);
            continue;
        }
        if (!checked.insert(id).second || findHead(id)!=&head ||
            !applyHead(session,id).empty() || selectedHead(session.current())!=&head)
            return fail("Duplicate or inaccessible head " + id);
        sheets.insert(head.sheet);
        auto expected=cleared;
        expected.equipment["Face"]=id;
        for (std::size_t i=0;i<head.values.size();++i)
            expected.morphs.at(headControls[i])=head.values[i];
        const auto selected=session.current();
        if (selected!=expected || visibleParts(selected)!=visibleParts(base) ||
            !distinct.insert(selected.morphs).second)
            return fail("Duplicate face or unrelated changes for " + id);
        auto fitted=selected;
        if (!fitReference("Athletic",fitted).empty() || fitted.equipment!=selected.equipment ||
            fitted.materials!=selected.materials) return fail("Body fit changed identity " + id);
        for (const char* key : headControls)
            if (fitted.morphs.at(key)!=selected.morphs.at(key))
                return fail("Body fit changed face control " + std::string(key));
        const auto pose=starterPose(selected);
        if (pose.weights.contains("Beauty") || pose.weights.contains("BeautySmall") ||
            pose.weights.size()!=130 || pose.weights==starterPose(cleared).weights)
            return fail("Incorrect face projection " + id);
        const auto color=skinTint(selected);
        auto darker=selected;
        darker.materials.at("SkinTone")=1.f;
        const auto dark=skinTint(darker);
        for (std::size_t i=0;i<color.size();++i)
            if (!std::isfinite(color[i]) || color[i]<0.f || dark[i]>color[i] ||
                std::abs(dark[i]-.2f*color[i]/(1.f-.8f*base.materials.at("SkinTone")))>.00001f)
                return fail("Invalid head tint " + id);
        std::string wire, canonical;
        Appearance decoded;
        if (!encode(starter(),selected,wire).empty() || !decodeStarter(wire,decoded).empty() ||
            decoded!=selected || !encode(starter(),decoded,canonical).empty() || canonical!=wire ||
            wire.find("\nFace "+id+"\n")==std::string::npos)
            return fail("Head round trip " + id);
        auto corrupt=wire;
        corrupt.replace(corrupt.find("\nFace ")+6,id.size(),"Unknown");
        auto wrongProfile=wire;
        wrongProfile.replace(wrongProfile.find("profile ")+8,profile.size(),profile=="Female"?"Male":"Female");
        for (const auto& bad : {corrupt,wrongProfile})
            if (decodeStarter(bad,decoded).empty() || decoded!=selected)
                return fail("Accepted invalid head " + id);
        auto switched=selected;
        switched.equipment.erase("Face");
        switched.profile=profile=="Female"?"Male":"Female";
        if (!switchStarterProfile(session,profile).empty() || session.current()!=selected ||
            !session.setValue("NoseScale",-.753f).empty() ||
            !encode(starter(),session.current(),wire).empty() || !decodeStarter(wire,decoded).empty() ||
            decoded!=session.current() || selectedHead(decoded)!=&head || !session.undo() ||
            !applyHead(session,"").empty() || session.current()!=cleared || !session.undo() ||
            session.current()!=selected || !switchStarterProfile(session,switched.profile).empty() ||
            session.current()!=switched || !session.undo() || session.current()!=selected ||
            !session.undo() || session.current()!=base || session.canUndo() ||
            !session.redo() || session.current()!=selected || !session.undo())
            return fail("Head reset, manual adjustment, history or profile change " + id);
    }
    if (checked.size()!=140 || sheets.size()!=5) return fail("Missing head inventory for "+profile);
    std::printf("PASS %s %zu distinct heads from %zu sheets, tint, history, manual edits, gear and saves\n",
                profile.c_str(),checked.size(),sheets.size());
    return true;
}

bool combined(const Appearance& base) {
    const auto near=[](float a,float b) { return std::abs(a-b)<.00001f; };
    for (const float direction : {-1.f,1.f}) {
        auto a=base;
        for (auto& [id,v] : a.morphs) v=starter().controls.at(id).group=="Body" ? direction : .65f;
        a.morphs["HeadSize"]=a.morphs["HandSize"]=a.morphs["FootSize"]=-1.f;
        const auto projected=starterPose(a);
        const std::string suffix = direction<0.f ? "Small" : "";
        if (!near(projected.weights.at("EyeScale"+suffix),.30f*(1.f-.2f*.30f)) ||
            !near(projected.weights.at("MouthScale"+suffix),.30f*(1.f-.2f*.30f)) ||
            !near(projected.weights.at("NoseScale"+suffix),.30f*(1.f-.23f*.30f)*(1.f-.23f*.30f)) ||
            !near(projected.weights.at("EarScale"+suffix),.30f))
            return fail("Head-relative and adjacent facial shapes");
        for (const auto& [id,spec] : starter().controls)
            if (!spec.material && spec.group!="Body" && !near(projected.weights.at(id),.195f))
                return fail("Head-relative face " + id);
        if (!near(projected.expressionScale,.30f) || !near(projected.weights.at("FingerLength"+suffix),.28f) ||
            !near(projected.weights.at("ToeLength"+suffix),.28f) ||
            !near(projected.weights.at("ThighLength"+suffix),1.f))
            return fail("Small-parent attenuation");
        for (const auto& [id,value] : projected.weights)
            if (!(value>=0.f && value<=1.f)) return fail("Out of bounds weight " + id);
        if (!(projected.frame.faceCenter>0.f && projected.frame.faceCenter<projected.frame.crown))
            return fail("Camera landmarks");
        a.morphs["HeadSize"]=a.morphs["HandSize"]=a.morphs["FootSize"]=1.f;
        const auto expanded=starterPose(a);
        if (!near(expanded.expressionScale,1.f) || !near(expanded.weights.at("EyeScale"+suffix),.8f) ||
            !near(expanded.weights.at("ToeLength"+suffix),1.f) || !near(expanded.weights.at("FingerLength"+suffix),1.f))
            return fail("Large parent wrongly attenuated");
    }
    auto lean=base;
    lean.morphs["BodyMass"]=-1.f;
    lean.morphs["WaistSize"]=-1.f;
    const auto fitted=starterPose(lean);
    if (!near(fitted.weights.at("WaistSizeSmall"),.42f) ||
        !near(fitted.weights.at("BuildLean"),1.f) || lean.morphs.at("WaistSize")!=-1.f)
        return fail("Compound torso shrink");
    Session full,editor;
    if (!full.begin(starter(),base).empty() || !editor.begin(starter(),base).empty() ||
        !editor.setValue("HandSize",1.f).empty() || !editor.setLocked("HandSize",true).empty())
        return fail("Starter randomization setup");
    for (unsigned seed=0;seed<100;++seed) {
        if (!full.randomize(seed).empty() || !randomizeStarter(editor,seed).empty() ||
            full.current().materials!=editor.current().materials || full.current().seed!=editor.current().seed)
            return fail("Randomized material or seed");
        for (const auto& [id,value] : full.current().morphs) {
            const bool body=starter().controls.at(id).group=="Body";
            const float expected=id=="HandSize" ? 1.f : body ? value*.5f : value;
            if (editor.current().morphs.at(id)!=expected) return fail("Randomized range " + id);
        }
    }
    return true;
}

bool regional(const Appearance& base) {
    auto a=base;
    a.morphs["BreastSpacing"]=-1.f;
    a.morphs["BreastCleavage"]=1.f;
    a.morphs["GluteSpacing"]=-1.f;
    a.morphs["GluteCrease"]=1.f;
    const auto adjusted=starterPose(a);
    for (const char* id : {"BreastCleavage","GluteCrease"}) {
        const float weight=adjusted.weights.at(id);
        if (!(weight>0.f && weight<1.f) || a.morphs.at(id)!=1.f)
            return fail("Expected reversible spacing adjustment for " + std::string(id));
    }
    a=base;
    for (const auto& [id, sign, target, expected] : {
             std::tuple{"BellySize",1.f,"BellySize",.82f},
             std::tuple{"ThighSize",-1.f,"ThighSizeSmall",.88f},
             std::tuple{"HipSize",-1.f,"HipSizeSmall",.94f},
             std::tuple{"ThighLength",-1.f,"ThighLengthSmall",.94f}}) {
        auto wide=base;
        wide.morphs["Glutes"]=1.f;
        wide.morphs[id]=sign;
        const auto fit=starterPose(wide);
        if (fit.weights.at("Glutes")!=1.f || std::abs(fit.weights.at(target)-expected)>.00001f ||
            wide.morphs.at(id)!=sign) return fail("Rear size fit " + std::string(id));
        wide.morphs["Glutes"]=0.f;
        if (starterPose(wide).weights.at(target)!=1.f) return fail("Rear size reset " + std::string(id));
    }
    const auto neutral=starterPose(a).frame;
    a.morphs["TorsoLength"]=1.f;
    const auto torso=starterPose(a).frame;
    if (!(torso.chestCenter>neutral.chestCenter && torso.rearCenter==neutral.rearCenter &&
          torso.rearCenter<torso.chestCenter && torso.chestCenter<torso.faceCenter))
        return fail("Torso camera landmarks");
    a.morphs["ThighLength"]=1.f;
    const auto thigh=starterPose(a).frame;
    if (!(thigh.chestCenter>torso.chestCenter && thigh.rearCenter>torso.rearCenter))
        return fail("Thigh camera landmarks");
    a.morphs["Stature"]=1.f;
    const auto doubled=starterPose(a).frame;
    if (doubled.bodyScale!=2.f || doubled.rearCenter!=2.f*thigh.rearCenter ||
        doubled.chestCenter!=2.f*thigh.chestCenter) return fail("Stature camera scaling");
    std::printf("PASS %s Regional controls and camera landmarks\n",base.profile.c_str());
    return true;
}

bool sizing(const std::string& profile) {
    const auto neutral = starterLook(profile,"BodyTest");
    if (neutral.morphs.size()!=76 || neutral.version!=5 || neutral.schema!=2 ||
        expressions().size()!=5 || std::size(bodyControls)!=56)
        return fail("Starter definition counts");
    if (!combined(neutral) || !regional(neutral)) return false;
    for (const auto& [id,value] : neutral.morphs) {
        const auto& spec=starter().controls.at(id);
        const bool body=spec.group=="Body";
        if (value!=0.f || spec.low!=(body ? -1.f : 0.f) || spec.high!=1.f)
            return fail("Invalid control range " + id);
        for (const float direction : {-1.f,-.25f,0.f,.5f,1.f}) {
            if (!body && direction<0.f) continue;
            auto edited=neutral;
            edited.morphs[id]=direction;
            const auto pose=starterPose(edited);
            const float magnitude=std::abs(direction);
            const float strength=body ? magnitude*(.25f+.75f*magnitude*magnitude) : magnitude;
            const float scale=id=="Stature" ? 1.f+strength*(direction<0.f ? -.65f : 1.f) : 1.f;
            if (pose.weights.size()!=130 || std::abs(pose.scale-scale)>.00001f ||
                pose.weights.contains("Stature") || pose.weights.contains("BodyMass"))
                return fail("Physical shape or stature count " + id);
            const std::string target=id=="BodyMass" ? (direction<0.f ? "BuildLean" : "BuildHeavy") :
                direction<0.f ? id+"Small" : id;
            if (id!="Stature" && !pose.weights.contains(target)) return fail("Missing key " + target);
            for (const auto& [key,weight] : pose.weights) {
                const float expected=key==target ? strength : 0.f;
                if (weight!=expected) return fail("Incorrect physical weight " + key);
            }
            std::string wire;
            Appearance restored;
            if (!encode(starter(),edited,wire).empty() || !decodeStarter(wire,restored).empty() ||
                restored!=edited) return fail("Signed round trip " + id);
        }
    }
    Session session;
    if (!session.begin(starter(),neutral).empty() ||
        !session.setValue("BellySize",-.5f).empty() || !session.setLocked("BellySize",true).empty() ||
        !randomizeStarter(session,42).empty() || session.current().morphs.at("BellySize")!=-.5f ||
        !session.resetGroup("Body").empty() || session.current().morphs.at("BellySize")!=0.f ||
        !session.undo() || session.current().morphs.at("BellySize")!=-.5f || !session.redo() ||
        session.setValue("BodyMass",-1.01f).empty() || session.setValue("NoseWidth",-.1f).empty())
        return fail("Signed edit history, locks or limits");
    std::printf("PASS %s signed controls, 130 active shape weights, combinations, stature, history and catalog 1/2/3 migration\n",
                profile.c_str());
    return true;
}

bool armor(const std::string& profile) {
    static_assert(std::size(dawnwarden)==9);
    const auto initial=starterLook(profile,"Dawnwarden");
    Session session;
    if (!session.begin(starter(),initial).empty() || !equipDawnwarden(session,true).empty() ||
        !session.equip("Finish","Frost").empty()) return fail("Full set");
    const auto full=session.current();
    std::string wire;
    if (!encode(starter(),full,wire).empty() ||
        !wire.ends_with("equipment 12\nBackGear DawnBackGear\nBelt DawnBelt\nCape DawnCape\n"
                        "Chest DawnChest\nFeet DawnFeet\nFinish Frost\nHair Hair\nHands DawnHands\n"
                        "Head DawnHead\nLegs DawnLegs\nOutfit OutfitB\nShoulders DawnShoulders\nshader Realistic\ndefaults 1\ntweaks 0\ncolors 0\nend\n"))
        return fail("Armor wire order");
    auto restored=full;
    for (const auto& target : {"Head DawnFeet","Head DawnHeadExtra","Hair Hair","Head Frost"}) {
        auto bad=wire;
        bad.replace(bad.find("Head DawnHead"),13,target);
        if (decodeStarter(bad,restored).empty() || restored!=full) return fail("Rejected armor changed preset");
    }
    if (session.equip("Finish","Dawn").empty() || session.equip("Feet","DawnHead").empty() ||
        session.current()!=full || !session.undo() || !armorFinish(session.current()).empty() ||
        !session.undo() || session.current()!=initial || !session.redo() || !session.redo() ||
        session.current()!=full) return fail("Armor history");
    auto updated=full;
    if (!fitReference("Broad",updated).empty() || updated.equipment!=full.equipment ||
        !randomizeStarter(session,42).empty() || session.current().equipment!=full.equipment)
        return fail("Fit or randomization changed armor");
    if (!equipDawnwarden(session,false).empty() || armorFinish(session.current())!="Frost" ||
        visibleParts(session.current())!=std::vector<std::string>{"Body","Hair","OutfitB"})
        return fail("Remove armor did not restore hair and outfit");
    for (const Catalog* old : {&starterV1(),&starterV2()}) {
        Appearance classic;
        if (!defaults(*old,profile,"Old",classic).empty() || !encode(*old,classic,wire).empty())
            return fail("Classic wardrobe");
        if (old->items.size()!=3) return fail("Unexpected legacy equipment");
        for (const auto& slot : {"Head DawnHead","Finish Ember","Outfit OutfitSport","Feet SamuraiFeet",
                                 "Chest MirrorChest","Cape ObsidianCape"}) {
            auto bad=wire.substr(0,wire.find("equipment "))+"equipment 1\n"+slot+"\nend\n";
            if (decodeStarter(bad,restored).empty() || restored!=full) return fail("New item accepted on old catalog");
        }
    }
    // Every subset and finish on both rigs. Alternate hairstyle and outfit
    // independently of the helm so both concealed and shaved looks occur.
    for (unsigned mask=0; mask<512; ++mask) {
        auto look=initial;
        if (mask%3==0) look.equipment.erase("Outfit");
        if (mask%3==1) look.equipment["Outfit"]="OutfitB";
        if (mask&2u) look.equipment.erase("Hair");
        IdSet expected{"Body"};
        if (look.equipment.contains("Outfit")) expected.insert(look.equipment.at("Outfit"));
        unsigned bit=1;
        for (const auto& part : dawnwarden) {
            if (mask&bit) {
                look.equipment[part.slot]=part.item;
                expected.insert(part.item);
            }
            bit<<=1;
        }
        if (look.equipment.contains("Hair") && !look.equipment.contains("Head")) expected.insert("Hair");
        for (const std::string finish : {"","Frost","Ember"}) {
            if (!finish.empty()) look.equipment["Finish"]=finish;
            const auto visible=visibleParts(look);
            if (armorFinish(look)!=finish || visible.size()!=expected.size() || visible.front()!="Body" ||
                IdSet(visible.begin(),visible.end())!=expected || coverage(starter(),look)!=(mask%3!=0) ||
                !encode(starter(),look,wire).empty() || !decodeStarter(wire,restored).empty() || restored!=look)
                return fail("Armor subset "+std::to_string(mask)+" "+finish);
        }
    }
    std::printf("PASS %s 512 armor combinations x 3 finishes, hair, layering, history and strict presets\n",
                profile.c_str());
    return true;
}

bool collection(const std::string& profile) {
    const IdSet common{"Shoulders","Chest","Hands","Belt","Legs","Feet"};
    const auto original=starterLook(profile,"Collection");
    if (starter().items.size()!=36+std::size(headPresets)+std::size(styles)+std::size(styleChoices)+std::size(vaultAccessories)+9*std::size(vaultSuits) || std::size(armorSets)!=4)
        return fail("Armor collection inventory");
    Session session;
    if (!session.begin(starter(),original).empty() || equipArmor(session,"Unknown").empty() ||
        session.equip("Cape","SamuraiCape").empty() || session.equip("Head","MirrorHead").empty() ||
        session.equip("BackGear","ObsidianBackGear").empty() || session.canUndo())
        return fail("Unknown armor entry or slot");
    unsigned checked=0;
    for (const std::string style : {"Samurai","Obsidian","Mirror"}) {
        if (!equipArmor(session,"Dawn").empty() || !session.equip("Finish","Ember").empty())
            return fail("Dawnwarden setup");
        auto before=session.current();
        const auto result=equipArmor(session,style);
        const bool supported=profile=="Female" || style=="Samurai";
        IdSet slots=common;
        if (style=="Samurai") slots.insert({"Head","BackGear"});
        if (style=="Obsidian") slots.insert("Cape");
        auto expected=original;
        expected.equipment["Outfit"]="OutfitB";
        for (const auto& slot : slots) {
            const auto id=style+slot;
            const auto it=starter().items.find(id);
            if (it==starter().items.end() || it->second.slot!=slot ||
                it->second.profiles.contains(profile)!=supported) return fail("Support for "+id);
            expected.equipment[slot]=id;
        }
        if (!supported) {
            if (result.empty() || session.equip("Chest",style+"Chest").empty() ||
                session.current()!=before) return fail("Unsupported style accepted");
            auto invalid=before;
            invalid.equipment["Chest"]=style+"Chest";
            std::string bytes;
            if (encode(starter(),invalid,bytes).empty() || !encode(starter(),before,bytes).empty())
                return fail("Unsupported preset encoded");
            bytes.replace(bytes.find("DawnChest"),9,style+"Chest");
            auto unchanged=before;
            if (decodeStarter(bytes,unchanged).empty() || unchanged!=before)
                return fail("Invalid profile equipment loaded");
            continue;
        }
        if (!result.empty() || session.current()!=expected || !session.undo() || session.current()!=before ||
            !session.redo() || session.current()!=expected) return fail("One-step replacement for "+style);
        using RGB=std::array<float,3>;
        const bool blue=style=="Samurai";
        if (trailTint(expected,"TrailLeather")!=(blue?RGB{.015f,.022f,.05f}:RGB{.315f,.006f,.024f}) ||
            trailTint(expected,"TrailTwill")!=(blue?RGB{.016f,.023f,.035f}:RGB{.144f,.006f,.018f}) ||
            trailTint(expected,"TrailBoots")!=(blue?RGB{.023f,.015f,.011f}:RGB{.17f,.016f,.04f}) ||
            trailTint(expected,"TrailBrass") || trailTint(before,"TrailLeather"))
            return fail("Trail tint for "+style);
        auto other=expected;
        other.equipment["Outfit"]="OutfitA";
        if (trailTint(other,"TrailLeather")) return fail("Tint applied to a different outfit");
        for (const auto& slot : slots) {
            auto mixed=expected;
            mixed.equipment[slot]="Dawn"+slot;
            if (!session.equip(slot,"Dawn"+slot).empty() || session.current()!=mixed ||
                !session.equip(slot,style+slot).empty() || session.current()!=expected)
                return fail("Single-slot replacement "+slot);
        }
        for (unsigned mask=0;mask<(1u<<slots.size());++mask) {
            auto sample=expected;
            unsigned bit=1;
            IdSet visible{"Body","OutfitB"};
            for (const auto& slot : slots) {
                if (mask&bit) visible.insert(style+slot);
                else sample.equipment.erase(slot);
                bit<<=1;
            }
            if (!sample.equipment.contains("Head")) visible.insert("Hair");
            const auto rendered=visibleParts(sample);
            std::string bytes,again;
            Appearance decoded;
            if (rendered.size()!=visible.size() || IdSet(rendered.begin(),rendered.end())!=visible ||
                trailTint(sample,"TrailTwill").has_value()!=sample.equipment.contains("Chest") ||
                !encode(starter(),sample,bytes).empty() || !decodeStarter(bytes,decoded).empty() ||
                decoded!=sample || !encode(starter(),decoded,again).empty() || bytes!=again)
                return fail("Collection subset "+style+" "+std::to_string(mask));
            ++checked;
        }
        if (!equipArmor(session,"").empty() ||
            visibleParts(session.current())!=std::vector<std::string>{"Body","Hair","OutfitB"})
            return fail("Clearing a collection");
    }
    if (profile=="Female") {
        if (!equipArmor(session,"Obsidian").empty() || !session.equip("Head","SamuraiHead").empty() ||
            !session.equip("Chest","MirrorChest").empty() || !session.equip("Feet","DawnFeet").empty() ||
            !session.equip("Finish","Frost").empty()) return fail("Mixed wardrobe");
        const auto mixed=session.current();
        auto male=starterLook("Male","Collection");
        male.equipment={{"Outfit","OutfitB"},{"Head","SamuraiHead"},{"Feet","DawnFeet"},
                        {"Hair","Hair"},{"Finish","Frost"}};
        if (!switchStarterProfile(session,"Male").empty() || session.current()!=male ||
            !session.undo() || session.current()!=mixed || !session.redo() || session.current()!=male)
            return fail("Profile switch dropped compatible gear or retained incompatible gear");
    }
    if (!session.equip("Hair","").empty() || !equipArmor(session,"Samurai").empty() ||
        !session.equip("Head","").empty() || session.current().equipment.contains("Hair"))
        return fail("Removing a helm added unselected hair");
    std::printf("PASS %s %u collection subsets, profile restrictions, mixed gear, tints and undo\n",
                profile.c_str(),checked);
    return true;
}

bool smoke(const fs::path& destination) {
    const auto& catalog = starter();
    const auto error = validateCatalog(catalog);
    if (!error.empty()) return fail(error);
    for (const auto& profile : catalog.profiles) {
        if (!migration(profile) || !migrationV2(profile) || !migrationV3(profile) ||
            !heads(profile) || !sizing(profile) || !armor(profile) ||
            !collection(profile)) return false;
        std::set<Values> shapes;
        for (const auto& [fit, adjustments] : recipes) {
            const auto id = profile + "_" + fit;
            auto a = starterLook(profile, id);
            for (const auto& [control, value] : adjustments) {
                auto it = a.morphs.find(control);
                if (it == a.morphs.end()) return fail("Absent body control " + control);
                it->second = value;
            }
            auto byName = starterLook(profile, id);
            byName.morphs["BodyMass"] = .123f;
            byName.morphs["Stature"] = -.5f;
            for (const char* detail : chestDetails) byName.morphs[detail] = -.75f;
            for (const char* detail : rearDetails) byName.morphs[detail] = .75f;
            if (!fitReference(fit,byName).empty() || byName != a) return fail("Fit mismatch " + id);
            if (!shapes.insert(a.morphs).second) return fail("Duplicate shape " + id);
            std::string bytes;
            Appearance b;
            if (!encode(catalog, a, bytes).empty() || !decode(catalog, bytes, b).empty() || a != b)
                return fail("Round trip " + id);
            if (!destination.empty()) {
                const auto path = destination / (id + ".hcc");
                std::error_code status;
                if (fs::exists(path, status) || status) return fail("Use an empty folder " + path.string());
                std::ofstream output(path, std::ios::binary);
                output.write(bytes.data(), static_cast<std::streamsize>(bytes.size()));
                output.close();
                if (!output) return fail("Write error " + path.string());
                if (!checkFile(path)) return false;
            }
        }
        auto s = starterLook(profile, "probe");
        for (const auto& [id, spec] : catalog.controls) {
            if (!spec.profiles.contains(profile)) continue;
            for (const float value : {spec.low, spec.high}) {
                auto endpoint = s;
                (spec.material ? endpoint.materials : endpoint.morphs).insert_or_assign(id, value);
                if (!validate(catalog, endpoint).empty()) return fail("Endpoint " + id);
            }
        }
        for (const auto& [id, item] : catalog.items) {
            if (!item.profiles.contains(profile)) continue;
            auto equipped = s;
            if (item.parentSlot=="Hair") equipped.equipment["Hair"]="FHS-01";
            if (item.parentSlot=="Wings") equipped.equipment["Wings"]="MECH-07";
            equipped.equipment.insert_or_assign(item.slot, id);
            if (!validate(catalog, equipped).empty()) return fail("Equipment " + id);
        }
        std::printf("PASS %s catalog controls, equipment and %zu fit recipes\n",
                    profile.c_str(), shapes.size());
    }
    return true;
}
} // namespace

int main(int argc, char** argv) {
    if (argc == 1) return smoke({}) ? 0 : 1;
    if (argc == 3 && std::string_view(argv[1]) == "--write")
        return smoke(argv[2]) ? 0 : 1;
    if (argc >= 3 && std::string_view(argv[1]) == "--check") {
        bool ok = true;
        for (int i = 2; i < argc; ++i) ok = checkFile(argv[i]) && ok;
        return ok ? 0 : 1;
    }
    std::fputs("Usage: CoreStarter [--write EMPTY_FOLDER | --check FILE...]\n", stderr);
    return 2;
}
