#include "HccAvatarComponent.h"
#include "HccFabPreview.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "UObject/StrongObjectPtr.h"
#include "HccStyleMesh.h"
#include "HccShaderSections.h"
#include "HccMotion.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"
#include "HccAccessoryMotion.inl"

// Only changed styles need decoding. The active procedural sections themselves
// are the cache, including when switching profiles or editing a dye or pose.
struct FHccStyleStaging
{
    std::map<std::string,std::vector<hcc::StylePart>> Sources;
    TStrongObjectPtr<UStaticMesh> Preview[2];
};

namespace HccStyleRuntime
{
#include "HccVaultAnchors.inl"

static constexpr const char* MountedSlots[] = {
    "Hair","Cape","Wings","Horns","Tail","Prop","Sheath","Pouch","GearBelt","Quiver","Harness","Shield"
};

bool VaultSlot(std::string_view Slot)
{
    return Slot!="Hair" && Slot!="Cape" && Slot!="Wings";
}

const hcc::StyleEntry* Selected(const hcc::Appearance& Look, const std::string& Slot,bool bRosette)
{
    if (Slot=="Shield")
    {
        static constexpr hcc::StyleEntry Rosette{"Rosette","Shield","Preview","Rosette",false};
        return bRosette ? &Rosette : nullptr;
    }
    if ((Slot=="Hair" || Slot=="Horns") && hcc::hairCovered(Look)) return nullptr;
    const auto Id = hcc::styleId(Look,Slot);
    if (Id.empty()) return nullptr;
    const auto* Item = VaultSlot(Slot) ? hcc::findVault(Id) : hcc::findStyle(Id);
    return Item && Slot==Item->slot ? Item : nullptr;
}

FName Socket(const std::string& Slot,const hcc::Appearance& Look)
{
    if (Slot=="Pouch")
    {
        const auto Mount=hcc::studioValue(Look.render,"PouchMount");
        if (Mount==1) return FName(TEXT("upperleg01_R"));
        if (Mount==2) return FName(TEXT("spine01"));
        if (Mount==3) return FName(TEXT("clavicle_R"));
    }
    if (Slot=="Hair" || Slot=="Horns") return FName(TEXT("head"));
    if (Slot=="Prop") return FName(TEXT("wrist_R"));
    if (Slot=="Shield") return FName(TEXT("wrist_L"));
    if (Slot=="Tail" || Slot=="Sheath" || Slot=="Pouch" || Slot=="GearBelt")
        return FName(TEXT("spine05"));
    return FName(TEXT("spine01"));
}

FString Key(const hcc::StyleEntry& Entry, unsigned Side)
{
    return FString::Printf(TEXT("%s.%u"),UTF8_TO_TCHAR(Entry.code),Side);
}

bool Glass(const hcc::StylePart& Section)
{
    // A baked primitive has one material and one uniform opacity.
    return !Section.vertices.empty() && Section.vertices.front().a < .9999f;
}

FTransform BindPose(const USkeletalMesh* Asset, FName Bone)
{
    const auto& Skeleton = Asset->GetRefSkeleton();
    const auto& Rest = Skeleton.GetRefBonePose();
    FTransform Result = FTransform::Identity;
    for (int32 I = Skeleton.FindBoneIndex(Bone); I != INDEX_NONE; I = Skeleton.GetParentIndex(I))
        Result = Result * Rest[I];
    return Result;
}

// Both authored rigs have positive X on the subject's left and face -Y.
// FBX and Interchange can apply different axis conventions. Resolve yaw
// and handedness from the imported *reference* skeleton, never a gait pose.
struct FStyleBasis
{
    FQuat Yaw = FQuat::Identity;
    bool bFlipX = false;

    FTransform Align(const FTransform& Local) const
    {
        FVector Scale = Local.GetScale3D();
        FVector Origin = Local.GetTranslation();
        FQuat Rotation = Local.GetRotation();
        if (bFlipX)
        {
            // Mounts rotate about either Z or Y. Reflect their local
            // angles as well as the vertices when the importer flips X.
            Scale.X = -Scale.X;
            Origin.X = -Origin.X;
            Rotation = Rotation.Inverse();
        }
        return FTransform(Yaw*Rotation,Yaw.RotateVector(Origin),Scale);
    }
};

FStyleBasis ReferenceBasis(const USkeletalMesh* Asset)
{
    const auto& Skeleton = Asset->GetRefSkeleton();
    const FName Left(TEXT("foot_L")), Right(TEXT("foot_R"));
    const FName ToeL(TEXT("toe3_1_L")), ToeR(TEXT("toe3_1_R"));
    const auto Has = [&Skeleton](FName Bone) { return Skeleton.FindBoneIndex(Bone)!=INDEX_NONE; };
    const auto At = [Asset](FName Bone) { return BindPose(Asset,Bone).GetTranslation(); };
    const bool bFeet = Has(Left) && Has(Right);
    FVector Front = FVector::ZeroVector;
    if (bFeet && Has(ToeL) && Has(ToeR))
        Front = (At(ToeL)-At(Left)) + (At(ToeR)-At(Right));
    else if (Has(FName(TEXT("head"))) && Has(FName(TEXT("jaw"))))
        Front = At(FName(TEXT("jaw"))) - At(FName(TEXT("head")));
    Front.Z = 0.;
    if (!Front.Normalize()) return {};
    FStyleBasis Result;
    Result.Yaw = FQuat(FVector::UpVector,FMath::Atan2(Front.X,-Front.Y));
    if (bFeet)
    {
        const FVector LocalX = Result.Yaw.RotateVector(FVector(1.,0.,0.));
        Result.bFlipX = FVector::DotProduct(LocalX,At(Left)-At(Right)) < 0.;
    }
    return Result;
}

void AddSection(UProceduralMeshComponent* Piece, int32 SectionIndex,
                const hcc::StylePart& Section, UMaterialInterface* Surface, std::string_view Code)
{
    TArray<FVector> Positions, Normals;
    TArray<FVector2D> UV;
    TArray<FColor> Colors;
    TArray<int32> Indices;
    TArray<FProcMeshTangent> Tangents;
    const int32 Count = static_cast<int32>(Section.vertices.size());
    Positions.Reserve(Count);
    Normals.Reserve(Count);
    UV.Reserve(Count);
    Colors.Reserve(Count);
    Tangents.Reserve(Count);
    for (const auto& Vertex : Section.vertices)
    {
        // Return to the source frame first. The component transform aligns
        // it with the imported skeleton, including any importer reflection.
        Positions.Emplace(100. * Vertex.x, -100. * Vertex.z, 100. * Vertex.y);
        const FVector Normal(Vertex.nx,-Vertex.nz,Vertex.ny);
        Normals.Add(Normal);
        FVector TangentX, TangentY;
        Normal.FindBestAxisVectors(TangentX,TangentY);
        Tangents.Emplace(TangentX,false);
        UV.Emplace(Vertex.u,Vertex.v);
        Colors.Add(FLinearColor(Vertex.r,Vertex.g,Vertex.b,Vertex.a).ToFColor(false));
    }
    // Our frame conversion is a rotation. UE uses clockwise front faces
    // where the GLBs use counterclockwise, so swap each triangle once.
    Indices.Reserve(static_cast<int32>(Section.indices.size()));
    for (size_t I=0; I<Section.indices.size(); I+=3)
    {
        Indices.Add(static_cast<int32>(Section.indices[I]));
        Indices.Add(static_cast<int32>(Section.indices[I+2]));
        Indices.Add(static_cast<int32>(Section.indices[I+1]));
    }
    // Brooch spans were generated from the original builder, with vertex
    // counts checked against the native GLB. A separate UV band tags only
    // those triangles. The original lit surface samples vertex color alone.
    if (Code.starts_with("CP-"))
        for (const auto& Span : hcc::broochSpans)
            if (Code==Span.code && Span.slot==static_cast<unsigned>(SectionIndex) && Span.end<=Section.vertices.size())
                for (unsigned V=Span.begin;V<Span.end;++V) UV[V].X+=8.;
    Piece->CreateMeshSection(SectionIndex,Positions,Indices,Normals,UV,Colors,Tangents,false);
    Piece->SetMaterial(SectionIndex,Surface);
    Piece->CreateDynamicMaterialInstance(SectionIndex);
}

// Use the same rest-frame offsets as the preview. Sampled morph deltas
// account for arm length, palm growth, torso width and local body shaping.
// Body scale and animated joint motion are inherited from the attachment.
FTransform VaultPlacement(const hcc::Appearance& Look, const hcc::StarterPose& Pose,
                          const std::string& Slot)
{
    const bool bMale = Look.profile=="Male";
    const bool bLayer = Look.equipment.contains("Layer3") || Look.equipment.contains("Chest");
    const auto Offset = [&Pose,bMale](std::span<const FAnchorDelta> Anchor)
    {
        FVector Shift = FVector::ZeroVector;
        for (const auto& D : Anchor)
        {
            const auto It = Pose.weights.find(D.Name);
            if (It==Pose.weights.end() || It->second==0.f) continue;
            const auto Delta = bMale ? FVector(D.MX,D.MY,D.MZ) : FVector(D.FX,D.FY,D.FZ);
            Shift += Delta * double(It->second);
        }
        return Shift;
    };
    const FVector Forward(0.,-1.,0.);
    if (Slot=="Tail")
    {
        FVector Origin(0.,bMale ? 11. : 10.,bMale ? 92. : 83.);
        Origin += Offset(SacrumAnchor);
        if (bLayer) Origin.Y += 1.5;
        return FTransform(FQuat::Identity,Origin,FVector(bMale ? 1.08 : 1.));
    }
    if (Slot=="Prop" || Slot=="Shield")
    {
        const auto Code = hcc::styleId(Look,Slot);
        const bool bTurn = Code.starts_with("FX") ||
            (Code.starts_with("BW") && Code.size()==6 && Code[5]>='1' && Code[5]<='3');
        // The palm surface follows the skinned avatar independently of the wrist.
        const double* Center = bMale ? MalePalm : FemalePalm;
        const FVector Palm(Center[0],Center[1],Center[2]);
        if (Slot=="Shield")
        {
            FVector Reflected=Palm+Offset(PalmAnchor);
            Reflected.X=-Reflected.X;
            return FTransform(Reflected);
        }
        const FQuat Spin = bTurn ? FQuat(FVector::UpVector,FMath::DegreesToRadians(-50.)) : FQuat(Forward,.20);
        return FTransform(Spin,Palm+Offset(PalmAnchor));
    }
    if (Slot=="Sheath")
    {
        const FVector Origin((bMale ? 21. : 19.)+(bLayer ? 3. : 0.),-7.,bMale ? 78. : 68.);
        return FTransform(FQuat(Forward,-.20),Origin+Offset(HipAnchor));
    }
    if (Slot=="Pouch")
    {
        const auto Adjust=[&Look](const char* Key){return double(hcc::studioValue(Look.render,Key))-50.;};
        const auto Mount=hcc::studioValue(Look.render,"PouchMount");
        FVector Origin=FVector((bMale ? -18. : -16.)-(bLayer ? 2. : 0.),bLayer ? -12. : -10.,bMale ? 99. : 89.)+Offset(PocketAnchor);
        if (Mount==1) Origin=FVector(bMale?-17.:-15.,-7.,bMale?76.:68.)+Offset(HipAnchor);
        if (Mount==2) Origin=FVector(-7.,bLayer?18.:15.,bMale?121.:111.)+Offset(BackAnchor);
        if (Mount==3) Origin=FVector(bMale?-16.:-14.,bLayer?-16.:-13.,bMale?139.:127.)+Offset(ChestAnchor);
        Origin+=FVector(Adjust("PouchX"),-Adjust("PouchZ"),Adjust("PouchY"))*.4;
        const double Yaw=(Mount==2?UE_DOUBLE_PI:0.)+FMath::DegreesToRadians(3.6*Adjust("PouchYaw"));
        return FTransform(FQuat(FVector::UpVector,Yaw),Origin,FVector(1.+.015*Adjust("PouchSize")));
    }
    if (Slot=="Quiver")
    {
        const double Depth = 15. + (bLayer ? 3. : 0.) + (Look.equipment.contains("Cape") ? 6. : 0.);
        const FVector Origin(-9.,Depth,bMale ? 124. : 114.);
        return FTransform(FQuat(Forward,.32),Origin+Offset(BackAnchor));
    }
    // Wrap the waist or rib cage between separate front and rear samples.
    // The centre and depth can change independently, even on the same frame.
    const bool bBelt = Slot=="GearBelt";
    const FVector Edge = bBelt ? Offset(WaistAnchor) : Offset(RibsAnchor);
    const FVector Front = bBelt ? Offset(BellyAnchor) : Offset(ChestAnchor);
    const FVector Rear = bBelt ? Offset(LumbarAnchor) : Offset(SpineAnchor);
    const double Width = FMath::Clamp(1.+Edge.X/(bBelt ? 13.6 : 16.2),.38,3.75);
    const double Depth = FMath::Clamp(1.+(Rear.Y-Front.Y)/(bBelt ? 18.5 : 20.),.38,3.75);
    const double Layer = bLayer ? 1.16 : 1.;
    const FVector Size = bBelt ? FVector(bMale ? 1.18 : 1.12) : FVector(bMale ? 1.15 : 1.03,1.33,bMale ? 1.1 : 1.);
    const double Height = bBelt ? (bMale ? 105. : 96.) : (bMale ? 126. : 114.);
    const FVector Origin(0.,-4.+.5*(Front.Y+Rear.Y),Height+Edge.Z);
    return FTransform(FQuat::Identity,Origin,Size*FVector(Width*Layer,Depth*Layer,1.));
}

FTransform Placement(const hcc::Appearance& Look, const hcc::StarterPose& Pose,
                     const std::string& Slot, unsigned Side, bool bHood)
{
    // Bone attachments inherit the body's stature. Recover unscaled landmark
    // displacements before applying the local profile proportions.
    const bool bMale = Look.profile=="Male";
    const double Height = bMale ? 173.04001 : 158.97865;
    const double HeadScale = Pose.frame.headScale/Pose.scale;
    const double Unit = Height * .01;
    const auto Weight = [&Pose](const char* Id) -> double
    {
        const auto It = Pose.weights.find(Id);
        return It==Pose.weights.end() ? 0. : It->second;
    };
    if (Slot=="Hair" || Slot=="Horns")
    {
        const double Lift = Pose.frame.faceCenter/Pose.scale - .935*Height;
        const double Forward = bMale ? 4.75 : 4.1;
        FVector Size = bMale ? FVector(1.068,1.059,1.055) : FVector::OneVector;
        if (Slot=="Hair")
        {
            // Local morph weights already account for the small-head attenuation.
            const double Temple=FMath::Clamp(Weight("TempleWidth")/HeadScale,0.,1.);
            Size.X*=1.+.058*Temple;
            Size.Y*=1.+.024*Temple;
        }
        const FVector Origin(0.,-Forward-(Forward-2.25*Unit)*(HeadScale-1.),
                             (bMale ? 162.12 : 148.56) + Lift + .35*Unit*(HeadScale-1.));
        return FTransform(FQuat::Identity,Origin,Size*HeadScale);
    }
    if (VaultSlot(Slot)) return VaultPlacement(Look,Pose,Slot);

    const double Torso = 32.*Weight("TorsoLength")-15.*Weight("TorsoLengthSmall");
    const double Lift = Pose.frame.chestCenter/Pose.scale - .735*Height;
    const double Chest = .52*Weight("ChestSize")-.68*Weight("ChestSizeSmall");
    const double Muscle = 1.23*Weight("Muscle")-.51*Weight("MuscleSmall");
    const double Heavy = Weight("BuildHeavy"), Lean=Weight("BuildLean");
    const double Gain = .69*(Chest+.52*Muscle-.35*Lean)+.26*Heavy;
    const bool bSuit = Look.equipment.contains("Chest") || Look.equipment.contains("Layer3");
    if (Slot=="Cape")
    {
        const double Collar = bMale ? 143.7 : 132.;
        const double Shift = Lift + (1.-20.5/28.)*Unit*Torso;
        const double Shoulders = 1.+.95*Weight("ShoulderWidth")-.45*Weight("ShoulderWidthSmall")
            +.22*Muscle+.16*Heavy-.10*Lean;
        const double Width = FMath::Max(bHood ? .84*HeadScale : .79,Shoulders);
        const double Depth = FMath::Max(bHood ? .86*HeadScale : .75,FMath::Clamp(1.+Gain,.75,2.25));
        const FVector Size((bMale ? 1.15 : 1.) * Width * (bSuit ? 1.10 : 1.),
                           (bMale ? 1.17 : 1.) * Depth * (bSuit ? 1.15 : 1.),
                           (bMale ? 1.086 : 1.) * FMath::Clamp(1.+Shift/Collar,.64,1.62));
        const FVector Origin(0.,-(bMale ? 3.65 : 4.)+2.*Gain,Collar+Shift+(bSuit ? 1.2 : 0.));
        return FTransform(FQuat::Identity,Origin,Size);
    }

    const double Angle = FMath::DegreesToRadians(
        double(hcc::styleValue(Look,"Fold",0)) * (Side==1 ? -1. : Side==2 ? 1. : 0.));
    const double Span = (bMale ? 1.09 : 1.) * hcc::styleValue(Look,"Span",100) * .01;
    const double Layers = Look.equipment.contains("Cape") ? 8. : bSuit ? 3.6 : 0.;
    const double Rear = (bMale ? 9. : 7.) + Layers + (bMale ? 11.6 : 11.5)*Gain;
    const double BackLift = Lift + (5.1/28.)*Unit*Torso;
    const FVector Origin(0.,Rear,(bMale ? 136. : 125.)+BackLift);
    const FQuat Fold(FVector::UpVector,Angle);
    const FVector Pivot(Side==1 ? -6. : 6.,7.,0.);
    return FTransform(Fold,Origin+(Pivot-Fold.RotateVector(Pivot))*Span,FVector(Span));
}
} // namespace HccStyleRuntime

#include "HccHands.inl"

FString UHccAvatarComponent::PrepareStyles(const hcc::Appearance& Look, USkeletalMesh* Body)
{
    using namespace HccStyleRuntime;
    PendingStyles.Reset();
    if (!Body) return TEXT("Style attachment requires the body mesh");
    TSharedPtr<FHccStyleStaging> Stage;
    for (int32 Side=0;Side<2;++Side)
    {
        const auto* Choice=HccFab::Choice(this,Side!=0);
        if (!Choice) continue;
        const FName Wrist(Side ? TEXT("wrist_L") : TEXT("wrist_R"));
        if (Body->GetRefSkeleton().FindBoneIndex(Wrist)==INDEX_NONE)
            return FString(TEXT("Missing preview wrist ")) + Wrist.ToString();
        auto* Model=LoadObject<UStaticMesh>(nullptr,Choice->Path);
        if (!Model) return FString(TEXT("Unavailable Fab preview • ")) + Choice->Name;
        if (!Stage) Stage=MakeShared<FHccStyleStaging>();
        Stage->Preview[Side].Reset(Model);
    }
    for (const std::string Slot : MountedSlots)
    {
        if (Slot=="Prop" && HccFab::Choice(this,false)) continue;
        const auto* Entry = Selected(Look,Slot,HccFab::ShowRosette(this));
        if (!Entry) continue;
        const FName Bone = Socket(Slot,Look);
        if (Body->GetRefSkeleton().FindBoneIndex(Bone)==INDEX_NONE)
            return FString(TEXT("Missing attachment bone ")) + Bone.ToString();
        const unsigned Sides = Slot=="Wings" ? 3u : 1u;
        bool bCached = true;
        for (unsigned Side=0; Side<Sides; ++Side)
            bCached &= IsValid(StylePieces.FindRef(Key(*Entry,Side)).Get());
        if (bCached) continue;

        // Build the path from the compiled catalog entry, never a free-form
        // preset field. FileHelper uses the package-aware UFS file system.
        const FString Code(UTF8_TO_TCHAR(Entry->code));
        const TCHAR* Folder = Slot=="Shield" ? TEXT("Vault/Preview") : VaultSlot(Slot) ? TEXT("Vault") : TEXT("Styles");
        const FString Path = FPaths::Combine(FPaths::ProjectContentDir(),Folder,Code+TEXT(".glb"));
        TArray<uint8> Bytes;
        if (!FFileHelper::LoadFileToArray(Bytes,*Path))
            return FString(TEXT("Cannot read style ")) + Code;
        auto Sections = hcc::readStyleMesh(std::span<const std::uint8_t>(
            Bytes.GetData(),static_cast<std::size_t>(Bytes.Num())));
        unsigned Mask = 0;
        for (const auto& Section : Sections)
        {
            if (Section.side>=Sides || Section.vertices.empty() || Section.indices.empty() || Section.indices.size()%3)
                return FString(TEXT("Invalid style section ")) + Code;
            Mask |= 1u<<Section.side;
            if (Glass(Section))
            {
                if (!StyleGlass)
                    StyleGlass = LoadObject<UMaterialInterface>(nullptr,
                        TEXT("/HumanCharacterCreator/Characters/Styles/M_StyleGlass.M_StyleGlass"));
                if (!StyleGlass) return TEXT("Rebuild the style glass material with ImportLab");
            }
            else
            {
                if (!StyleSurface)
                    StyleSurface = LoadObject<UMaterialInterface>(nullptr,
                        TEXT("/HumanCharacterCreator/Characters/Styles/M_StyleSurface.M_StyleSurface"));
                if (!StyleSurface) return TEXT("Rebuild the style surface material with ImportLab");
            }
        }
        if (Mask!=(1u<<Sides)-1u)
            return FString(TEXT("Incomplete style mesh ")) + Code;
        if (!Stage) Stage = MakeShared<FHccStyleStaging>();
        Stage->Sources.emplace(Entry->code,std::move(Sections));
    }
    PendingStyles = MoveTemp(Stage);
    return {};
}

void UHccAvatarComponent::ApplyStyles(const hcc::Appearance& Look, const hcc::StarterPose& Pose)
{
    using namespace HccStyleRuntime;
    auto* Body = GetBody();
    TSet<FString> Active;
    const auto Basis = ReferenceBasis(Body->GetSkeletalMeshAsset());
    FrontYaw = static_cast<float>(Basis.Yaw.RotateVector(FVector(0.,-1.,0.)).Rotation().Yaw);
    WingFraming = Look.equipment.contains("Wings")
        ? FMath::Max(1.f,1.33f*Pose.scale*hcc::styleValue(Look,"Span",100)*.01f) : 1.f;
    const auto* Right=HccFab::Choice(this,false);
    const auto* Left=HccFab::Choice(this,true);
    if ((Left || Right) && !AccessoryMotion) AccessoryMotion=MakeShared<FHccMotionState>();
    if (AccessoryMotion)
    {
        for (const auto& Item : HccFab::Items) Body->ComponentTags.Remove(FName(Item.Tag));
        for (int32 Side=0; Side<2; ++Side)
        {
            auto& Handle=AccessoryMotion->Preview[Side];
            const auto* Item=Side ? Left : Right;
            auto* Model=PendingStyles ? PendingStyles->Preview[Side].Get() : nullptr;
            auto* Piece=Handle.Get();
            if (!Item || !Model)
            {
                if (Piece) Piece->DestroyComponent();
                Handle.Reset();
                continue;
            }
            const FName Bone(Side ? TEXT("wrist_L") : TEXT("wrist_R"));
            if (!Piece)
            {
                Piece=NewObject<UStaticMeshComponent>(GetOwner(),NAME_None,RF_Transient);
                Piece->SetMobility(EComponentMobility::Movable);
                Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
                Piece->SetGenerateOverlapEvents(false);
                Piece->SetCanEverAffectNavigation(false);
                Piece->SetupAttachment(Body,Bone);
                Handle=Piece;
            }
            else if (Piece->GetAttachParent()!=Body)
                Piece->AttachToComponent(Body,FAttachmentTransformRules::KeepRelativeTransform,Bone);
            Piece->SetStaticMesh(Model);
            const auto Palm=Basis.Align(VaultPlacement(Look,Pose,Side ? "Shield" : "Prop")).GetTranslation();
            const auto Desired=HccFabPose::Placement(*Item,Palm,Pose,Basis);
            Piece->SetRelativeTransform(Desired.GetRelativeTransform(BindPose(Body->GetSkeletalMeshAsset(),Bone)));
            if (!Piece->IsRegistered()) Piece->RegisterComponent();
            Body->ComponentTags.AddUnique(FName(Item->Tag));
        }
    }
    for (const std::string Slot : MountedSlots)
    {
        if (Slot=="Prop" && Right) continue;
        const auto* Entry = Selected(Look,Slot,HccFab::ShowRosette(this));
        if (!Entry) continue;
        const FName Bone = Socket(Slot,Look);
        const FTransform Reference = BindPose(Body->GetSkeletalMeshAsset(),Bone);
        const unsigned Sides = Slot=="Wings" ? 3u : 1u;
        for (unsigned Side=0; Side<Sides; ++Side)
        {
            const FString Id = Key(*Entry,Side);
            auto* Piece = StylePieces.FindRef(Id).Get();
            if (!IsValid(Piece))
            {
                if (!PendingStyles) continue;
                const auto Source = PendingStyles->Sources.find(Entry->code);
                if (Source==PendingStyles->Sources.end()) continue;
                Piece = NewObject<UProceduralMeshComponent>(GetOwner(),NAME_None,RF_Transient);
                Piece->SetupAttachment(Body,Bone);
                Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
                Piece->SetGenerateOverlapEvents(false);
                Piece->SetCanEverAffectNavigation(false);
                int32 Index = 0;
                for (const auto& Section : Source->second)
                    if (Section.side==Side)
                        AddSection(Piece,Index++,Section,Glass(Section) ? StyleGlass.Get() : StyleSurface.Get(),Entry->code);
                StylePieces.Add(Id,Piece);
                if (Slot=="Tail" || (Slot=="Wings" && Side!=0) || Slot=="Hair")
                {
                    if (!AccessoryMotion) AccessoryMotion=MakeShared<FHccMotionState>();
                    auto& Link=AccessoryMotion->Pieces.Add(Id);
                    Link.Bind(Piece,Entry->code,static_cast<int32>(Side),Slot=="Hair");
                    if (Link.Sections.IsEmpty()) AccessoryMotion->Pieces.Remove(Id);
                }
            }
            else if (Piece->GetAttachParent()!=Body || Piece->GetAttachSocketName()!=Bone)
            {
                Piece->AttachToComponent(Body,FAttachmentTransformRules::KeepRelativeTransform,Bone);
            }
            Active.Add(Id);
            if (AccessoryMotion && Slot=="Wings")
                if (auto* Link=AccessoryMotion->Pieces.Find(Id))
                    Link->Rig.fold=FMath::DegreesToRadians(double(hcc::styleValue(Look,"Fold",0)));
            const auto Desired = Placement(Look,Pose,Slot,Side,Entry->hood);
            Piece->SetRelativeTransform(Basis.Align(Desired).GetRelativeTransform(Reference));
            if (Slot=="Hair")
            {
                const unsigned RGB = hcc::styleValue(Look,"Dye",0x6c4030u);
                const auto Color = FLinearColor::FromSRGBColor(FColor(
                    uint8(RGB>>16),uint8(RGB>>8),uint8(RGB),255));
                for (int32 I=0; I<Piece->GetNumMaterials(); ++I)
                    if (auto* MID = Cast<UMaterialInstanceDynamic>(Piece->GetMaterial(I)))
                        MID->SetVectorParameterValue(TEXT("StyleTint"),Color);
            }
            if (!Piece->IsRegistered()) Piece->RegisterComponent();
        }
    }
    for (auto It=StylePieces.CreateIterator(); It; ++It)
    {
        if (Active.Contains(It.Key())) continue;
        if (AccessoryMotion) AccessoryMotion->Pieces.Remove(It.Key());
        if (IsValid(It.Value().Get())) It.Value()->DestroyComponent();
        It.RemoveCurrent();
    }
    const bool bLeft=Left || Active.Contains(TEXT("Rosette.0"));
    const bool bRight=Right || Selected(Look,"Prop",false)!=nullptr;
    if (bLeft || bRight)
    {
        if (!AccessoryMotion) AccessoryMotion=MakeShared<FHccMotionState>();
        FHccHandPose::Update(AccessoryMotion->Hands,Body,Look,Pose,Basis,bLeft,bRight,Left,Right);
    }
    else if (AccessoryMotion && AccessoryMotion->Hands)
    {
        AccessoryMotion->Hands.Reset();
        Body->RefreshBoneTransforms();
    }
    PendingStyles.Reset();
    RefreshMotionTick();
}

void UHccAvatarComponent::ReleaseStyles()
{
    for (const auto& Pair : StylePieces)
        if (IsValid(Pair.Value.Get())) Pair.Value->DestroyComponent();
    StylePieces.Reset();
    if (AccessoryMotion)
        for (auto& Handle : AccessoryMotion->Preview)
            if (auto* Component=Handle.Get()) Component->DestroyComponent();
    AccessoryMotion.Reset();
    RefreshMotionTick();
    PendingStyles.Reset();
    StyleGlass = nullptr;
    StyleSurface = nullptr;
}
