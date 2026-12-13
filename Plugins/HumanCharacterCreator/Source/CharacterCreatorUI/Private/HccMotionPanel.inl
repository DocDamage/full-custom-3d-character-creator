// These settings belong to the current preview, separate from the look.
struct FAccessoryOptions
{
    FString Mode=TEXT("Auto");
    float Speed=1.f;
    float Amount=1.f;
};
FAccessoryOptions WingOptions, TailOptions;

FAccessoryOptions& PlaybackOptions(bool bWing)
{
    return bWing ? WingOptions : TailOptions;
}

void UpdateAccessoryPlayback(bool bWing)
{
    if (!Avatar.IsValid()) return;
    const auto& Values=PlaybackOptions(bWing);
    Avatar->SetAccessoryPlayback(bWing,FName(*Values.Mode),Values.Speed,Values.Amount);
}

void AddAccessoryMotion(bool bWing)
{
    Controls->AddSlot().Padding(2,6)[Heading(bWing ? TEXT("Wing motion") : TEXT("Tail motion"))];
    auto Row=SNew(SHorizontalBox);
    Controls->AddSlot().Padding(2,1)[Row];
    const TCHAR* Names[]={TEXT("Auto"),TEXT("Still"),bWing?TEXT("Glide"):TEXT("Sway"),
        bWing?TEXT("Flap"):TEXT("Wag"),bWing?TEXT("Flutter"):TEXT("Swim")};
    for (const TCHAR* Name : Names)
    {
        const FString Option(Name);
        Row->AddSlot().FillWidth(1.f).Padding(1)[SNew(SButton)
            .Text(TextOf(Option)).HAlign(HAlign_Center).ContentPadding(FMargin(1,5))
            .ButtonColorAndOpacity_Lambda([this,bWing,Option](){
                return PlaybackOptions(bWing).Mode==Option ? FLinearColor(.25f,.77f,.60f) : FLinearColor::White;
            })
            .OnClicked_Lambda([this,bWing,Option](){
                PlaybackOptions(bWing).Mode=Option;
                UpdateAccessoryPlayback(bWing);
                return FReply::Handled();
            })];
    }
    for (bool bSpeed : {true,false})
    {
        Controls->AddSlot().Padding(2,3)[SNew(STextBlock)
            .Text_Lambda([this,bWing,bSpeed](){
                const auto& Setting=PlaybackOptions(bWing);
                const float Number=bSpeed ? Setting.Speed : Setting.Amount;
                return TextOf(FString::Printf(TEXT("%s  %d%%"),bSpeed ? TEXT("Speed") : TEXT("Amount"),
                    FMath::RoundToInt(100.f*Number)));
            })];
        Controls->AddSlot().Padding(2,3)[SNew(SSlider)
            .MinValue(bSpeed?.25f:0.f).MaxValue(bSpeed?2.f:1.5f).StepSize(.05f)
            .Value_Lambda([this,bWing,bSpeed](){
                const auto& Setting=PlaybackOptions(bWing);
                return bSpeed ? Setting.Speed : Setting.Amount;
            })
            .OnValueChanged_Lambda([this,bWing,bSpeed](float Value){
                auto& Setting=PlaybackOptions(bWing);
                (bSpeed ? Setting.Speed : Setting.Amount)=FMath::RoundToFloat(Value*20.f)*.05f;
                UpdateAccessoryPlayback(bWing);
            })];
    }
}
