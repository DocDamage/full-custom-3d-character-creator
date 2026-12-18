#include "HccPanel.h"
#include "HccAvatarComponent.h"
#include "HccFabPreview.h"
#include "HccStudio.h"
#include "HccFits.h"
#include "HccMatrix.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "HAL/FileManager.h"
#include "Styling/CoreStyle.h"
#include "Types/ISlateMetaData.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SCheckBox.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Input/SSearchBox.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Text/STextBlock.h"
#include <algorithm>

namespace
{
FString Human(const std::string& Id) { return FString(UTF8_TO_TCHAR(Id.c_str())); }
FText TextOf(const FString& Name) { return FText::FromString(Name); }

struct FSizeLabel
{
    const TCHAR* Caption;
    const TCHAR* Low;
    const TCHAR* High;
};

FSizeLabel SizeLabel(const std::string& Id, bool bMale)
{
    if (Id=="Glutes") return {TEXT("Rear size"),TEXT("Smaller"),TEXT("Larger")};
    if (Id=="GluteCrease") return {TEXT("Crease"),TEXT("Shallower"),TEXT("Deeper")};
    if (Id=="GluteProjection") return {TEXT("Projection"),TEXT("Flatter"),TEXT("Back")};
    if (Id=="BreastSize") return {bMale ? TEXT("Pectoral size") : TEXT("Breast size"),TEXT("Smaller"),TEXT("Larger")};
    if (Id=="BreastCleavage") return {bMale ? TEXT("Center definition") : TEXT("Cleavage"),TEXT("Shallower"),TEXT("Deeper")};
    std::string_view Detail(Id);
    if (Detail.starts_with("Breast")) Detail.remove_prefix(6);
    else if (Detail.starts_with("Glute")) Detail.remove_prefix(5);
    else return {};
    if (Detail=="Spacing") return {TEXT("Spacing"),TEXT("Closer"),TEXT("Farther apart")};
    if (Detail=="Width") return {TEXT("Width"),TEXT("Narrower"),TEXT("Wider")};
    if (Detail=="Height") return {TEXT("Height"),TEXT("Shorter"),TEXT("Taller")};
    if (Detail=="Projection") return {TEXT("Projection"),TEXT("Flatter"),TEXT("Forward")};
    if (Detail=="Lift") return {TEXT("Lift"),TEXT("Lower"),TEXT("Higher")};
    if (Detail=="Upper") return {TEXT("Upper fullness"),TEXT("Flatter"),TEXT("Fuller")};
    if (Detail=="Lower") return {TEXT("Lower fullness"),TEXT("Flatter"),TEXT("Fuller")};
    if (Detail=="Roundness") return {TEXT("Roundness"),TEXT("Less round"),TEXT("Rounder")};
    if (Detail=="Angle") return {TEXT("Angle"),TEXT("Inward"),TEXT("Outward")};
    if (Detail=="Balance") return {TEXT("Size balance"),TEXT("Right fuller"),TEXT("Left fuller")};
    if (Detail=="Level") return {TEXT("Height balance"),TEXT("Right higher"),TEXT("Left higher")};
    return {};
}

FString ControlLabel(const std::string& Id)
{
    if (Id=="ChestSize") return TEXT("Chest width");
    if (Id=="Stature") return TEXT("Overall size");
    if (Id=="EyeScale") return TEXT("Eyes");
    if (Id=="NoseScale") return TEXT("Nose size");
    if (Id=="MouthScale") return TEXT("Mouth size");
    if (Id=="EarScale") return TEXT("Ears");
    if (Id=="FootSize") return TEXT("Feet");
    if (Id=="HandSize") return TEXT("Hands");
    if (Id=="ToeLength") return TEXT("Toes");
    if (Id=="FingerLength") return TEXT("Fingers");
    return FName::NameToDisplayString(Human(Id),false);
}

FString BodyArea(const std::string& Id)
{
    if (Id.find("Arm")!=std::string::npos || Id.starts_with("Forearm") ||
        Id.starts_with("Hand") || Id.starts_with("Finger") || Id=="WristSize") return TEXT("Arms");
    if (Id.starts_with("Thigh") || Id.starts_with("Calf") || Id.starts_with("Shin") ||
        Id.starts_with("Foot") || Id.starts_with("Toe") || Id=="AnkleSize") return TEXT("Legs");
    if (Id.ends_with("Scale") || Id=="HeadSize" || Id.starts_with("Neck")) return TEXT("Head");
    if (Id=="BodyMass" || Id=="Muscle" || Id=="Stature") return TEXT("Build");
    return TEXT("Torso");
}

// A shared slider edits the same saved ID from either category.
bool SharedSize(const FString& Section, const std::string& Id)
{
    return (Section==TEXT("Chest") && Id.starts_with("Breast")) ||
        (Section==TEXT("Rear") && Id.starts_with("Glute")) ||
        (Section==TEXT("Head") && (Id=="HeadSize" || Id.ends_with("Scale"))) ||
        (Section==TEXT("Nose") && Id=="NoseScale") ||
        (Section==TEXT("Mouth") && Id=="MouthScale") ||
        (Section==TEXT("Ears") && Id=="EarScale");
}

class SHccPanel final : public SCompoundWidget
{
    TWeakObjectPtr<UHccAvatarComponent> Avatar;
    TSharedPtr<SScrollBox> Controls;
    TSharedPtr<SSearchBox> Search;
    TSharedPtr<SEditableTextBox> Field;
    hcc::Session Session;
    hcc::Appearance Before;
    std::optional<hcc::Appearance> Drag;
    std::map<std::string,float> Face;
    FString Section = TEXT("Size chart"), Filter, Feedback;
    int32 ChestStep = hcc::NeutralSizeStep, PelvisStep = hcc::NeutralSizeStep;
    FString Area = TEXT("All");
    std::string DisplayProfile;
    bool Compare = false, Advanced = false;
    TSharedPtr<SEditableTextBox> SeedInput;

    FString ChestTitle() const
    {
        return Session.current().profile=="Male" ? TEXT("Pectorals") : TEXT("Breasts");
    }
    TSharedRef<SWidget> Button(FString Name, TFunction<void()> Action)
    {
        return SNew(SButton).Text_Lambda([this,Name](){
                return TextOf(Name==TEXT("Chest") ? ChestTitle() : Name);
            }).HAlign(HAlign_Center)
            .ContentPadding(FMargin(9,6)).OnClicked_Lambda([Action=MoveTemp(Action)](){
                Action(); return FReply::Handled();
            });
    }
    TSharedRef<SWidget> Heading(const FString& Name)
    {
        return SNew(STextBlock).Text(TextOf(Name)).Font(FCoreStyle::GetDefaultFontStyle("Bold",13))
            .ColorAndOpacity(FLinearColor(.64f,.90f,.83f));
    }
    void Show()
    {
        Drag.reset();
        const auto& Look = Compare ? Before : Session.current();
        ChestStep = hcc::sizeStep(Look,hcc::SizeRegion::Chest);
        PelvisStep = hcc::sizeStep(Look,hcc::SizeRegion::Pelvis);
        if (Avatar.IsValid()) Avatar->RequestLook(Look);
    }
    void Change(const std::string& Error = {})
    {
        Compare = false;
        Feedback = Human(Error);
        Show();
        // Switching profiles, opening a save and undo/redo can all change
        // the anatomical labels without changing the stored control IDs.
        if (DisplayProfile!=Session.current().profile || Section==TEXT("Shader Style")) Rebuild();
    }
    void Save(bool bWrite)
    {
        const FString Name = Field->GetText().ToString();
        const std::string Id = TCHAR_TO_UTF8(*Name);
        if (!hcc::validId(Id) || Name.Contains(TEXT(".")))
        {
            Feedback = TEXT("Name must use letters, numbers, _ or -");
            return;
        }
        const FString Dir = FPaths::ProjectSavedDir() / TEXT("Characters");
        // Leave HCC 1 saves intact, including when the user keeps the same name.
        IFileManager& Files = IFileManager::Get();
        const FString Modern=Dir / (TEXT("Look2_")+Name+TEXT(".hcc"));
        const FString Legacy=Dir / (TEXT("Look_")+Name+TEXT(".hcc"));
        const FString Path=bWrite || Files.FileExists(*Modern) ? Modern : Legacy;
        std::string Data;
        if (bWrite)
        {
            if (!Avatar.IsValid() || Compare || !Avatar->IsReadyFor(Session.current()))
            {
                Feedback = TEXT("Wait for a valid live preview");
                return;
            }
            auto Candidate = Session.current();
            Candidate.character = Id;
            const auto Error = hcc::encode(hcc::starter(), Candidate, Data);
            if (!Error.empty()) { Feedback = Human(Error); return; }
            Files.MakeDirectory(*Dir,true);
            TArray<uint8> Raw;
            Raw.Append(reinterpret_cast<const uint8*>(Data.data()),static_cast<int32>(Data.size()));
            const FString Temp = Path+TEXT(".new");
            if (!FFileHelper::SaveArrayToFile(Raw,*Temp) || !Files.Move(*Path,*Temp,true))
                Feedback = TEXT("Save failed");
            else
            {
                Before = Session.current();
                Feedback = TEXT("Saved  /  Look2_")+Name+TEXT(".hcc");
            }
        }
        else
        {
            TArray<uint8> Raw;
            const int64 Size = Files.FileSize(*Path);
            if (Size<=0 || Size>static_cast<int64>(hcc::MaxPresetBytes) ||
                !FFileHelper::LoadFileToArray(Raw,*Path) || Size!=Raw.Num())
            {
                Feedback = TEXT("Missing or oversized preset");
                return;
            }
            hcc::Appearance A;
            const auto Error = hcc::decodeStarter(
                std::string_view(reinterpret_cast<const char*>(Raw.GetData()),Raw.Num()),A);
            if (!Error.empty()) { Feedback=Human(Error); return; }
            Change(Session.apply(A));
            Before = A;
        }
    }
    float Value(const std::string& Id, bool bExpression) const
    {
        if (bExpression) return Face.contains(Id) ? Face.find(Id)->second : 0.f;
        const auto& A = Drag ? *Drag : Session.current();
        const auto& Values = Id=="SkinTone" ? A.materials : A.morphs;
        return Values.find(Id)->second;
    }
    void Set(const std::string& Id,bool bExpression,float V)
    {
        if (!Avatar.IsValid()) return;
        if (bExpression)
        {
            Face[Id]=V;
            Avatar->SetExpression(FName(*Human(Id)),V);
        }
        else if (Drag)
        {
            (Id=="SkinTone" ? Drag->materials : Drag->morphs)[Id]=V;
            Avatar->RequestLook(*Drag);
        }
        else Change(Session.setValue(Id,V));
    }
    void AddControl(const std::string& Id, bool bExpression)
    {
        const FSizeLabel Labels = SizeLabel(Id,DisplayProfile=="Male");
        FString Caption = Labels.Caption ? FString(Labels.Caption) : ControlLabel(Id);
        // A Body search may return both regions with the same short label.
        if (Section==TEXT("Body") && !Filter.IsEmpty())
        {
            if (Id.starts_with("Breast") && Id!="BreastSize") Caption=ChestTitle()+TEXT(" / ")+Caption;
            if (Id.starts_with("Glute") && Id!="Glutes") Caption=TEXT("Rear / ")+Caption;
        }
        const bool bSigned = !bExpression && hcc::starter().controls.at(Id).low < 0.f;
        if (!Filter.IsEmpty() && !Human(Id).Contains(Filter) && !Caption.Contains(Filter) &&
            !(bSigned && BodyArea(Id).Contains(Filter)) &&
            !(Id.starts_with("Breast") && FString(TEXT("chest breasts pectorals bust")).Contains(Filter)) &&
            !(Id.starts_with("Glute") && FString(TEXT("rear glutes buttocks")).Contains(Filter)) &&
            !(Id=="Stature" && FString(TEXT("height")).Contains(Filter))) return;
        auto Header = SNew(SHorizontalBox);
        Header->AddSlot().FillWidth(1).VAlign(VAlign_Center)
        [SNew(STextBlock).Text_Lambda([this,Id,bExpression,Caption,bSigned](){
            const float V = Value(Id,bExpression);
            if (Id == "Stature")
                return TextOf(Caption+FString::Printf(TEXT("   %.1f%%"),100.0*hcc::statureScale(V)));
            const int32 Percent=FMath::RoundToInt(V*100.f);
            return TextOf(Caption + ((bSigned && Percent > 0) ? TEXT("   +") : TEXT("   ")) + FString::FromInt(Percent));
        })];
        if (!bExpression)
        {
            Header->AddSlot().AutoWidth()[SNew(SButton)
                .Text_Lambda([this,Id](){return TextOf(Session.locked(Id)?TEXT("Unlock"):TEXT("Lock"));})
                .OnClicked_Lambda([this,Id](){Session.setLocked(Id,!Session.locked(Id));return FReply::Handled();})];
        }
        Header->AddSlot().AutoWidth()[Button(TEXT("Reset"),[this,Id,bExpression](){
            if (bExpression) Set(Id,true,0); else Change(Session.resetValue(Id));
        })];
        Controls->AddSlot().Padding(0,7,0,2)[Header];
        Controls->AddSlot().Padding(2,4,2,bSigned ? 1 : 10)[SNew(SSlider)
            .MinValue(bSigned ? -1.f : 0.f).MaxValue(1.f)
            .ToolTipText(TextOf(Caption)).StepSize(.01f)
            .Value_Lambda([this,Id,bExpression](){return Value(Id,bExpression);})
            .OnMouseCaptureBegin_Lambda([this,bExpression](){if (!bExpression) Drag=Session.current();})
            .OnValueChanged_Lambda([this,Id,bExpression,bSigned](float V){
                if (bSigned) V = FMath::RoundToInt(V*100.f)/100.f;
                Set(Id,bExpression,V);
            })
            .OnMouseCaptureEnd_Lambda([this](){ if (Drag) Change(Session.apply(*Drag)); })
        ];
        if (bSigned)
        {
            const TCHAR* Low = TEXT("Smaller");
            const TCHAR* High = TEXT("Larger");
            if (Id == "BodyMass") { Low = TEXT("Lean"); High = TEXT("Heavy"); }
            if (Id == "Stature") { Low = TEXT("35%"); High = TEXT("200%"); }
            if (Id == "Muscle") { Low = TEXT("Less"); High = TEXT("More"); }
            if (Id=="BellySize") { Low = TEXT("Flatter"); High = TEXT("Fuller"); }
            if (Id == "ShoulderWidth" || Id=="ChestSize") { Low = TEXT("Narrower"); High = TEXT("Wider"); }
            if (Id.ends_with("Length")) { Low = TEXT("Shorter"); High = TEXT("Longer"); }
            if (Labels.Caption) { Low=Labels.Low; High=Labels.High; }
            Controls->AddSlot().Padding(2,0,2,8)[SNew(SHorizontalBox)
                +SHorizontalBox::Slot().FillWidth(1).HAlign(HAlign_Left)[SNew(STextBlock).Text(TextOf(Low))]
                +SHorizontalBox::Slot().AutoWidth()[SNew(STextBlock).Text(TextOf(Id=="Stature" ? TEXT("100%") : TEXT("0")))]
                +SHorizontalBox::Slot().FillWidth(1).HAlign(HAlign_Right)[SNew(STextBlock).Text(TextOf(High))]
            ];
        }
    }
    void AddRegion(bool bRear)
    {
        const FString RegionTitle=bRear ? FString(TEXT("Rear")) : ChestTitle();
        if (Filter.IsEmpty())
            Controls->AddSlot().Padding(0,8)[Heading(Section==TEXT("Body") ? RegionTitle : FString(TEXT("Shape")))];
        AddControl(bRear ? "Glutes" : "BreastSize",false);
        const auto& Details = bRear ? hcc::rearDetails : hcc::chestDetails;
        for (const char* Id : Details)
        {
            if (Filter.IsEmpty() && std::string_view(Id).ends_with("Projection"))
                Controls->AddSlot().Padding(0,8)[Heading(TEXT("Profile"))];
            if (Filter.IsEmpty() && std::string_view(Id).ends_with("Balance"))
            {
                Controls->AddSlot().Padding(0,8)[Heading(TEXT("Balance"))];
                Controls->AddSlot().Padding(2,3)[SNew(STextBlock)
                    .Text(TextOf(TEXT("Left and right refer to the character."))).AutoWrapText(true)];
            }
            AddControl(Id,false);
        }
    }
    void AddSizeGroup(hcc::SizeRegion Region)
    {
        const bool bChest = Region == hcc::SizeRegion::Chest;
        auto Selected = [this,bChest]() { return bChest ? ChestStep : PelvisStep; };
        Controls->AddSlot().Padding(2,12,2,6)[SNew(STextBlock)
            .Font(FCoreStyle::GetDefaultFontStyle("Bold",13))
            .Text_Lambda([this,bChest,Selected](){
                const bool bMale = (Compare ? Before : Session.current()).profile == "Male";
                const FString Label = bChest ? (bMale ? TEXT("Pecs") : TEXT("Chest")) :
                    (bMale ? TEXT("Glutes") : TEXT("Hips"));
                const int32 Number = Selected();
                return TextOf(Label + TEXT("   /   ") +
                    (Number ? FString::Printf(TEXT("%02d"),Number) : FString(TEXT("Custom"))));
            })];
        constexpr int32 Columns = 5;
        for (int32 First = 1; First <= hcc::SizeStepCount; First += Columns)
        {
            auto Row = SNew(SHorizontalBox);
            for (int32 Step = First; Step < First + Columns && Step <= hcc::SizeStepCount; ++Step)
            {
                Row->AddSlot().FillWidth(1).Padding(2)[SNew(SButton)
                    .HAlign(HAlign_Center).ContentPadding(FMargin(2,6))
                    .Text(TextOf(FString::Printf(TEXT("%02d"),Step)))
                    .ButtonColorAndOpacity_Lambda([Selected,Step](){
                        return Selected()==Step ? FLinearColor(.16f,.84f,.65f) : FLinearColor::White;
                    })
                    .OnClicked_Lambda([this,Region,Step](){
                        Change(hcc::applySizeStep(Session,Region,Step));
                        return FReply::Handled();
                    })];
            }
            Controls->AddSlot()[Row];
        }
    }
    void AddHeads()
    {
        Controls->AddSlot().Padding(2,4)[SNew(STextBlock).AutoWrapText(true)
            .Text_Lambda([this](){
                const auto* Head=hcc::selectedHead(Compare ? Before : Session.current());
                return TextOf(Head ? Human(Head->group)+TEXT("   /   ")+Human(Head->code) : FString(TEXT("Base head")));
            })];
        Controls->AddSlot().Padding(2,4)[SNew(STextBlock).AutoWrapText(true)
            .Text(TextOf(TEXT("Choose a face by sheet code. Adjust its features in Head, Nose, Mouth and Ears.")))];
        Controls->AddSlot().Padding(2,5)[Button(TEXT("Restore base head and skin"),[this](){
            Change(hcc::applyHead(Session,""));
        })];
        Controls->AddSlot().Padding(2,4)[SNew(STextBlock).AutoWrapText(true)
            .Visibility_Lambda([this](){
                return Session.current().equipment.contains("Head") ? EVisibility::Visible : EVisibility::Collapsed;
            })
            .Text(TextOf(TEXT("Remove the helm in Armor to see the full face.")))];

        // Show the sheet codes in source order. Filtering never changes the
        // selected head and undo can restore a head from any group.
        std::string_view Group;
        TSharedPtr<SHorizontalBox> Row;
        int32 Column=0;
        for (const auto& Head : hcc::headPresets)
        {
            if (DisplayProfile!=Head.profile) continue;
            if (!Filter.IsEmpty() && !Human(Head.group).Contains(Filter) &&
                !Human(Head.code).Contains(Filter) && !Human(Head.id).Contains(Filter)) continue;
            if (Group!=Head.group)
            {
                Group=Head.group;
                Column=0;
                Controls->AddSlot().Padding(2,12,2,4)[Heading(Human(Head.group))];
            }
            if (Column++%5==0)
            {
                Row=SNew(SHorizontalBox);
                Controls->AddSlot()[Row.ToSharedRef()];
            }
            const FString Location=FString::Printf(TEXT("Sheet %d   /   Row %d   /   Column %d"),
                Head.sheet,Head.row+1,Head.col+1);
            Row->AddSlot().FillWidth(1).Padding(2)[SNew(SButton)
                .HAlign(HAlign_Center).ContentPadding(FMargin(2,7))
                .Text(TextOf(Human(Head.code))).ToolTipText(TextOf(Location))
                .ButtonColorAndOpacity_Lambda([this,Choice=Head.id](){
                    return hcc::headId(Compare ? Before : Session.current())==Choice
                        ? FLinearColor(.16f,.84f,.65f) : FLinearColor::White;
                })
                .OnClicked_Lambda([this,Id=Head.id](){
                    Change(hcc::applyHead(Session,Id));
                    return FReply::Handled();
                })];
        }
        if (!Row.IsValid()) Controls->AddSlot().Padding(2,10)[Heading(TEXT("No matching heads"))];
    }
    #include "HccShaderPanel.inl"
    #include "HccStudioPanel.inl"
    #include "HccStylePanel.inl"
    #include "HccVaultPanel.inl"
    void AddArmor()
    {
        Controls->AddSlot().Padding(2,6)[Heading(TEXT("Equip a full set"))];
        TSharedPtr<SHorizontalBox> Row;
        int32 Column=0;
        auto AddChoice=[this,&Column,&Row](TSharedRef<SWidget> Choice)
        {
            if (Column++%2==0)
            {
                Row=SNew(SHorizontalBox);
                Controls->AddSlot()[Row.ToSharedRef()];
            }
            Row->AddSlot().FillWidth(1).Padding(2,3)[Choice];
        };
        for (const auto& Style : hcc::armorSets)
        {
            if (!Style.profiles.contains(DisplayProfile)) continue;
            AddChoice(Button(Human(Style.name),[this,Id=Style.id](){
                Change(hcc::equipArmor(Session,Id));
            }));
        }
        Controls->AddSlot().Padding(2,3)[Button(TEXT("Remove armor"),[this](){
            Change(hcc::equipArmor(Session,""));
        })];
        Controls->AddSlot().Padding(2,5)[SNew(STextBlock).AutoWrapText(true)
            .Text(TextOf(TEXT("Full sets replace all armor and select Trail leather. Change the layer in Wardrobe.")))];
        Controls->AddSlot().Padding(2,8)[Heading(TEXT("Dawnwarden finish"))];
        auto Finishes=SNew(SHorizontalBox);
        auto AddFinish=[this,&Finishes](const std::string& Id){
            Finishes->AddSlot().FillWidth(1).Padding(1)[SNew(SButton)
                .Text(TextOf(Id.empty() ? FString(TEXT("Dawn")) : Human(Id)))
                .HAlign(HAlign_Center).ContentPadding(FMargin(6,6))
                .IsEnabled_Lambda([this,Id](){
                    const auto& Look=Session.current();
                    if (hcc::armorFinish(Look)==Id) return false;
                    for (const auto& Entry : Look.equipment)
                        if (Entry.second.starts_with("Dawn")) return true;
                    return false;
                })
                .OnClicked_Lambda([this,Id](){
                    Change(Session.equip("Finish",Id));
                    return FReply::Handled();
                })];
        };
        AddFinish("");
        for (const char* Id : hcc::armorFinishes) AddFinish(Id);
        Controls->AddSlot()[Finishes];
        AddHairNotice();
        Controls->AddSlot().Padding(2,8)[SNew(STextBlock).AutoWrapText(true)
            .Text(TextOf(TEXT("Mix pieces below. Uncheck a piece to remove it.")))];
        for (const auto& Binding : hcc::dawnwarden)
        {
            const std::string_view Slot(Binding.slot);
            const FString Caption=Slot=="Head" ? TEXT("Helm") :
                Slot=="Shoulders" ? TEXT("Shoulders") :
                Slot=="Chest" ? TEXT("Chest") :
                Slot=="Cape" ? TEXT("Cape") :
                Slot=="BackGear" ? TEXT("Back gear") :
                Slot=="Hands" ? TEXT("Hands") :
                Slot=="Belt" ? TEXT("Belt") :
                Slot=="Legs" ? TEXT("Legs") : TEXT("Feet");
            Column=0;
            for (const auto& Style : hcc::armorSets)
            {
                if (!Style.profiles.contains(DisplayProfile)) continue;
                for (const auto& Part : Style.parts)
                {
                    if (Slot!=Part.slot) continue;
                    if (!Filter.IsEmpty() && !Caption.Contains(Filter) &&
                        !Human(Part.item).Contains(Filter) && !Human(Style.name).Contains(Filter)) continue;
                    if (!Column) Controls->AddSlot().Padding(2,8,2,2)[Heading(Caption)];
                    AddChoice(SNew(SCheckBox)
                        .IsChecked_Lambda([this,Part](){
                            const auto& Gear=Session.current().equipment;
                            const auto Found=Gear.find(Part.slot);
                            return Found!=Gear.end() && Found->second==Part.item
                                ? ECheckBoxState::Checked : ECheckBoxState::Unchecked;
                        })
                        .OnCheckStateChanged_Lambda([this,Part](ECheckBoxState State){
                            Change(hcc::chooseStyle(Session,Part.slot,State==ECheckBoxState::Checked ? Part.item : ""));
                        })
                        [SNew(STextBlock).Text(TextOf(Human(Style.name)))]);
                }
            }
        }
    }
    void AddHairNotice()
    {
        Controls->AddSlot().Padding(2,5)[SNew(STextBlock).AutoWrapText(true)
            .Visibility_Lambda([this](){
                const auto& Gear=Session.current().equipment;
                return hcc::hairCovered(Session.current()) && Gear.contains("Hair") ? EVisibility::Visible : EVisibility::Collapsed;
            })
            .Text(TextOf(TEXT("Remove the helm or raised hood to see your selected hairstyle.")))];
    }
    struct FCharacterLabView : ISlateMetaData
    {
        SLATE_METADATA_TYPE(FCharacterLabView,ISlateMetaData)
        FHccViewAction Action;
    };
    FHccViewAction LibraryView() const
    {
        const auto Data=GetMetaData<FCharacterLabView>();
        return Data ? Data->Action : FHccViewAction{};
    }
    void Rebuild()
    {
        DisplayProfile=Session.current().profile;
        Controls->ClearChildren();
        Controls->ScrollToStart();
        Controls->AddSlot().Padding(0,8)[Heading(Section==TEXT("Chest") ? ChestTitle() : Section)];
        if (Section==TEXT("Size chart"))
        {
            Controls->AddSlot().Padding(2,4)[SNew(STextBlock).AutoWrapText(true)
                .Text(TextOf(TEXT("Choose each size independently. 05 is neutral.")))];
            AddSizeGroup(hcc::SizeRegion::Chest);
            AddSizeGroup(hcc::SizeRegion::Pelvis);
            Controls->AddSlot().Padding(2,10)[SNew(STextBlock).AutoWrapText(true)
                .Text(TextOf(TEXT("Custom means the sliders fall between or outside the listed sizes.")))];
        }
        else if (Section==TEXT("Presets"))
        {
            Controls->AddSlot().Padding(2,8)[Heading(TEXT("Body fit references"))];
            for (const auto& Recipe : hcc::recipes)
                Controls->AddSlot().Padding(2)[Button(Human(Recipe.first),[this,Id=Recipe.first](){
                    auto Candidate = Session.current();
                    auto Error = hcc::fitReference(Id, Candidate);
                    if (Error.empty()) Error = Session.apply(Candidate);
                    Change(Error);
                })];
        }
        else if (Section==TEXT("Head library")) AddHeads();
        else if (Section==TEXT("DNA and batch")) AddDNA();
        else if (Section==TEXT("Fab props")) AddFabProps();
        else if (Section==TEXT("Skin finish") || Section==TEXT("Equipment fit")) AddSurface();
        else if (Section==TEXT("Animations")) AddAnimationLibrary(LibraryView());
        else if (Section==TEXT("Fit review"))
        {
            Controls->AddSlot().Padding(2,8)[SNew(STextBlock).AutoWrapText(true)
                .Text_Lambda([this](){return TextOf(HccStudio::Review(Session.current()));})];
            for (const TCHAR* Id : {TEXT("Front"),TEXT("Back"),TEXT("Side"),TEXT("Rear scalp")})
                Controls->AddSlot().Padding(2)[Button(Id,[this,Id](){LibraryView().ExecuteIfBound(FString(Id));})];
        }
        else if (Section==TEXT("Hairstyles")) AddStyles("Hair");
        else if (Section==TEXT("Capes")) AddStyles("Cape");
        else if (Section==TEXT("Wings")) AddStyles("Wings");
        else if (Section==TEXT("Armor")) AddArmor();
        else if (Section==TEXT("Shader Style")) AddShaders();
        else if (Section==TEXT("Vault suits")) AddVaultSuits();
        else if (Section==TEXT("Vault gear")) AddVaultGear();
        else if (Section==TEXT("Wardrobe"))
        {
            const FString Sport = DisplayProfile=="Male" ? TEXT("Fitted A-shirt + biker shorts") :
                TEXT("Sports bra + biker shorts");
            for (const auto& Pair : {TPair<FString,FString>(Sport,TEXT("OutfitSport")),
                    TPair<FString,FString>(TEXT("Base layer"),TEXT("")),
                    TPair<FString,FString>(TEXT("Everyday"),TEXT("OutfitA")),
                    TPair<FString,FString>(TEXT("Trail leather"),TEXT("OutfitB"))})
                Controls->AddSlot().Padding(2)[Button(Pair.Key,[this,Item=Pair.Value](){
                    Change(Session.equip("Outfit",TCHAR_TO_UTF8(*Item)));
                })];
            Controls->AddSlot().Padding(2,10)[SNew(SCheckBox)
                .IsChecked_Lambda([this](){
                    return hcc::styleId(Session.current(),"Hair")=="Hair"
                        ? ECheckBoxState::Checked : ECheckBoxState::Unchecked;
                })
                .OnCheckStateChanged_Lambda([this](ECheckBoxState State){
                    Change(hcc::chooseStyle(Session,"Hair",State==ECheckBoxState::Checked ? "Hair" : ""));
                })
                [SNew(STextBlock).Text(TextOf(TEXT("Swept crop")))]];
            AddHairNotice();
        }
        else if (Section==TEXT("Expression"))
        {
            for (const auto& Id : hcc::expressions()) AddControl(Id,true);
            Controls->AddSlot()[Button(TEXT("Neutral expression"),[this](){
                for (const auto& Id : hcc::expressions()) Set(Id,true,0.f);
            })];
            AddFacePoses();
        }
        else
        {
            if (Section == TEXT("Body"))
            {
                for (const auto& Binding : hcc::bodyControls)
                {
                    const std::string_view Id(Binding.id);
                    if (Id.starts_with("Breast") || Id.starts_with("Glute")) continue;
                    if (Filter.IsEmpty() && Area!=TEXT("All") && Area!=BodyArea(Binding.id)) continue;
                    AddControl(Binding.id,false);
                }
                if (!Filter.IsEmpty() || Area==TEXT("All") || Area==TEXT("Torso"))
                {
                    AddRegion(false);
                    AddRegion(true);
                }
            }
            else if (Section==TEXT("Chest") || Section==TEXT("Rear")) AddRegion(Section==TEXT("Rear"));
            else
            {
                for (const auto& Binding : hcc::bodyControls)
                    if (SharedSize(Section,Binding.id)) AddControl(Binding.id,false);
                int32 Count = 0;
                for (const auto& It : hcc::starter().controls)
                    if (Human(It.second.group)==Section && (Advanced || !Filter.IsEmpty() || Count++<4))
                        AddControl(It.first,false);
            }
            const TCHAR* ResetLabel=Section==TEXT("Body") ? TEXT("Reset all body sizes") :
                Section==TEXT("Chest") ? TEXT("Reset chest only") :
                Section==TEXT("Rear") ? TEXT("Reset rear only") : TEXT("Reset category");
            Controls->AddSlot()[Button(ResetLabel,[this](){
                auto A = Session.current();
                for (const auto& [Id,Spec] : hcc::starter().controls)
                    if (Human(Spec.group)==Section || SharedSize(Section,Id))
                        (Spec.material ? A.materials : A.morphs)[Id]=Spec.initial;
                Change(Session.apply(A));
            })];
        }
    }
public:
    SLATE_BEGIN_ARGS(SHccPanel) {}
    SLATE_END_ARGS()
    void Construct(const FArguments&, UHccAvatarComponent* InAvatar, FHccViewAction View)
    {
        Avatar=InAvatar;
        FindOrAddMetaData<FCharacterLabView>()->Action=View;
        Before=hcc::starterLook("Female","Hero");
        Session.begin(hcc::starter(),Before);
        auto Left=SNew(SVerticalBox);
        Left->AddSlot().AutoHeight().Padding(0,0,0,16)[Heading(TEXT("CHARACTER LAB"))];
        for (const FString Profile : {FString(TEXT("Female")),FString(TEXT("Male"))})
            Left->AddSlot().AutoHeight().Padding(1)[Button(Profile,[this,Profile](){
                Change(hcc::switchStarterProfile(Session,TCHAR_TO_UTF8(*Profile)));
            })];
        Left->AddSlot().AutoHeight().Padding(0,12)[Heading(TEXT("Customize"))];
        for (const TCHAR* Id : {TEXT("Size chart"),TEXT("Presets"),TEXT("Body"),TEXT("Chest"),TEXT("Rear"),TEXT("Head library"),TEXT("Hairstyles"),TEXT("Capes"),TEXT("Wings"),TEXT("Head"),TEXT("Nose"),TEXT("Mouth"),TEXT("Ears"),
            TEXT("Skin"),TEXT("Skin finish"),TEXT("Shader Style"),TEXT("Wardrobe"),TEXT("Armor"),TEXT("Fab props"),TEXT("Vault suits"),TEXT("Vault gear"),TEXT("Expression"),
            TEXT("Equipment fit"),TEXT("Fit review"),TEXT("Animations"),TEXT("DNA and batch")})
            Left->AddSlot().AutoHeight().Padding(1)[Button(Id,[this,Id,View](){
                Section=Id;
                if (Section==TEXT("Vault gear")) VaultSlot.clear();
                if (Search && !Filter.IsEmpty()) Search->SetText(FText::GetEmpty());
                const bool bFace=Section==TEXT("Hairstyles") || Section==TEXT("Head library") || Section==TEXT("Head") || Section==TEXT("Nose") || Section==TEXT("Mouth") ||
                    Section==TEXT("Ears") || Section==TEXT("Expression");
                if (Section!=TEXT("Shader Style")) View.ExecuteIfBound((Section==TEXT("Chest") || Section==TEXT("Rear")) ? Section :
                    bFace ? FString(TEXT("Face")) : Section==TEXT("Vault gear") ? FString(TEXT("Iso")) :
                    FString(Section==TEXT("Wings") || Section==TEXT("Capes") ? TEXT("Back") : TEXT("Front")));
                Rebuild();
            })];
        Left->AddSlot().AutoHeight().Padding(0,12)[Heading(TEXT("Motion"))];
        for (const TCHAR* Id : {TEXT("Rest"),TEXT("Idle"),TEXT("Walk")})
            Left->AddSlot().AutoHeight().Padding(1)[Button(Id,[View,Id](){View.ExecuteIfBound(FString(Id));})];
        auto Views=SNew(SHorizontalBox);
        for (const TCHAR* Id : {TEXT("Front"),TEXT("Side"),TEXT("Back"),TEXT("Face"),TEXT("Iso"),TEXT("Light")})
            Views->AddSlot().AutoWidth().Padding(1)[Button(Id,[View,Id](){View.ExecuteIfBound(FString(Id));})];
        auto Bar=SNew(SHorizontalBox);
        auto Add=[&Bar,this](const TCHAR* Id,TFunction<void()> Fn){
            Bar->AddSlot().AutoWidth().Padding(2)[Button(Id,MoveTemp(Fn))];
        };
        Add(TEXT("Undo"),[this](){if(Session.undo()) Change();});
        Add(TEXT("Redo"),[this](){if(Session.redo()) Change();});
        Add(TEXT("Compare"),[this](){Compare=!Compare;Show();});
        Bar->AddSlot().AutoWidth().Padding(4)[SNew(SBox).WidthOverride(82.f)[SAssignNew(SeedInput,SEditableTextBox)
            .Text(TextOf(TEXT("42"))).ToolTipText(TextOf(TEXT("Randomization seed")))]];
        Add(TEXT("Randomize"),[this](){
            const FString Raw = SeedInput->GetText().ToString();
            uint32 Seed = 0;
            if (!hcc::detail::parseNumber(TCHAR_TO_UTF8(*Raw),Seed)) {Feedback=TEXT("Invalid seed");return;}
            Change(hcc::randomizeStarter(Session,Seed));
            SeedInput->SetText(TextOf(FString::Printf(TEXT("%u"),Seed+1u)));
        });
        Add(TEXT("Reset all"),[this](){
            for (const auto& Id : hcc::expressions()) Set(Id,true,0.f);
            Change(Session.apply(hcc::starterLook(Session.current().profile,Session.current().character)));
        });
        Bar->AddSlot().FillWidth(1).Padding(5)[SAssignNew(Field,SEditableTextBox).Text(TextOf(TEXT("Hero")))];
        Add(TEXT("Open"),[this](){Save(false);});
        Add(TEXT("Save"),[this](){Save(true);});
        auto Areas=SNew(SHorizontalBox).Visibility_Lambda([this](){
            return Section==TEXT("Body") && Filter.IsEmpty() ? EVisibility::Visible : EVisibility::Collapsed;
        });
        for (const TCHAR* Id : {TEXT("All"),TEXT("Build"),TEXT("Torso"),TEXT("Arms"),TEXT("Legs"),TEXT("Head")})
            Areas->AddSlot().FillWidth(1).Padding(1)[SNew(SButton)
                .HAlign(HAlign_Center).Text(TextOf(Id)).ContentPadding(FMargin(2,6))
                .IsEnabled_Lambda([this,Id](){return Area!=Id;})
                .OnClicked_Lambda([this,Id](){Area=Id;Rebuild();return FReply::Handled();})];
        ChildSlot[SNew(SVerticalBox)
            +SVerticalBox::Slot().FillHeight(1)[SNew(SHorizontalBox)
                +SHorizontalBox::Slot().AutoWidth()[SNew(SBorder).Padding(16)[SNew(SScrollBox)+SScrollBox::Slot()[Left]]]
                +SHorizontalBox::Slot().FillWidth(1).HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(0,14)[Views]
                +SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(326)[SNew(SBorder).Padding(14)[SNew(SVerticalBox)
                    +SVerticalBox::Slot().AutoHeight().Padding(0,0,0,9)
                    [SAssignNew(Search,SSearchBox).Visibility_Lambda([this](){
                        return Section==TEXT("Size chart") ? EVisibility::Collapsed : EVisibility::Visible;
                    }).HintText(TextOf(TEXT("Search category"))).OnTextChanged_Lambda([this](const FText& T){
                        Filter=T.ToString();Rebuild();})]
                    +SVerticalBox::Slot().AutoHeight()[Areas]
                    +SVerticalBox::Slot().AutoHeight()[SNew(SButton)
                        .Visibility_Lambda([this](){
                            return (Section==TEXT("Head") || Section==TEXT("Nose")) ?
                                EVisibility::Visible : EVisibility::Collapsed;
                        })
                        .Text_Lambda([this](){return TextOf(Advanced?TEXT("Show basic"):TEXT("Show advanced"));})
                        .OnClicked_Lambda([this](){Advanced=!Advanced;Rebuild();return FReply::Handled();})]
                    +SVerticalBox::Slot().FillHeight(1)[SAssignNew(Controls,SScrollBox).IsEnabled_Lambda([this](){
                        return Avatar.IsValid() && Avatar->GetBody() && !Compare;})]
                ]]]
            ]
            +SVerticalBox::Slot().AutoHeight()[SNew(SBorder).Padding(8)[SNew(STextBlock).Text_Lambda([this](){
                return TextOf((Compare?TEXT("Comparing  /  "):TEXT("Editing  /  "))+
                    Human(Compare ? Before.profile : Session.current().profile)+TEXT("   |   ")+
                    (Avatar.IsValid()?Avatar->GetBuildStatus():FString(TEXT("Disconnected")))+TEXT("    ")+Feedback);
            })]]
            +SVerticalBox::Slot().AutoHeight()[SNew(SBorder).Padding(8)[Bar]]
        ];
        Rebuild();
        Show();
    }
};
}
TSharedRef<SWidget> HccPanel::Create(UHccAvatarComponent* Avatar, FHccViewAction View)
{
    return SNew(SHccPanel,Avatar,View);
}
