// Included in SHccPanel. Selection and comparison are temporary editor state.
std::string InkArea;
bool bShaderAdvanced=false;
bool bShaderHold=false;

void PreviewShader(bool bOriginal)
{
    if (!Avatar.IsValid()) return;
    auto Look=Session.current();
    if (bOriginal) Look.render.style="Realistic";
    else Look.render.colors.clear();
    bShaderHold=Avatar->RequestLook(Look);
}
void EndShaderHold()
{
    if (bShaderHold) { bShaderHold=false; Show(); }
}
void CommitShader(const hcc::Render& Render)
{
    const float Scroll=Controls->GetScrollOffset();
    const auto Previous=Session.current().render.style;
    Change(Session.setRender(Render));
    if (Previous==Session.current().render.style) Controls->SetScrollOffset(Scroll);
}
void ShaderControl(const hcc::ShaderControl& Control)
{
    const hcc::TweakKey Key{Control.style,Control.key};
    const auto Raw=[this,Key,Control](){
        const auto& Values=(Drag ? Drag->render : Session.current().render).tweaks;
        const auto It=Values.find(Key);
        return It==Values.end() ? (Control.family ? -5 : int32(Control.initial)) : int32(It->second);
    };
    const int32 Low=Control.family ? -5 : int32(Control.low);
    const int32 Extent=int32(Control.high)-Low;
    Controls->AddSlot().Padding(2,7,2,2)[SNew(STextBlock).Text_Lambda([Control,Raw,Key](){
        const auto V=Raw();
        const auto ValueText=Control.high==1 ? FString(V ? TEXT("On") : TEXT("Off")) :
            Key.second=="LayerGap" ? FString::Printf(TEXT("%d mm"),V) :
            (Key.second=="Finish" || Key.second=="PouchMount") ? FString::FromInt(V) : V<0 ? FString(TEXT("Inherit")) : Key.second=="Outline" ?
            FString::Printf(TEXT("%.2f px"),.25f*V) : FString::Printf(TEXT("%d%%"),V);
        return TextOf(Human(Control.label)+TEXT("    ")+ValueText);
    })];
    Controls->AddSlot().Padding(2,1)[SNew(SSlider)
        .Value_Lambda([Raw,Low,Extent](){ return float(Raw()-Low)/float(Extent); })
        .StepSize(float(Control.step)/float(Extent))
        .OnMouseCaptureBegin_Lambda([this](){ Drag=Session.current(); })
        .OnMouseCaptureEnd_Lambda([this](){ if (Drag) CommitShader(Drag->render); })
        .OnValueChanged_Lambda([this,Control,Key,Low,Extent](float Ratio){
            const int32 V=Low+FMath::RoundToInt(Ratio*float(Extent)/float(Control.step))*int32(Control.step);
            auto Render=Drag ? Drag->render : Session.current().render;
            if (V<0 || (!Control.family && V==int32(Control.initial))) Render.tweaks.erase(Key);
            else Render.tweaks[Key]=static_cast<unsigned>(V);
            if (Drag && Avatar.IsValid()) { Drag->render=MoveTemp(Render); Avatar->RequestLook(*Drag); }
            else CommitShader(Render);
        })];
}
bool IsActiveArea(const hcc::ColorRegion& Region) const
{
    const auto& Look=Session.current();
    const std::string Id=Region.id;
    const auto Dot=Id.find('.');
    const auto Part=Id.substr(Dot+1,Id.find('.',Dot+1)-Dot-1);
    if (Id.starts_with("Body")) return Id!="Body.SkinCovered" || hcc::bodyLayers(Look).coveredSkin;
    if (Id.starts_with("Eyes.")) return true;
    if (Id.starts_with("Face.")) return Part=="Brows" || Part=="Teeth" || Part=="Tongue" || Part=="Lashes";
    if (Id.starts_with("Hair.")) return !hcc::hairCovered(Look) && hcc::styleId(Look,"Hair")==(Part=="Crop" ? "Hair" : Part);
    if (Id.starts_with("Clothing.Base")) return hcc::bodyLayers(Look).baseGarments;
    for (const auto& [Slot,Item] : Look.equipment)
    {
        if (Slot=="Horns" && hcc::hairCovered(Look)) continue;
        if (Id.starts_with("Outfits."))
        {
            if (Slot.starts_with("Layer") && (Id=="Outfits."+Item || Id.starts_with("Outfits."+Item+"."))) return true;
        }
        else if (Item==Part) return true;
    }
    return false;
}
void ApplyInk(const std::string& Mode,const std::string& Hex={})
{
    auto Render=Session.current().render;
    const hcc::ColorRule Rule{Mode,true,Hex};
    if (!hcc::validRule(Rule)) { Feedback=TEXT("Enter six hex digits, e.g. ea1634"); return; }
    Render.colors[InkArea]=Rule;
    CommitShader(Render);
}
void AddInk()
{
    const auto& Colors=Session.current().render.colors;
    Controls->AddSlot().Padding(2,8)[Heading(TEXT("Choose color areas"))];
    Controls->AddSlot().Padding(1,2)[SNew(SHorizontalBox)
        +SHorizontalBox::Slot().FillWidth(1)[SNew(SButton).Text(TextOf(TEXT("Black and white")))
            .OnPressed_Lambda([this](){ PreviewShader(false); }).OnReleased_Lambda([this](){ EndShaderHold(); })]
        +SHorizontalBox::Slot().FillWidth(1)[Button(TEXT("Clear colors"),[this](){
            auto R=Session.current().render; R.colors.clear(); InkArea.clear(); CommitShader(R);
        })]];
    Controls->AddSlot().Padding(2,4)[Button(TEXT("Both irises"),[this](){
        auto R=Session.current().render;
        InkArea="Eyes.Left.Iris";
        R.colors.try_emplace(InkArea);
        R.colors.try_emplace("Eyes.Right.Iris");
        CommitShader(R);
    })];
    if (!Colors.contains(InkArea)) InkArea=Colors.empty() ? "" : Colors.begin()->first;
    if (!InkArea.empty())
    {
        const auto& Rule=Colors.at(InkArea);
        const auto* Region=hcc::colorRegion(InkArea);
        Controls->AddSlot().Padding(2,6)[SNew(STextBlock).AutoWrapText(true)
            .Text(TextOf(Human(Region->label)+TEXT(" / ")+Human(Rule.mode)))];
        Controls->AddSlot()[SNew(SHorizontalBox)
            +SHorizontalBox::Slot().FillWidth(1)[Button(TEXT("Keep original"),[this](){ ApplyInk("Original"); })]
            +SHorizontalBox::Slot().FillWidth(1)[Button(TEXT("Monochrome"),[this](){ ApplyInk("Monochrome"); })]];
        Controls->AddSlot().Padding(2,4)[SNew(SHorizontalBox)
            +SHorizontalBox::Slot().FillWidth(1)[Button(TEXT("Scarlet"),[this](){ ApplyInk("Custom","ea1634"); })]
            +SHorizontalBox::Slot().FillWidth(1)[SNew(SEditableTextBox)
                .HintText(TextOf(TEXT("Hex + Enter"))).Text(TextOf(Human(Rule.hex)))
                .OnTextCommitted_Lambda([this](const FText& Input,ETextCommit::Type Reason){
                    if (Reason!=ETextCommit::OnEnter) return;
                    auto Hex=Input.ToString().TrimStartAndEnd().ToLower(); Hex.RemoveFromStart(TEXT("#"));
                    ApplyInk("Custom",TCHAR_TO_UTF8(*Hex));
                })]];
        Controls->AddSlot()[SNew(SHorizontalBox)
            +SHorizontalBox::Slot().FillWidth(1)[Button(Rule.enabled ? TEXT("Disable") : TEXT("Enable"),[this](){
                auto R=Session.current().render;
                auto& Enabled=R.colors.at(InkArea).enabled;
                Enabled=!Enabled; CommitShader(R);
            })]
            +SHorizontalBox::Slot().FillWidth(1)[Button(TEXT("Remove"),[this](){
                auto R=Session.current().render; R.colors.erase(InkArea); CommitShader(R);
            })]];
        if (Rule.mode!="Monochrome")
            Controls->AddSlot().Padding(2)[Button(TEXT("Use on selected areas"),[this](){
                auto R=Session.current().render;
                const auto Copy=R.colors.at(InkArea);
                for (auto& Pair : R.colors) if (Pair.second.mode!="Monochrome")
                {
                    Pair.second.hex=Copy.hex;
                    Pair.second.mode=Copy.mode;
                }
                CommitShader(R);
            })];
        if (*Region->match)
            Controls->AddSlot().Padding(2)[Button(TEXT("All matching materials"),[this,Region](){
                auto R=Session.current().render;
                for (const auto& Target : hcc::colorRegions)
                    if (std::string_view(Target.match)==Region->match && IsActiveArea(Target))
                        R.colors[Target.id]=R.colors.at(InkArea);
                CommitShader(R);
            })];
    }
    Controls->AddSlot().Padding(2,6)[SNew(STextBlock).AutoWrapText(true)
        .Text(TextOf(TEXT("Search by part or material. Dormant choices stay in the preset.")))];
    const auto Row=[this](const FString& Caption,const std::string& Id){
        Controls->AddSlot().Padding(2,1)[SNew(SButton)
            .ButtonColorAndOpacity(Id==InkArea ? FLinearColor(.25f,.77f,.6f) : FLinearColor::White)
            .ToolTipText(TextOf(Human(Id))).OnClicked_Lambda([this,Id](){
                InkArea=Id;
                auto R=Session.current().render;
                R.colors.try_emplace(Id);
                CommitShader(R);
                Controls->SetScrollOffset(0.f);
                return FReply::Handled();
            })[SNew(STextBlock).AutoWrapText(true).Text(TextOf(Caption))]];
    };
    for (const auto& [Id,Rule] : Colors)
    {
        const auto* Region=hcc::colorRegion(Id);
        const FString Status=!Rule.enabled ? TEXT("Off") : IsActiveArea(*Region) ? TEXT("On") : TEXT("Dormant");
        Row(Status+TEXT(" / ")+Human(Region->label),Id);
    }
    FString Group;
    for (const auto& Region : hcc::colorRegions)
    {
        if (Colors.contains(Region.id) || !IsActiveArea(Region)) continue;
        if (!Filter.IsEmpty() && !Human(Region.label).Contains(Filter) && !Human(Region.id).Contains(Filter)
            && !Human(Region.group).Contains(Filter)) continue;
        if (Group!=Human(Region.group)) { Group=Human(Region.group); Controls->AddSlot().Padding(2,8)[Heading(Group)]; }
        Row(Human(Region.label),Region.id);
    }
}
void AddShaders()
{
    const auto& Active=Session.current().render.style;
    Controls->AddSlot().Padding(2,3)[SNew(SButton).HAlign(HAlign_Center).Text(TextOf(TEXT("Hold for original")))
        .OnPressed_Lambda([this](){ PreviewShader(true); }).OnReleased_Lambda([this](){ EndShaderHold(); })];
    TSharedPtr<SHorizontalBox> Row;
    int32 N=0;
    for (const auto& Style : hcc::shaderStyles)
    {
        if (N++%2==0) { Row=SNew(SHorizontalBox); Controls->AddSlot()[Row.ToSharedRef()]; }
        const auto Selected=Active==Style.id;
        Row->AddSlot().FillWidth(1).Padding(1)[SNew(SButton)
            .ButtonColorAndOpacity(Selected ? FLinearColor(.25f,.77f,.6f) : FLinearColor::White)
            .OnClicked_Lambda([this,Style](){
                auto Render=Session.current().render;
                Render.style=Style.id;
                CommitShader(Render);
                return FReply::Handled();
            })[SNew(STextBlock).AutoWrapText(true).Text(TextOf((Selected ? FString(TEXT("✓ ")) : FString())+Human(Style.label)))]];
    }
    if (Active=="Realistic") return;
    Controls->AddSlot().Padding(2,3)[Button(Active=="NoirInk" ? TEXT("Reset Noir Ink") : TEXT("Reset style"),[this](){
        auto R=Session.current().render;
        std::erase_if(R.tweaks,[&R](const auto& Pair){return Pair.first.first==R.style;});
        if (R.style=="NoirInk") R.colors.clear();
        CommitShader(R);
    })];
    for (const auto& C : hcc::shaderControls)
        if (Active==C.style && !C.family) ShaderControl(C);
    Controls->AddSlot().Padding(2,4)[Button(bShaderAdvanced ? TEXT("Hide overrides") : TEXT("Material overrides"),[this](){
        bShaderAdvanced=!bShaderAdvanced; Rebuild();
    })];
    if (bShaderAdvanced)
        for (const auto& C : hcc::shaderControls)
            if (Active==C.style && C.family) ShaderControl(C);
    if (Active=="NoirInk") AddInk();
}
