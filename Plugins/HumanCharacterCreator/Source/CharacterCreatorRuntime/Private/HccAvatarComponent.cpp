#include "HccAvatarComponent.h"
#include "HccFabPreview.h"
#include "Animation/MorphTarget.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/AssetManager.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StreamableManager.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ChaosClothAsset/ClothAssetBase.h"
#include "ChaosClothAsset/ClothComponent.h"
#include "GroomComponent.h"
#include "MuCO/CustomizableObject.h"
#include "MuCO/CustomizableObjectInstance.h"
#include "Misc/PackageName.h"
#include "ProceduralMeshComponent.h"
#include "Rendering/SkeletalMeshRenderData.h"
#include "UObject/StrongObjectPtr.h"

namespace
{
FString Label(const std::string& Id) { return FString(UTF8_TO_TCHAR(Id.c_str())); }
}

#include "HccRuntime.inl"

UHccAvatarComponent::UHccAvatarComponent()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.bStartWithTickEnabled = false;
    PrimaryComponentTick.TickGroup = TG_PostUpdateWork;
}

USkeletalMeshComponent* UHccAvatarComponent::GetBody() const
{
    return Parts.Num() ? Parts[0].Get() : nullptr;
}

FString UHccAvatarComponent::MeshPath(const std::string& Profile, const std::string& Part)
{
    const FString Name = TEXT("SK_") + Label(Profile) + (Part == "Body" ? FString() : TEXT("_") + Label(Part));
    return TEXT("/HumanCharacterCreator/Characters/") + Label(Profile) + TEXT("/") + Name + TEXT(".") + Name;
}

FName UHccAvatarComponent::ResolveMorph(USkeletalMesh* Mesh, const std::string& Id)
{
    // Reject ambiguous suffixes. FBX importers may prepend the blend-shape node.
    const FString Target = Label(Id);
    FName Match = NAME_None;
    if (Mesh)
    {
        for (const UMorphTarget* Morph : Mesh->GetMorphTargets())
        {
            if (!Morph) continue;
            const FString Name = Morph->GetName();
            if (Name == Target || Name.EndsWith(TEXT("_") + Target))
            {
                if (!Match.IsNone()) return NAME_None;
                Match = Morph->GetFName();
            }
        }
    }
    return Match;
}

FString UHccAvatarComponent::CheckMesh(USkeletalMesh* Mesh, const std::string& Part)
{
    if (!Mesh || !Mesh->GetSkeleton() || Mesh->GetLODNum() == 0) return TEXT("Missing mesh, LOD or skeleton");
    const bool bBody = Part == "Body";
    if (!bBody && Part!="OutfitSport" && Part!="OutfitA" && Part!="OutfitB" && Part!="Hair")
    {
        // A helm, boot and cape occupy different regions. The editor checks
        // every local target declared by each exported part at import time.
        if (Mesh->GetMaterials().IsEmpty()) return TEXT("Missing armor sections");
        for (const auto& Style : hcc::armorSets)
        {
            if (!Part.starts_with(Style.id)) continue;
            const auto Prefix=Label(Style.id);
            for (const auto& Entry : Mesh->GetMaterials())
                if (!Entry.MaterialSlotName.ToString().StartsWith(Prefix,ESearchCase::CaseSensitive))
                    return TEXT("Unexpected armor section ") + Entry.MaterialSlotName.ToString();
            for (const auto& Binding : Style.parts)
            {
                if (Part != Binding.item) continue;
                const std::string Fit(Binding.fit);
                if (ResolveMorph(Mesh,Fit).IsNone() || ResolveMorph(Mesh,Fit+"Small").IsNone())
                    return TEXT("Missing armor fit pair ") + Label(Fit);
                return {};
            }
        }
        return TEXT("Unknown armor part");
    }
    if (bBody)
    {
        TSet<FName> Slots;
        for (const auto& M : Mesh->GetMaterials()) Slots.Add(M.MaterialSlotName);
        for (const TCHAR* Id : {TEXT("Skin"),TEXT("SkinCovered"),TEXT("Eyes"),TEXT("BaseKnit"),TEXT("BaseBinding")})
            if (!Slots.Contains(FName(Id))) return FString(TEXT("Missing section ")) + Id;
        for (const auto& Id : hcc::expressions())
            if (ResolveMorph(Mesh,Id).IsNone()) return TEXT("Missing expression ") + Label(Id);
        for (const auto& Entry : hcc::starter().controls)
            if (!Entry.second.material && Entry.second.group != "Body" && ResolveMorph(Mesh,Entry.first).IsNone())
                return TEXT("Missing face morph ") + Label(Entry.first);
    }
    if (Part=="OutfitSport")
    {
        TSet<FName> Slots;
        for (const auto& M : Mesh->GetMaterials()) Slots.Add(M.MaterialSlotName);
        for (const TCHAR* Id : {TEXT("SportShorts"),TEXT("SportTank"),TEXT("SportBand"),TEXT("SportPiping")})
            if (!Slots.Contains(FName(Id))) return FString(TEXT("Missing activewear section ")) + Id;
    }
    // All starter outfits cover the chest and rear. Require all regional fit keys so an
    // older garment cannot silently stay still while the body changes.
    for (const auto& Binding : hcc::bodyControls)
    {
        if (!*Binding.negative || Part == "Hair") continue;
        const std::string_view IdView(Binding.id);
        if (!bBody && IdView!="BodyMass" && !IdView.starts_with("Breast") && !IdView.starts_with("Glute")) continue;
        for (const char* Id : {Binding.negative,Binding.positive})
            if (ResolveMorph(Mesh,Id).IsNone()) return TEXT("Missing fit morph ") + Label(Id);
    }
    return {};
}

bool UHccAvatarComponent::ApplyPresetText(const FString& Text)
{
    if (Text.Len() > static_cast<int32>(hcc::MaxPresetBytes)) { Status = TEXT("Preset too large"); return false; }
    const FTCHARToUTF8 Bytes(*Text, Text.Len());
    hcc::Appearance Candidate;
    const auto Error = hcc::decodeStarter(std::string_view(Bytes.Get(),Bytes.Length()),Candidate);
    if (!Error.empty()) { Status = Label(Error); return false; }
    return RequestLook(Candidate);
}

bool UHccAvatarComponent::IsReadyFor(const hcc::Appearance& Look) const
{
    return !bClosed && !IsBuilding() && GetBody() && Shown == Look;
}

bool UHccAvatarComponent::RequestLook(const hcc::Appearance& Look)
{
    check(IsInGameThread());
    if (bClosed || !IsRegistered() || !GetOwner()) return false;
    const auto Error = hcc::validate(hcc::starter(), Look);
    if (!Error.empty()) { Status = Label(Error); return false; }
    const auto SameGeometry=[&Look](const hcc::Appearance& A) {
        return A.profile==Look.profile && A.equipment==Look.equipment &&
               hcc::studioValue(A.render,"Mutable")==hcc::studioValue(Look.render,"Mutable") &&
               hcc::studioValue(A.render,"LayerGap")==hcc::studioValue(Look.render,"LayerGap") &&
               A.morphs==Look.morphs && A.materials==Look.materials;
    };
    if (LoadingLook && !Queue.waiting() && SameGeometry(*LoadingLook))
    {
        // Update the single in-flight request. Its callback consumes the latest
        // validated shader without scheduling a second load of the same parts.
        LoadingLook=Look;
        return true;
    }
    const bool bPreviewChanged=HccFab::ShowRosette(this)!=StylePieces.Contains(TEXT("Rosette.0")) ||
        HccFab::Choice(this,false)!=HccFab::Choice(GetBody(),false) ||
        HccFab::Choice(this,true)!=HccFab::Choice(GetBody(),true);
    if (GetBody() && !IsBuilding() && SameGeometry(Shown) && !bPreviewChanged)
    {
        if (Look.equipment.contains("Pouch"))
        {
            for (const auto& Spec : hcc::studioControls)
            {
                if (!std::string_view(Spec.key).starts_with("Pouch") ||
                    hcc::studioValue(Look.render,Spec.key)==hcc::studioValue(Shown.render,Spec.key)) continue;
                const auto ErrorMessage=PrepareStyles(Look,GetBody()->GetSkeletalMeshAsset());
                if (!ErrorMessage.IsEmpty()) { Status=ErrorMessage; return false; }
                ApplyStyles(Look,hcc::starterPose(Look));
                break;
            }
        }
        ApplyShader(Look);
        ApplyRuntime(Look);
        Shown=Look;
        Status=ReadyMessage();
        return true;
    }
    if (GetBody() && !IsBuilding() && Shown.profile == Look.profile &&
        hcc::studioValue(Shown.render,"Mutable")==hcc::studioValue(Look.render,"Mutable") &&
        (Shown.equipment == Look.equipment || hcc::visibleParts(Shown) == hcc::visibleParts(Look)))
    {
        const FString StyleError = PrepareStyles(Look,GetBody()->GetSkeletalMeshAsset());
        if (!StyleError.IsEmpty()) { Status = StyleError; return false; }
        const FString SuitError = PrepareSuit(Look,GetBody()->GetSkeletalMeshAsset());
        if (!SuitError.IsEmpty()) { Status = SuitError; return false; }
        if (hcc::armorFinish(Shown)!=hcc::armorFinish(Look)) ApplyFinish(Look);
        ApplyValues(Look);
        Status = ReadyMessage();
        return true;
    }
    const auto Queued = Queue.submit(hcc::starter(), Look, 0);
    if (!Queued.empty()) { Status = Label(Queued); return false; }
    Status = TEXT("Loading ") + Label(Look.profile);
    Next();
    return true;
}

void UHccAvatarComponent::Next()
{
    if (bClosed || ActiveToken) return;
    auto Job = Queue.start();
    if (!Job) return;
    ActiveToken = Job->token;
    LoadingLook=Job->appearance;
    TArray<FSoftObjectPath> Paths;
    for (const auto& Id : hcc::visibleParts(Job->appearance))
        Paths.Emplace(MeshPath(Job->appearance.profile,Id));
    auto Done = FStreamableDelegate::CreateWeakLambda(this,[this, Task = *Job, Paths]() {
        Loaded(Task,Paths);
    });
    auto Handle = UAssetManager::GetStreamableManager().RequestAsyncLoad(Paths,MoveTemp(Done));
    if (ActiveToken != Job->token) return;
    PendingLoad = MoveTemp(Handle);
    if (!PendingLoad) Loaded(*Job,Paths);
}

void UHccAvatarComponent::Loaded(const hcc::Request& Job, const TArray<FSoftObjectPath>& Paths)
{
    if (bClosed || Job.token!=ActiveToken) return;
    if (!Runtime) Runtime=MakeShared<FHccRuntimeState>();
    if (Queue.waiting() || !hcc::studioValue(Job.appearance.render,"Mutable"))
    {
        Assemble(Job,Paths,false);
        return;
    }
    const FString Id=TEXT("CO_")+Label(Job.appearance.profile);
    auto* Model=HccRuntime::Asset<UCustomizableObject>(TEXT("Rigging"),Id);
    Runtime->Model.Reset(Model);
#if WITH_EDITOR
    if (Model && !Model->IsCompiled())
    {
        Status=TEXT("Compiling Mutable wardrobe");
        FCompileParams Options;
        Options.bSkipIfCompiled=true;
        Options.CallbackNative.BindWeakLambda(this,[this,Job,Paths](const FCompileCallbackParams&){
            Generate(Job,Paths);
        });
        Model->Compile(Options);
        return;
    }
#endif
    Generate(Job,Paths);
}

void UHccAvatarComponent::Assemble(const hcc::Request& Job,const TArray<FSoftObjectPath>& Paths,bool bGenerated)
{
    check(IsInGameThread());
    if (bClosed || Job.token != ActiveToken) return;
    const auto Look=LoadingLook ? *LoadingLook : Job.appearance;
    LoadingLook.reset();
    const auto Names = hcc::visibleParts(Look);
    TArray<USkeletalMesh*> Assets;
    FString Error;
    for (int32 I = 0; I < Paths.Num(); ++I)
    {
        auto* Mesh = Cast<USkeletalMesh>(Paths[I].ResolveObject());
        Error = CheckMesh(Mesh,Names[I]);
        if (Error.IsEmpty() && I && Mesh->GetSkeleton() != Assets[0]->GetSkeleton())
            Error = TEXT("Piece uses another skeleton");
        if (!Error.IsEmpty()) { Error += TEXT("  |  ") + Paths[I].GetAssetName(); break; }
        Assets.Add(Mesh);
    }
    if (bGenerated && Error.IsEmpty())
    {
        // Commit all generated core parts together. A graph that drops the
        // skeleton, fit morphs or material sections falls back as a unit.
        auto Candidate=Assets;
        for (int32 I=0; I<Assets.Num(); ++I)
        {
            const FName Key=HccRuntime::Channel(Names[I]);
            if (Key.IsNone()) continue;
            auto* Mesh=Runtime->Pending->GetSkeletalMeshComponentSkeletalMesh(Key);
            if (!CheckMesh(Mesh,Names[I]).IsEmpty() || Mesh->GetSkeleton()!=Assets[0]->GetSkeleton() ||
                Mesh->GetMaterials().Num()!=Assets[I]->GetMaterials().Num())
            {
                bGenerated=false;
                break;
            }
            Candidate[I]=Mesh;
        }
        if (bGenerated) Assets=MoveTemp(Candidate);
    }
    // A failed attachment cannot displace the last good preview. Superseded
    // requests never need to read or build their procedural components.
    if (Error.IsEmpty() && !Queue.waiting())
        Error = PrepareStyles(Look,Assets.IsEmpty() ? nullptr : Assets[0]);
    if (Error.IsEmpty() && !Queue.waiting())
        Error = PrepareSuit(Look,Assets.IsEmpty() ? nullptr : Assets[0]);
    const hcc::Completion Result = Queue.finish(Job.token,Error.IsEmpty());
    if (Result == hcc::Completion::Commit)
    {
        TArray<TObjectPtr<USkeletalMeshComponent>> NewParts;
        for (USkeletalMesh* Mesh : Assets)
        {
            auto* Part = NewObject<USkeletalMeshComponent>(GetOwner());
            Part->SetupAttachment(this);
            Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Part->SetVisibility(false);
            Part->SetSkeletalMesh(Mesh);
            // Length edits can extend well beyond the neutral skeleton.
            Part->SetBoundsScale(4.5f);
            Part->RegisterComponent();
            // This parent's optional tick reads the finished skeleton late
            // in the frame. Do not make the skeleton wait for its parent.
            Part->RemoveTickPrerequisiteComponent(this);
            if (NewParts.Num()) Part->SetLeaderPoseComponent(NewParts[0].Get());
            NewParts.Add(Part);
        }
        Swap(NewParts,Parts);
        Runtime->Active.Reset(bGenerated ? Runtime->Pending.Get() : nullptr);
        MorphNames.clear();
        for (const FName Slot : {FName(TEXT("Skin")),FName(TEXT("SkinCovered")),FName(TEXT("BaseKnit")),FName(TEXT("BaseBinding"))})
        {
            const int32 Index = GetBody()->GetMaterialIndex(Slot);
            if (Index != INDEX_NONE) GetBody()->CreateDynamicMaterialInstance(Index);
        }
        ResolveShaderBasis(Look.profile=="Male");
        ApplyFinish(Look);
        for (auto& Part : Parts) Part->SetVisibility(true);
        ApplyValues(Look);
        for (auto& Old : NewParts) if (IsValid(Old.Get())) Old->DestroyComponent();
        Status = ReadyMessage();
    }
    else if (Result == hcc::Completion::Failed) Status = Error;
    Runtime->Pending.Reset();
    Runtime->Model.Reset();
    ActiveToken = 0;
    PendingLoad.Reset();
    if (Result == hcc::Completion::Commit || Result == hcc::Completion::Failed)
        OnSettled.Broadcast(Result == hcc::Completion::Commit);
    Next();
}

void UHccAvatarComponent::ApplyFinish(const hcc::Appearance& Look)
{
    // Change only this avatar's material instances. Switching finish leaves
    // the existing animation, meshes and body pose intact.
    const auto Names = hcc::visibleParts(Look);
    const auto Finish = hcc::armorFinish(Look);
    for (int32 I = 1; I < Parts.Num(); ++I)
    {
        auto* Part = Parts[I].Get();
        if (Names[I]=="OutfitB")
        {
            // A different chest mesh causes a fresh assembly. The new layer
            // starts at the original base color whenever no tint is supplied.
            for (const char* Slot : {"TrailLeather","TrailTwill","TrailBoots"})
            {
                const auto Tint=hcc::trailTint(Look,Slot);
                if (!Tint) continue;
                const int32 Index=Part->GetMaterialIndex(FName(UTF8_TO_TCHAR(Slot)));
                if (Index==INDEX_NONE) continue;
                auto* MID=Cast<UMaterialInstanceDynamic>(Part->GetMaterial(Index));
                if (!MID) MID=Part->CreateDynamicMaterialInstance(Index);
                if (MID) MID->SetVectorParameterValue(TEXT("TrailTint"),
                    FLinearColor((*Tint)[0],(*Tint)[1],(*Tint)[2]));
            }
        }
        if (!Names[I].starts_with("Dawn")) continue;
        for (int32 Index = 0; Index < Part->GetNumMaterials(); ++Index)
        {
            auto* MID = Cast<UMaterialInstanceDynamic>(Part->GetMaterial(Index));
            if (!MID) MID = Part->CreateDynamicMaterialInstance(Index);
            if (MID)
                for (const char* Name : hcc::armorFinishes)
                    MID->SetScalarParameterValue(FName(UTF8_TO_TCHAR(Name)), Finish==Name ? 1.f : 0.f);
        }
    }
}

void UHccAvatarComponent::ApplyValues(const hcc::Appearance& Look)
{
    const auto Pose = hcc::starterPose(Look);
    PreviewFrame = Pose.frame;
    ExpressionScale = Pose.expressionScale;
    // All meshes are siblings under this component. Apply the absolute scale
    // exactly once to each, preserving the host actor's own transform.
    for (auto& Part : Parts) Part->SetRelativeScale3D(FVector(Pose.scale));
    for (const auto& M : Pose.weights)
    {
        auto& Names = MorphNames[M.first];
        if (Names.IsEmpty())
        {
            Names.Reserve(Parts.Num());
            for (const auto& Part : Parts)
                Names.Add(ResolveMorph(Part->GetSkeletalMeshAsset(),M.first));
        }
        for (int32 I = 0; I < Parts.Num(); ++I)
            if (!Names[I].IsNone()) Parts[I]->SetMorphTarget(Names[I],M.second);
    }
    for (auto& Pair : Face)
    {
        const auto Id = ResolveMorph(GetBody()->GetSkeletalMeshAsset(),TCHAR_TO_UTF8(*Pair.Key.ToString()));
        if (!Id.IsNone()) GetBody()->SetMorphTarget(Id,Pair.Value*ExpressionScale);
    }
    const auto Tint = hcc::skinTint(Look);
    const auto Layers = hcc::bodyLayers(Look);
    for (const FName Slot : {FName(TEXT("Skin")),FName(TEXT("SkinCovered")),FName(TEXT("BaseKnit")),FName(TEXT("BaseBinding"))})
    {
        if (auto* MID = Cast<UMaterialInstanceDynamic>(GetBody()->GetMaterial(GetBody()->GetMaterialIndex(Slot))))
        {
            if (Slot == FName(TEXT("Skin")) || Slot == FName(TEXT("SkinCovered")))
                MID->SetVectorParameterValue(TEXT("SkinTint"),FLinearColor(Tint[0],Tint[1],Tint[2]));
            if (Slot != FName(TEXT("Skin")))
            {
                const bool bRegionVisible = Slot == FName(TEXT("SkinCovered")) ? Layers.coveredSkin : Layers.baseGarments;
                MID->SetScalarParameterValue(TEXT("VisibleRegion"),bRegionVisible ? 1.f : 0.f);
            }
        }
    }
    ApplyStyles(Look,Pose);
    ApplySuit(Pose,hcc::studioValue(Look.render,"LayerGap"));
    ApplyShader(Look);
    ApplyRuntime(Look);
    Shown = Look;
}

bool UHccAvatarComponent::SetExpression(FName Channel, float Strength)
{
    const std::string Id = TCHAR_TO_UTF8(*Channel.ToString());
    if (!FMath::IsFinite(Strength) || Strength < 0 || Strength > 1 || !hcc::expressions().contains(Id)) return false;
    Face.Add(Channel,Strength);
    if (GetBody()) GetBody()->SetMorphTarget(ResolveMorph(GetBody()->GetSkeletalMeshAsset(),Id),Strength*ExpressionScale);
    return true;
}

void UHccAvatarComponent::Shutdown()
{
    if (bClosed) return;
    bClosed = true;
    Queue.cancel();
    LoadingLook.reset();
    ShaderParents.Reset();
    ActiveToken = 0;
    if (PendingLoad) PendingLoad->CancelHandle();
    PendingLoad.Reset();
    ReleaseRuntime();
    ReleaseSuit();
    ReleaseStyles();
    for (auto& Part : Parts) if (IsValid(Part.Get())) Part->DestroyComponent();
    Parts.Reset();
    MorphNames.clear();
    OnSettled.Clear();
}

void UHccAvatarComponent::EndPlay(const EEndPlayReason::Type Reason)
{
    Shutdown();
    Super::EndPlay(Reason);
}

void UHccAvatarComponent::OnComponentDestroyed(bool bDestroyingHierarchy)
{
    Shutdown();
    Super::OnComponentDestroyed(bDestroyingHierarchy);
}
