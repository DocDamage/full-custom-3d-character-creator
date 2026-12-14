// Included inside SHccPanel. Captures live only while their section is open.
void StudioNote(const FString& Label)
{
    Controls->AddSlot().Padding(2,6)[SNew(STextBlock).AutoWrapText(true).Text(TextOf(Label))];
}

void SelectPreview(bool bLeft,FName PreviewTag)
{
    if (!Avatar.IsValid() || Compare || Avatar->IsBuilding()) return;
    auto& Tags=Avatar->ComponentTags;
    const auto Previous=Tags;
    for (const auto& Item : HccFab::Items)
        if (Item.bLeft==bLeft) Tags.Remove(FName(Item.Tag));
    if (bLeft) Tags.Remove(FName(TEXT("HccRosettePreview")));
    if (!PreviewTag.IsNone()) Tags.AddUnique(PreviewTag);
    if (!Avatar->RequestLook(Session.current()))
    {
        Tags=Previous;
        Feedback=Avatar->GetBuildStatus();
    }
    else Feedback.Reset();
}

void AddFabProps()
{
    StudioNote(TEXT("Play preview only. Choose one per hand. Clear to restore your saved gear."));
    for (bool bLeft : {true,false})
    {
        Controls->AddSlot().Padding(2,9,2,4)[Heading(bLeft ? TEXT("Left hand") : TEXT("Right hand"))];
        Controls->AddSlot().Padding(2,2)[Button(bLeft ? TEXT("Clear left") : TEXT("Clear right"),
            [this,bLeft](){SelectPreview(bLeft,NAME_None);})];
        for (const auto& Item : HccFab::Items)
        {
            if (Item.bLeft!=bLeft || (!Filter.IsEmpty() && !FString(Item.Name).Contains(Filter) &&
                !FString(Item.Path).Contains(Filter))) continue;
            const FName PreviewTag(Item.Tag);
            Controls->AddSlot().Padding(2,2)[SNew(SButton).Text(TextOf(Item.Name))
                .HAlign(HAlign_Center).ContentPadding(FMargin(5,5))
                .IsEnabled_Lambda([this](){return Avatar.IsValid() && !Compare && !Avatar->IsBuilding();})
                .ButtonColorAndOpacity_Lambda([this,PreviewTag](){
                    return Avatar.IsValid() && Avatar->ComponentHasTag(PreviewTag) ?
                        FLinearColor(.21f,.66f,.55f) : FLinearColor::White;
                })
                .OnClicked_Lambda([this,bLeft,PreviewTag](){
                    SelectPreview(bLeft,Avatar.IsValid() && Avatar->ComponentHasTag(PreviewTag) ? NAME_None : PreviewTag);
                    return FReply::Handled();
                })];
        }
    }
}

void AddSurface()
{
    const bool bGear=Section==TEXT("Equipment fit");
    if (bGear && (Filter.IsEmpty() || FString(TEXT("Rosette shield left hand")).Contains(Filter)))
    {
        Controls->AddSlot().Padding(2,5)[Heading(TEXT("Hand preview"))];
        Controls->AddSlot().Padding(2,3)[SNew(SCheckBox)
            .IsEnabled_Lambda([this](){return Avatar.IsValid() && !Compare && !Avatar->IsBuilding();})
            .IsChecked_Lambda([this](){
                return Avatar.IsValid() && Avatar->ComponentHasTag(TEXT("HccRosettePreview")) ?
                    ECheckBoxState::Checked : ECheckBoxState::Unchecked;
            })
            .OnCheckStateChanged_Lambda([this](ECheckBoxState Value){
                SelectPreview(true,Value==ECheckBoxState::Checked ? FName(TEXT("HccRosettePreview")) : NAME_None);
            })
            [SNew(STextBlock).Text(TextOf(TEXT("Rosette shield on left hand")))]];
        StudioNote(TEXT("Preview only. The shield clears when you leave Play."));
    }
    StudioNote(bGear ? TEXT("Wear affects Vault suits in Realistic. Equip a pouch in Vault gear to adjust its placement.") :
        TEXT("Skin and markings use the native portrait materials. Both projections follow the front of the body."));
    bool bEquipment=false;
    for (const auto& Spec : hcc::studioControls)
    {
        if (std::string_view(Spec.key)=="Metal") bEquipment=true;
        if (bGear!=bEquipment) continue;
        if (std::string_view(Spec.key)=="Mutable")
        {
            Controls->AddSlot().Padding(2,8)[Heading(TEXT("Runtime and layers"))];
            StudioNote(TEXT("0 off, 1 on. Tucking hides clothing only under matching armor. Check open edges and movement. Shell offset pushes Vault layers outward."));
        }
        if (std::string_view(Spec.key)=="PouchMount") Controls->AddSlot().Padding(2,8)[Heading(TEXT("Pouch attachment"))];
        if (!Filter.IsEmpty() && !Human(Spec.label).Contains(Filter)) continue;
        if (std::string_view(Spec.key)=="Ink") Controls->AddSlot().Padding(2,8)[Heading(TEXT("Tattoo"))];
        if (std::string_view(Spec.key)=="Scar") Controls->AddSlot().Padding(2,8)[Heading(TEXT("Scar"))];
        ShaderControl(Spec);
    }
    Controls->AddSlot().Padding(2,9)[Button(TEXT("Reset section"),[this,bGear](){
        auto Render=Session.current().render;
        bool bResetGear=false;
        for (const auto& Spec : hcc::studioControls)
        {
            if (std::string_view(Spec.key)=="Metal") bResetGear=true;
            if (bResetGear==bGear) Render.tweaks.erase({"Studio",Spec.key});
        }
        Change(Session.setRender(Render));
    })];
}

void GenerateBatch()
{
    uint32 Seed=0;
    if (!hcc::detail::parseNumber(TCHAR_TO_UTF8(*SeedInput->GetText().ToString()),Seed))
    {
        Feedback=TEXT("Enter a numeric seed"); return;
    }
    const FString Dir=FPaths::ProjectSavedDir()/TEXT("Characters");
    if (!IFileManager::Get().MakeDirectory(*Dir,true)) { Feedback=TEXT("Cannot create save folder");return; }
    const FString Batch=FGuid::NewGuid().ToString(EGuidFormats::Digits).Left(8);
    const auto& Base=Session.current();
    std::vector<const hcc::HeadPreset*> Heads;
    for (const auto& Head : hcc::headPresets)
        if (Base.profile==Head.profile) Heads.push_back(&Head);
    for (uint32 I=0;I<12;++I)
    {
        auto Candidate=Base;
        hcc::setHead(Candidate,Heads[(uint64(Seed)+I)%Heads.size()]);
        const FString Name=FString::Printf(TEXT("NPC_%s_%02u"),*Batch,I+1);
        Candidate.character=TCHAR_TO_UTF8(*Name);
        hcc::Session Local;
        auto Error=Local.begin(hcc::starter(),Candidate);
        if (Error.empty()) Error=hcc::randomizeStarter(Local,Seed+I);
        if (Error.empty())
        {
            Candidate=HccStudio::Blend(Candidate,Local.current(),.32f,0.f);
            Candidate.seed=Seed+I;
        }
        std::string Data;
        if (Error.empty()) Error=hcc::encode(hcc::starter(),Candidate,Data);
        if (!Error.empty()) { Feedback=Human(Error);return; }
        const FString Path=Dir/(TEXT("Look2_")+Name+TEXT(".hcc"));
        TArray<uint8> Bytes;
        Bytes.Append(reinterpret_cast<const uint8*>(Data.data()),int32(Data.size()));
        if (!FFileHelper::SaveArrayToFile(Bytes,*Path,&IFileManager::Get(),FILEWRITE_NoReplaceExisting))
        {
            Feedback=FString::Printf(TEXT("Saved %u of 12. Write failed."),I);return;
        }
    }
    Feedback=TEXT("12 presets saved. Open NPC_")+Batch+TEXT("_01 to _12");
}

void AddDNA()
{
    StudioNote(TEXT("Copy a complete look or paste its CL1 code below. Expressions and motion stay in the preview."));
    TSharedPtr<SEditableTextBox> Code;
    Controls->AddSlot().Padding(2)[SAssignNew(Code,SEditableTextBox).HintText(TextOf(TEXT("CL1 code")))];
    Controls->AddSlot().Padding(2)[Button(TEXT("Encode current look"),[this,Code](){
        const auto Encoded=HccStudio::EncodeDNA(Session.current());
        Code->SetText(TextOf(Encoded));
        Feedback=Encoded.IsEmpty() ? TEXT("DNA encoding failed") : TEXT("Select the code and copy with Ctrl+C");
    })];
    Controls->AddSlot().Padding(2)[Button(TEXT("Apply DNA"),[this,Code](){
        hcc::Appearance Look;
        if (!HccStudio::DecodeDNA(Code->GetText().ToString().TrimStartAndEnd(),Look))
        { Feedback=TEXT("Invalid DNA. Current look preserved.");return; }
        Change(Session.apply(Look));
    })];
    Controls->AddSlot().Padding(2,10)[Heading(TEXT("Genetics and aging"))];
    StudioNote(TEXT("Capture A, open another look of the same profile and capture B. Blend keeps A's portrait, style and wardrobe. Leaving this panel clears the captures."));
    struct FCaptures
    {
        hcc::Appearance A,B;
        float Mix=0.f,Age=0.f;
    };
    auto State=MakeShared<FCaptures>();
    State->A=State->B=Session.current();
    Controls->AddSlot().Padding(2)[Button(TEXT("Capture A"),[this,State](){
        State->A=Session.current();Feedback=TEXT("Captured A");
    })];
    Controls->AddSlot().Padding(2)[Button(TEXT("Capture B"),[this,State](){
        State->B=Session.current();Feedback=TEXT("Captured B");
    })];
    for (bool bAge : {false,true})
    {
        Controls->AddSlot().Padding(2,6)[SNew(STextBlock).Text_Lambda([State,bAge](){
            return TextOf(FString::Printf(TEXT("%s   %.0f%%"),bAge?TEXT("Age adjustment"):TEXT("Parent B"),
                (bAge?State->Age:State->Mix)*100.f));
        })];
        Controls->AddSlot().Padding(2)[SNew(SSlider)
            .Value_Lambda([State,bAge](){ return bAge?State->Age:State->Mix; })
            .OnMouseCaptureBegin_Lambda([this](){ Drag=Session.current(); })
            .OnMouseCaptureEnd_Lambda([this](){ if (Drag) Change(Session.apply(*Drag)); })
            .OnValueChanged_Lambda([this,State,bAge](float V){
                (bAge ? State->Age : State->Mix)=V;
                auto Look=HccStudio::Blend(State->A,State->B,State->Mix,State->Age);
                if (Drag && Avatar.IsValid()) { Drag=Look; Avatar->RequestLook(Look); }
                else Change(Session.apply(Look));
            })];
    }
    Controls->AddSlot().Padding(2,12)[Heading(TEXT("Batch generation"))];
    StudioNote(TEXT("Uses the bottom seed and current wardrobe. Each run writes twelve new presets with different portraits."));
    Controls->AddSlot().Padding(2)[Button(TEXT("Generate 12 NPCs"),[this](){ GenerateBatch(); })];
}

void AddFacePoses()
{
    using FPoseMap=std::map<std::string,float>;
    auto A=MakeShared<FPoseMap>(Face), B=MakeShared<FPoseMap>(Face);
    StudioNote(TEXT("Adjust expressions, capture two poses, then scrub their transition."));
    Controls->AddSlot().Padding(2)[Button(TEXT("Store pose A"),[this,A](){ *A=Face; })];
    Controls->AddSlot().Padding(2)[Button(TEXT("Store pose B"),[this,B](){ *B=Face; })];
    Controls->AddSlot().Padding(2,8)[SNew(SSlider).OnValueChanged_Lambda([this,A,B](float V){
        for (const auto& Id : hcc::expressions()) Set(Id,true,std::lerp((*A)[Id],(*B)[Id],V));
    })];
}

void AddAnimationLibrary(FHccViewAction View)
{
    const FString Profile=Human(DisplayProfile);
    StudioNote(TEXT("Imported animation sequences must use this profile's skeleton. Use Rest to stop."));
    const FString Folder=TEXT("CharacterLab/Animations/")+Profile;
    TArray<FString> Clips;
    IFileManager::Get().FindFiles(Clips,*(FPaths::ProjectContentDir()/Folder/TEXT("*.uasset")),true,false);
    Clips.Sort();
    for (const TCHAR* Id : {TEXT("Rest"),TEXT("Idle"),TEXT("Walk")})
        Controls->AddSlot().Padding(2)[Button(Id,[View,Id](){View.ExecuteIfBound(FString(Id));})];
    StudioNote(TEXT("Custom clips in /Game/")+Folder);
    for (const FString& File : Clips)
    {
        const FString Name=FPaths::GetBaseFilename(File);
        if (!Filter.IsEmpty() && !Name.Contains(Filter)) continue;
        Controls->AddSlot().Padding(2)[Button(Name,[View,Name](){View.ExecuteIfBound(TEXT("Clip/")+Name);})];
    }
}
