// Included in SHccPanel. The catalog is immutable. Selection is read from the
// current look so preset loads, undo, redo and compare all update the same UI.
std::string VaultSlot, ExpandedSuit;

bool VaultIsSelected(const std::string& Slot, const std::string& Code) const
{
    const auto& Look=Compare ? Before : Session.current();
    if (Slot!="Suit") return hcc::styleId(Look,Slot)==Code;
    for (int32 I=1; I<=9; ++I)
    {
        const auto Number=std::to_string(I);
        if (hcc::styleId(Look,"Layer"+Number)!=Code+"."+Number) return false;
    }
    return true;
}

TSharedRef<SWidget> VaultToggle(const std::string& Slot, const std::string& Code, const FString& Label)
{
    return SNew(SCheckBox)
        .IsChecked_Lambda([this,Slot,Code](){
            return VaultIsSelected(Slot,Code) ? ECheckBoxState::Checked : ECheckBoxState::Unchecked;
        })
        .OnCheckStateChanged_Lambda([this,Slot,Code](ECheckBoxState State){
            Change(hcc::chooseVault(Session,Slot,State==ECheckBoxState::Checked ? Code : std::string{}));
        })
        [SNew(STextBlock).AutoWrapText(true).Text(TextOf(Label))];
}

void AddVaultGear()
{
    // Use catalog order so newly added accessory slots are selectable too.
    std::vector<std::string> Slots{""};
    for (const auto& Item : hcc::vaultAccessories)
        if (std::find(Slots.begin(),Slots.end(),Item.slot)==Slots.end()) Slots.emplace_back(Item.slot);
    TSharedPtr<SHorizontalBox> Row;
    int32 Column=0;
    for (const auto& Slot : Slots)
    {
        if (Column++%3==0)
        {
            Row=SNew(SHorizontalBox);
            Controls->AddSlot().Padding(1)[Row.ToSharedRef()];
        }
        const FString Label=Slot.empty() ? FString(TEXT("All")) : ControlLabel(Slot);
        Row->AddSlot().FillWidth(1).Padding(1)[SNew(SButton)
            .Text(TextOf(Label)).HAlign(HAlign_Center).ContentPadding(FMargin(2,6))
            .IsEnabled(VaultSlot!=Slot)
            .OnClicked_Lambda([this,Slot](){
                VaultSlot=Slot;
                Rebuild();
                return FReply::Handled();
            })];
    }
    Controls->AddSlot().Padding(2,8)[SNew(STextBlock).AutoWrapText(true)
        .Text(TextOf(TEXT("Select one item per slot. Uncheck an item to remove it.")))];
    if (!VaultSlot.empty())
    {
        const auto Slot=VaultSlot;
        Controls->AddSlot().Padding(2,2)[SNew(SButton)
            .Text_Lambda([this,Slot](){
                const auto Id=hcc::styleId(Compare ? Before : Session.current(),Slot);
                return TextOf(Id.empty() ? FString(TEXT("Nothing equipped")) :
                    TEXT("Remove  /  ")+Human(std::string(Id)));
            })
            .HAlign(HAlign_Center)
            .IsEnabled_Lambda([this,Slot](){return !hcc::styleId(Session.current(),Slot).empty();})
            .OnClicked_Lambda([this,Slot](){
                Change(hcc::chooseVault(Session,Slot,""));
                return FReply::Handled();
            })];
    }
    if (VaultSlot=="Tail" || VaultSlot.empty()) AddAccessoryMotion(false);
    std::string Group;
    for (const auto& Item : hcc::vaultAccessories)
    {
        if (!VaultSlot.empty() && VaultSlot!=Item.slot) continue;
        const FString Label=Human(Item.code)+TEXT("   ")+Human(Item.name);
        const FString Category=ControlLabel(Item.slot);
        if (!Filter.IsEmpty() && !Label.Contains(Filter) && !Human(Item.group).Contains(Filter) &&
            !Category.Contains(Filter)) continue;
        if (Group!=Item.group)
        {
            Group=Item.group;
            Controls->AddSlot().Padding(2,10,2,4)[SNew(STextBlock).AutoWrapText(true)
                .Font(FCoreStyle::GetDefaultFontStyle("Bold",12))
                .ColorAndOpacity(FLinearColor(.64f,.90f,.83f)).Text(TextOf(Human(Group)))];
        }
        const FString Caption=VaultSlot.empty() ? Label+TEXT("  /  ")+Category : Label;
        Controls->AddSlot().Padding(2,5)[VaultToggle(Item.slot,Item.code,Caption)];
    }
    if (Group.empty()) Controls->AddSlot().Padding(2,10)[Heading(TEXT("No matching gear"))];
}

void AddVaultSuits()
{
    Controls->AddSlot().Padding(2,4)[SNew(STextBlock).AutoWrapText(true)
        .Text(TextOf(TEXT("Choose a suit to replace all nine layers. Open Pieces to mix sets or uncheck a piece to remove it.")))];
    Controls->AddSlot().Padding(2,5)[Button(TEXT("Remove all nine layers"),[this](){
        Change(hcc::chooseVault(Session,"Suit",""));
    })];
    std::string Group;
    for (const auto& Suit : hcc::vaultSuits)
    {
        if (Suit.profile[0] && DisplayProfile!=Suit.profile) continue;
        const std::string Code=Suit.code;
        const FString Label=Human(Code)+TEXT("   ")+Human(Suit.name);
        const bool Match=Filter.IsEmpty() || Label.Contains(Filter) || Human(Suit.group).Contains(Filter);
        auto PieceList=SNew(SVerticalBox);
        bool Found=false;
        for (int32 I=0; I<9; ++I)
        {
            const auto Number=std::to_string(I+1);
            const auto Id=Code+"."+Number;
            const FString Caption=Human(Number)+TEXT("   ")+Human(Suit.pieces[I]);
            if (!Match && !Caption.Contains(Filter) && !Human(Id).Contains(Filter)) continue;
            Found=true;
            PieceList->AddSlot().AutoHeight().Padding(18,4,2,4)[VaultToggle("Layer"+Number,Id,Caption)];
        }
        if (!Found) continue;
        if (Group!=Suit.group)
        {
            Group=Suit.group;
            Controls->AddSlot().Padding(2,10,2,4)[Heading(Human(Group))];
        }
        auto Row=SNew(SHorizontalBox);
        Row->AddSlot().FillWidth(1).Padding(2).VAlign(VAlign_Center)[SNew(SButton)
            .ContentPadding(FMargin(7,6))
            .ButtonColorAndOpacity_Lambda([this,Code](){
                return VaultIsSelected("Suit",Code) ? FLinearColor(.25f,.77f,.6f) : FLinearColor::White;
            })
            .OnClicked_Lambda([this,Code](){
                Change(hcc::chooseVault(Session,"Suit",Code));
                return FReply::Handled();
            })
            [SNew(STextBlock).AutoWrapText(true).Text(TextOf(Label))]];
        if (Match)
        {
            Row->AddSlot().AutoWidth().Padding(2).VAlign(VAlign_Center)[SNew(SButton)
                .ContentPadding(FMargin(6,6))
                .Text_Lambda([this,Code](){return TextOf(ExpandedSuit==Code?TEXT("Hide"):TEXT("Pieces"));})
                .OnClicked_Lambda([this,Code](){
                    ExpandedSuit=ExpandedSuit==Code ? std::string{} : Code;
                    return FReply::Handled();
                })];
        }
        Controls->AddSlot().Padding(0,2)[Row];
        Controls->AddSlot()[SNew(SBox)
            .Visibility_Lambda([this,Code,Match](){
                return !Match || ExpandedSuit==Code ? EVisibility::Visible : EVisibility::Collapsed;
            })
            [PieceList]];
    }
    if (Group.empty()) Controls->AddSlot().Padding(2,10)[Heading(TEXT("No matching suits"))];
}
