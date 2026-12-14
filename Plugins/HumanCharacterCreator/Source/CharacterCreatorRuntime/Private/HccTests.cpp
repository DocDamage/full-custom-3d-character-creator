#include "HccStarter.h"
#include "HccMatrix.h"
#include "HccStudio.h"
#include "Math/UnrealMathUtility.h"
#include "Misc/AutomationTest.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FHccPersistenceTest,"CharacterLab.Presets.RoundTrip",
    EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::EngineFilter)
bool FHccPersistenceTest::RunTest(const FString& Parameters)
{
    for (const auto& Profile : hcc::starter().profiles)
    {
        auto In = hcc::starterLook(Profile,"Pilot");
        TestTrue(TEXT("Activewear and neutral sizes on startup"),
            hcc::bodyLayers(In).coveredSkin && !hcc::bodyLayers(In).baseGarments &&
            hcc::sizeStep(In,hcc::SizeRegion::Chest)==5 && hcc::sizeStep(In,hcc::SizeRegion::Pelvis)==5);
        In.morphs["BodyMass"] = -.75f;
        In.morphs["BellySize"] = .5f;
        In.morphs["ShoulderWidth"] = -.25f;
        In.morphs["HeadSize"] = -1.f;
        In.morphs["EyeScale"] = 1.f;
        In.morphs["HandSize"] = -1.f;
        In.morphs["FingerLength"] = -1.f;
        In.morphs["Stature"] = 1.f;
        In.morphs["BreastSpacing"] = -.5f;
        In.morphs["BreastCleavage"] = 1.f;
        In.morphs["GluteLevel"] = -.35f;
        In.morphs["GluteCrease"] = .5f;
        In.render.style="NoirInk";
        In.render.colors["Armor.SamuraiBelt.FrontKnot"]={"Custom",true,"df102c"};
        In.render.tweaks[{"NoirInk","Coverage"}]=55;
        std::string Bytes;
        hcc::Appearance Out;
        TestTrue(TEXT("Encode preset"),hcc::encode(hcc::starter(),In,Bytes).empty());
        TestTrue(TEXT("Decode preset"),hcc::decodeStarter(Bytes,Out).empty());
        TestTrue(TEXT("Stable appearance"),In==Out && Out.version==5 && Out.morphs.size()==76);
        TestFalse(TEXT("Reject trailing bytes"),hcc::decodeStarter(Bytes+"!",Out).empty());
        TestTrue(TEXT("Preserve valid state"),In==Out);
        auto Custom=In;
        Custom.render.tweaks[{"Studio","Finish"}]=3;
        Custom.render.tweaks[{"Studio","InkX"}]=23;
        for (const char* Key : {"Strands","Mutable","Cloth","TuckTop","TuckLegs","TuckShoes"})
            Custom.render.tweaks[{"Studio",Key}]=1;
        Custom.render.tweaks[{"Studio","LayerGap"}]=3;
        TestTrue(TEXT("Retain shirt without an outer shell"),hcc::underlayerVisible(Custom,"SportTank"));
        auto Armored=Custom;
        hcc::setArmor(Armored.equipment,"Dawn");
        TestFalse(TEXT("Hide armored boots underlayer"),hcc::underlayerVisible(Armored,"TrailBoots"));
        TestFalse(TEXT("Hide shared fabric when both layers tuck"),hcc::underlayerVisible(Armored,"TrailTwill"));
        Armored.equipment.erase("Legs");
        TestTrue(TEXT("Keep fabric under open legs"),hcc::underlayerVisible(Armored,"TrailTwill"));
        const auto DNA=HccStudio::EncodeDNA(Custom);
        hcc::Appearance Recovered;
        TestTrue(TEXT("DNA round trip"),!DNA.IsEmpty() && HccStudio::DecodeDNA(DNA,Recovered) && Recovered==Custom);
        TestTrue(TEXT("Reject oversized DNA"),!HccStudio::DecodeDNA(TEXT("CL1./////wAAAAAA"),Recovered) && Recovered==Custom);
        Custom.render.tweaks[{"Studio","Finish"}]=4;
        TestTrue(TEXT("Reject invalid surface"),HccStudio::EncodeDNA(Custom).IsEmpty());
        auto Parent=hcc::starterLook(Profile,"Parent");
        auto Child=HccStudio::Blend(In,Parent,.5f,0.f);
        TestTrue(TEXT("Blend keeps outfit"),Child.equipment==In.equipment && Child.morphs.at("BodyMass")==-.375f);
        TestTrue(TEXT("Age remains bounded"),hcc::validate(hcc::starter(),HccStudio::Blend(In,Parent,0.f,1.f)).empty());
        hcc::Session Wardrobe;
        TestTrue(TEXT("Initialize wardrobe"),Wardrobe.begin(hcc::starter(),In).empty());
        TestTrue(TEXT("Independent chart edits and saved selection"),
            hcc::applySizeStep(Wardrobe,hcc::SizeRegion::Chest,20).empty() &&
            hcc::applySizeStep(Wardrobe,hcc::SizeRegion::Pelvis,1).empty() &&
            hcc::encode(hcc::starter(),Wardrobe.current(),Bytes).empty() && hcc::decodeStarter(Bytes,Out).empty() &&
            hcc::sizeStep(Out,hcc::SizeRegion::Chest)==20 && hcc::sizeStep(Out,hcc::SizeRegion::Pelvis)==1 &&
            Wardrobe.undo() && Wardrobe.undo() && Wardrobe.current()==In);
        TestTrue(TEXT("Equip Dawnwarden"),hcc::equipDawnwarden(Wardrobe,true).empty());
        TestTrue(TEXT("Apply finish"),Wardrobe.equip("Finish","Ember").empty());
        TestTrue(TEXT("Encode armor"),hcc::encode(hcc::starter(),Wardrobe.current(),Bytes).empty());
        TestTrue(TEXT("Decode armor"),hcc::decodeStarter(Bytes,Out).empty() && Out==Wardrobe.current());
        const auto Visible=hcc::visibleParts(Out);
        TestTrue(TEXT("Hidden hair survives save and finish remains a material"),
            Out.equipment.size()==12 && Out.equipment.contains("Hair") && hcc::armorFinish(Out)=="Ember" &&
            Visible.size()==11 && Visible.front()=="Body" &&
            std::find(Visible.begin(),Visible.end(),"Hair")==Visible.end() &&
            std::find(Visible.begin(),Visible.end(),"Ember")==Visible.end());
        TestTrue(TEXT("Remove armor restores hair and keeps trail leather"),
            hcc::equipDawnwarden(Wardrobe,false).empty() &&
            hcc::visibleParts(Wardrobe.current())==std::vector<std::string>({"Body","Hair","OutfitB"}));
        TestTrue(TEXT("Undo restores all pieces at once"),Wardrobe.undo() && Wardrobe.current()==Out);
        TestTrue(TEXT("Samurai replaces the cape and finish while retaining selected hair"),
            hcc::equipArmor(Wardrobe,"Samurai").empty() && Wardrobe.current().equipment.size()==10 &&
            !Wardrobe.current().equipment.contains("Cape") && !Wardrobe.current().equipment.contains("Finish") &&
            Wardrobe.current().equipment.contains("Hair") && hcc::trailTint(Wardrobe.current(),"TrailTwill").has_value());
        TestTrue(TEXT("Samurai round trip"),hcc::encode(hcc::starter(),Wardrobe.current(),Bytes).empty() &&
            hcc::decodeStarter(Bytes,Out).empty() && Out==Wardrobe.current());
        if (Profile=="Female")
        {
            TestTrue(TEXT("Obsidian restores hair and equips the cape"),
                hcc::equipArmor(Wardrobe,"Obsidian").empty() && Wardrobe.current().equipment.size()==9 &&
                !Wardrobe.current().equipment.contains("Head") && Wardrobe.current().equipment.contains("Cape"));
            TestTrue(TEXT("Mirror leaves the back clear"),hcc::equipArmor(Wardrobe,"Mirror").empty() &&
                Wardrobe.current().equipment.size()==8 && !Wardrobe.current().equipment.contains("Cape") &&
                !Wardrobe.current().equipment.contains("BackGear"));
            TestTrue(TEXT("Profile changes preserve only compatible pieces"),
                Wardrobe.equip("Feet","SamuraiFeet").empty() && hcc::switchStarterProfile(Wardrobe,"Male").empty() &&
                hcc::visibleParts(Wardrobe.current())==std::vector<std::string>({"Body","SamuraiFeet","Hair","OutfitB"}));
        }
        else
        {
            TestTrue(TEXT("Unsupported styles leave the current look intact"),
                !hcc::equipArmor(Wardrobe,"Obsidian").empty() && !hcc::equipArmor(Wardrobe,"Mirror").empty() &&
                !Wardrobe.equip("Chest","MirrorChest").empty() && Wardrobe.current()==Out);
        }
        hcc::Session Heads;
        TestTrue(TEXT("Initialize head selection"),Heads.begin(hcc::starter(),In).empty());
        for (const auto& Head : hcc::headPresets)
        {
            if (Profile!=Head.profile) continue;
            TestTrue(TEXT("Head edits preserve wardrobe and avoid mesh loads"),
                hcc::applyHead(Heads,Head.id).empty() && hcc::selectedHead(Heads.current())==&Head &&
                hcc::visibleParts(Heads.current())==hcc::visibleParts(In) &&
                hcc::encode(hcc::starter(),Heads.current(),Bytes).empty() &&
                hcc::decodeStarter(Bytes,Out).empty() && Out==Heads.current() &&
                Heads.undo() && Heads.current()==In);
        }
        const auto Pose = hcc::starterPose(In);
        TestTrue(TEXT("Cubic projection"),Pose.weights.size()==130 && Pose.weights.at("BuildLean")==.50390625f &&
            Pose.weights.at("BuildHeavy")==0.f && Pose.weights.at("BellySize")==.21875f &&
            FMath::IsNearlyEqual(Pose.weights.at("ShoulderWidthSmall"),.07421875f*(1.f-.58f*.50390625f)) &&
            Pose.weights.at("ShoulderWidth")==0.f);
        TestTrue(TEXT("Chest controls keep the inactive side at zero"),
            Pose.weights.at("BreastSpacingSmall")>0.f && Pose.weights.at("BreastSpacing")==0.f &&
            Pose.weights.at("BreastCleavage")>0.f && Pose.weights.at("BreastCleavageSmall")==0.f);
        TestTrue(TEXT("Rear controls keep the inactive side at zero"),
            Pose.weights.at("GluteLevelSmall")>0.f && Pose.weights.at("GluteLevel")==0.f &&
            Pose.weights.at("GluteCrease")>0.f && Pose.weights.at("GluteCreaseSmall")==0.f);
        TestTrue(TEXT("Eye scale on a small head"),FMath::IsNearlyEqual(Pose.weights.at("EyeScale"),.30f));
        // Float32 subtraction (1.f - .72f) rounds one representable step below .28f.
        TestTrue(TEXT("Finger length on a small hand"),
            FMath::IsNearlyEqual(Pose.weights.at("FingerLengthSmall"),.28f,3.e-8f));
        TestTrue(TEXT("Uniform scale"),Pose.scale==2.f && !Pose.weights.contains("Stature"));
        hcc::Appearance Old;
        TestTrue(TEXT("Old defaults"),hcc::defaults(hcc::starterV1(),Profile,"Pilot",Old).empty());
        Old.morphs["BuildHeavy"]=.25f;
        Old.morphs["BuildLean"]=.75f;
        Old.seed=42;
        TestTrue(TEXT("Write old preset"),hcc::encode(hcc::starterV1(),Old,Bytes).empty());
        TestTrue(TEXT("Migrate old preset"),hcc::decodeStarter(Bytes,Out).empty() &&
            Out.version==5 && Out.morphs.at("BodyMass")==-.5f && Out.morphs.at("Stature")==0.f &&
            Out.seed==Old.seed && Out.character==Old.character && Out.equipment==Old.equipment);
        TestTrue(TEXT("Catalog 2 defaults"),hcc::defaults(hcc::starterV2(),Profile,"Pilot",Old).empty());
        Old.morphs["BreastSize"]=-.375f;
        Old.morphs["ChestSize"]=.625f;
        Old.morphs["Glutes"]=-.25f;
        TestTrue(TEXT("Write catalog 2"),hcc::encode(hcc::starterV2(),Old,Bytes).empty());
        TestTrue(TEXT("Migrate signed preset"),hcc::decodeStarter(Bytes,Out).empty() &&
            Out.version==5 && Out.morphs.at("BreastSize")==-.375f && Out.morphs.at("ChestSize")==.625f &&
            Out.morphs.at("Glutes")==-.25f && !Out.morphs.contains("Beauty"));
        for (const char* Id : hcc::chestDetails)
            TestTrue(TEXT("Migrated chest details start neutral"),Out.morphs.at(Id)==0.f);
        for (const char* Id : hcc::rearDetails)
            TestTrue(TEXT("Migrated rear details start neutral"),Out.morphs.at(Id)==0.f);
        TestTrue(TEXT("Catalog 3 defaults"),hcc::defaults(hcc::starterV3(),Profile,"Pilot",Old).empty());
        Old.morphs["Beauty"]=-.5f;
        Old.morphs["NoseScale"]=.32f;
        TestTrue(TEXT("Catalog 3 migration retires only the old control"),
            hcc::encode(hcc::starterV3(),Old,Bytes).empty() && hcc::decodeStarter(Bytes,Out).empty() &&
            Out.version==5 && !Out.morphs.contains("Beauty") && Out.morphs.at("NoseScale")==.32f);
    }
    return true;
}
#endif
