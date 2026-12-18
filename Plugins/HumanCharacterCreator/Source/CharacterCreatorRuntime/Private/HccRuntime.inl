// Included by HccAvatarComponent.cpp. All operations and callbacks run on the game thread.
struct FHccRuntimeState
{
    TStrongObjectPtr<UCustomizableObject> Model;
    TStrongObjectPtr<UCustomizableObjectInstance> Pending, Active;
    TWeakObjectPtr<UGroomComponent> Hair;
    TWeakObjectPtr<UChaosClothComponent> Cape;
    FString Notice;
};

namespace HccRuntime
{
template<class T>
T* Asset(const FString& Directory,const FString& Name)
{
    const FString Package=TEXT("/Game/CharacterLab/")+Directory+TEXT("/")+Name;
    return FPackageName::DoesPackageExist(Package) ? LoadObject<T>(nullptr,*(Package+TEXT(".")+Name)) : nullptr;
}

static FName Channel(std::string_view Part)
{
    if (Part=="Body") return FName(TEXT("Body"));
    if (Part=="Hair") return FName(TEXT("Hair"));
    if (Part=="OutfitA" || Part=="OutfitB" || Part=="OutfitSport") return FName(TEXT("Outfit"));
    return NAME_None;
}

template<class T>
void Remove(TWeakObjectPtr<T>& Component)
{
    if (auto* Live=Component.Get()) Live->DestroyComponent();
    Component.Reset();
}

static void Tuck(USkeletalMeshComponent* Part,const hcc::Appearance& Look)
{
    auto* Mesh=Part->GetSkeletalMeshAsset();
    const auto* Data=Mesh->GetResourceForRendering();
    if (!Data) return;
    const auto& Slots=Mesh->GetMaterials();
    for (int32 L=0; L<Data->LODRenderData.Num(); ++L)
    {
        const auto& Sections=Data->LODRenderData[L].RenderSections;
        for (int32 I=0; I<Sections.Num(); ++I)
        {
            const int32 Index=Sections[I].MaterialIndex;
            if (!Slots.IsValidIndex(Index)) continue;
            const FString Slot=Slots[Index].MaterialSlotName.ToString();
            const bool bShow=hcc::underlayerVisible(Look,TCHAR_TO_UTF8(*Slot));
            if (Part->IsMaterialSectionShown(Index,L)!=bShow)
                Part->ShowMaterialSection(Index,I,bShow,L);
        }
    }
}
}

void UHccAvatarComponent::Generate(const hcc::Request& Job,const TArray<FSoftObjectPath>& Paths)
{
    if (bClosed || Job.token!=ActiveToken) return;
    auto* Model=Runtime->Model.Get();
    if (Queue.waiting() || !Model || !Model->IsCompiled())
    {
        Assemble(Job,Paths,false);
        return;
    }
    auto* Instance=Model->CreateInstance();
    if (!Instance) { Assemble(Job,Paths,false); return; }
    Runtime->Pending.Reset(Instance);
    const auto Names=hcc::visibleParts(Job.appearance);
    for (int32 I=0; I<Paths.Num(); ++I)
    {
        const FName Key=HccRuntime::Channel(Names[I]);
        if (Key.IsNone()) continue;
        auto* Mesh=Cast<USkeletalMesh>(Paths[I].ResolveObject());
        if (!Mesh) { Assemble(Job,Paths,false); return; }
        Instance->SetSkeletalMeshParameterSelectedOption(Key.ToString()+TEXT(" Mesh"),Mesh);
    }
    Status=TEXT("Generating Mutable wardrobe");
    FInstanceUpdateNativeDelegate Done;
    Done.AddWeakLambda(this,[this,Job,Paths](const FUpdateContext& Result){
        if (bClosed || Job.token!=ActiveToken) return;
        const bool bOk=Result.UpdateResult==EUpdateResult::Success || Result.UpdateResult==EUpdateResult::Warning;
        Assemble(Job,Paths,bOk && Result.Instance.Get()==Runtime->Pending.Get());
    });
    Instance->UpdateSkeletalMeshAsyncResult(MoveTemp(Done),true,true);
}

FString UHccAvatarComponent::ReadyMessage() const
{
    FString Message=bShaderFallback ? TEXT("Shader parent missing / rebuild with ImportLab") : TEXT("Ready");
    if (Runtime) Message+=Runtime->Notice;
    return Message;
}

void UHccAvatarComponent::ApplyRuntime(const hcc::Appearance& Look)
{
    using namespace HccRuntime;
    if (!Runtime || !GetBody()) return;
    auto& Live=*Runtime;
    Live.Notice.Reset();
    const auto Enabled=[&](const char* Id) { return hcc::studioValue(Look.render,Id)!=0; };
    if (Enabled("Mutable"))
        Live.Notice+=Live.Active.Get() ? TEXT(" / Mutable") : TEXT(" / Mutable unavailable, using source meshes");

    USkeletalMeshComponent* SourceCape=nullptr;
    const auto Names=hcc::visibleParts(Look);
    for (int32 I=1; I<Parts.Num(); ++I)
    {
        if (Names[I]=="DawnCape" || Names[I]=="ObsidianCape") SourceCape=Parts[I].Get();
        if (Names[I].starts_with("Outfit")) Tuck(Parts[I].Get(),Look);
    }
    auto* Body=GetBody();
    if (Live.Cape.IsValid() && (!SourceCape || !Enabled("Cloth") || Live.Cape->GetAttachParent()!=Body))
        Remove(Live.Cape);
    if (SourceCape && Enabled("Cloth"))
    {
        if (!Live.Cape.IsValid())
        {
            const FString Name=TEXT("CA_")+Label(Look.profile)+
                (hcc::styleId(Look,"Cape")=="ObsidianCape" ? TEXT("ObsidianCape") : TEXT("Cape"));
            auto* Cloth=Asset<UChaosClothAssetBase>(TEXT("Rigging"),Name);
            if (Cloth && Cloth->GetResourceForRendering() && Cloth->GetResourceForRendering()->LODRenderData.Num()>0)
            {
                auto* Component=NewObject<UChaosClothComponent>(GetOwner(),NAME_None,RF_Transient);
                Component->SetupAttachment(Body);
                Component->SetAsset(Cloth);
                Component->SetEnableSimulation(true);
                Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
                Component->RegisterComponent();
                Component->ForceNextUpdateTeleportAndReset();
                Live.Cape=Component;
            }
        }
        if (auto* Cape=Live.Cape.Get())
        {
            // Preserve the skin, finish and stylized overrides by matching slot names.
            const auto& Mats=Cape->GetAsset()->GetMaterials();
            for (int32 I=0; I<Mats.Num(); ++I)
            {
                // Chaos imports the material asset name (M_DawnEdge) whereas
                // the fitted skeletal mesh retains its FBX slot (DawnEdge).
                const FName Slot=Mats[I].MaterialSlotName;
                int32 Original=SourceCape->GetMaterialIndex(Slot);
                if (Original==INDEX_NONE)
                {
                    FString Name=Slot.ToString();
                    if (Name.RemoveFromStart(TEXT("M_")))
                        Original=SourceCape->GetMaterialIndex(FName(*Name));
                }
                if (Original!=INDEX_NONE) Cape->SetMaterial(I,SourceCape->GetMaterial(Original));
            }
            Live.Notice+=TEXT(" / Chaos");
        }
        else Live.Notice+=TEXT(" / Using fitted cape");
    }
    if (SourceCape) SourceCape->SetVisibility(!Live.Cape.IsValid());
    if (Enabled("Cloth") && !SourceCape) Live.Notice+=TEXT(" / Chaos requires Dawn or Obsidian cape");

    const auto Cut=hcc::styleId(Look,"Hair");
    const auto* Style=hcc::findStyle(Cut);
    UProceduralMeshComponent* Mount=nullptr;
    FString Code;
    if (Enabled("Strands") && Style && !hcc::hairCovered(Look))
    {
        Code=UTF8_TO_TCHAR(Style->code);
        Mount=StylePieces.FindRef(Code+TEXT(".0")).Get();
    }
    if (Live.Hair.IsValid() && (!Mount || Live.Hair->GetAttachParent()!=Mount)) Remove(Live.Hair);
    if (Mount && !Live.Hair.IsValid())
    {
        const FString Name=TEXT("GR_")+Code.Replace(TEXT("-"),TEXT("_"));
        auto* Groom=Asset<UGroomAsset>(TEXT("Grooms"),Name);
        auto* Material=Asset<UMaterialInterface>(TEXT("Grooms"),TEXT("M_StrandDye"));
        if (Groom && Material)
        {
            auto* Component=NewObject<UGroomComponent>(GetOwner(),NAME_None,RF_Transient);
            Component->SetupAttachment(Mount);
            Component->SetGroomAsset(Groom);
            Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Component->RegisterComponent();
            Component->SetHairWidth(.018f);
            Component->CreateDynamicMaterialInstance(0,Material);
            Live.Hair=Component;
        }
    }
    if (auto* Hair=Live.Hair.Get())
    {
        const unsigned RGB=hcc::styleValue(Look,"Dye",0x6c4030u);
        if (auto* MID=Cast<UMaterialInstanceDynamic>(Hair->GetMaterial(0)))
            MID->SetVectorParameterValue(TEXT("StyleTint"),FLinearColor::FromSRGBColor(
                FColor(uint8(RGB>>16),uint8(RGB>>8),uint8(RGB),255)));
        Live.Notice+=TEXT(" / Groom");
    }
    else if (Mount) Live.Notice+=TEXT(" / Using mesh hair");
}

void UHccAvatarComponent::ReleaseRuntime()
{
    if (!Runtime) return;
    HccRuntime::Remove(Runtime->Hair);
    HccRuntime::Remove(Runtime->Cape);
    Runtime.Reset();
}
