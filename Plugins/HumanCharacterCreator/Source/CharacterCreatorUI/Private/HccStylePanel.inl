#include "HccMotionPanel.inl"
// Included inside SHccPanel. Option changes and their dependent resets
// are grouped in one transaction for undo and redo.
void AddStyles(const std::string& Slot)
{
    Controls->AddSlot().Padding(2,5)[Button(TEXT("Remove selection"),[this,Slot](){
        Change(hcc::chooseStyle(Session,Slot,""));
    })];
    if (Slot=="Hair") AddHairNotice();
    if (Slot=="Wings") AddAccessoryMotion(true);
    const auto Selected=[this,Slot](){
        return hcc::findStyle(hcc::styleId(Compare ? Before : Session.current(),Slot))!=nullptr;
    };
    for (const std::string Option : {"Dye","Span","Fold"})
    {
        if (Slot=="Cape" || ((Slot=="Hair")!=(Option=="Dye"))) continue;
        const bool Color=Option=="Dye", Size=Option=="Span";
        Controls->AddSlot().Padding(2,5)[Heading(Color?TEXT("Hair color"):Size?TEXT("Wing size"):TEXT("Wing fold"))];
        TSharedPtr<SHorizontalBox> Row;
        int32 Column=0;
        auto AddOption=[&,this](const std::string& Id,const FString& Title){
            if (Column==0)
            {
                Row=SNew(SHorizontalBox);
                Controls->AddSlot().Padding(2,1)[Row.ToSharedRef()];
            }
            Row->AddSlot().FillWidth(1).Padding(1)[SNew(SButton)
                .Text(TextOf(Title)).HAlign(HAlign_Center)
                .IsEnabled_Lambda(Selected)
                .ButtonColorAndOpacity_Lambda([this,Option,Id](){
                    const auto Value=hcc::styleId(Compare ? Before : Session.current(),Option);
                    return (Value==Id || (Option=="Dye" && Value.empty() && Id=="Chestnut"))
                        ? FLinearColor(.25f,.77f,.6f) : FLinearColor::White;
                })
                .OnClicked_Lambda([this,Option,Id](){
                    Change(hcc::chooseStyle(Session,Option,Id));return FReply::Handled();
                })];
            Column=(Column+1)%(Color?3:5);
        };
        if (Color)
        {
            for (const auto& Choice : hcc::styleChoices)
                if (Option==Choice.slot) AddOption(Choice.code,Human(Choice.code));
        }
        else for (int32 I=Size?50:0;I<=(Size?160:75);I+=5)
        {
            const std::string Value=I==(Size?100:0) ? "" : Option+std::to_string(I);
            AddOption(Value,FString::FromInt(I)+(Size?TEXT("%"):TEXT("°")));
        }
    }
    std::string Group;
    for (const auto& Style : hcc::styles)
    {
        if (Slot!=Style.slot) continue;
        const FString Title=Human(Style.code)+TEXT("    ")+Human(Style.name);
        if (!Filter.IsEmpty() && !Title.Contains(Filter) && !Human(Style.group).Contains(Filter)) continue;
        if (Group!=Style.group)
        {
            Group=Style.group;
            Controls->AddSlot().Padding(2,10,2,4)[Heading(Human(Group))];
        }
        Controls->AddSlot().Padding(2,1)[SNew(SButton)
            .Text(TextOf(Title)).ContentPadding(FMargin(8,5))
            .ButtonColorAndOpacity_Lambda([this,Slot,Id=Style.code](){
                return hcc::styleId(Compare ? Before : Session.current(),Slot)==Id
                    ? FLinearColor(.25f,.77f,.6f) : FLinearColor::White;
            })
            .OnClicked_Lambda([this,Slot,Id=Style.code](){
                Change(hcc::chooseStyle(Session,Slot,Id));return FReply::Handled();
            })];
    }
    if (Group.empty()) Controls->AddSlot().Padding(2,10)[Heading(TEXT("No matching styles"))];
}
