#include "HccAvatarComponent.h"
#include "HccSuitMesh.h"
#include "HccShaderSections.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"

namespace HccSuitRuntime
{
using FSelection = std::map<std::string,unsigned>;

static FString Select(const hcc::Appearance& Look,FSelection& ByCode)
{
    // The path always comes from the validated catalog, including mixed suits.
    if (Look.profile!="Female" && Look.profile!="Male") return TEXT("Invalid body profile");
    const auto& Items = hcc::starter().items;
    for (int Layer=1; Layer<=9; ++Layer)
    {
        const auto Slot = "Layer"+std::to_string(Layer);
        const auto Found = Look.equipment.find(Slot);
        if (Found==Look.equipment.end()) continue;
        const auto It = Items.find(Found->second);
        if (It==Items.end() || It->second.slot!=Slot || !It->second.profiles.contains(Look.profile))
            return TEXT("Invalid outfit layer");
        const auto& Id = It->first;
        if (!Id.ends_with("."+std::to_string(Layer))) return TEXT("Invalid outfit layer number");
        ByCode[Id.substr(0,Id.size()-2)] |= 1u<<(Layer-1);
    }
    return {};
}

static bool Load(const FString& Name,TArray<uint8>& Bytes)
{
    const FString Path = FPaths::Combine(FPaths::ProjectContentDir(),TEXT("Vault"),Name);
    return FFileHelper::LoadFileToArray(Bytes,*Path);
}

static std::span<const std::uint8_t> View(const TArray<uint8>& Bytes)
{
    return {Bytes.GetData(),static_cast<std::size_t>(Bytes.Num())};
}

struct FVertex
{
    FVector Rest, OriginalNormal;
    hcc::SuitLink Link;
    int32 Bone[4]{};
    double Weight[4]{};
};

struct FBasis
{
    FVector Left,Forward,Origin;
    double Unit = 1.;
    bool bReverse = true;

    FVector Vector(double X,double Y,double Z) const
    {
        return Left*X + FVector::UpVector*Y + Forward*Z;
    }

    // A GLB character faces +Z with Y up. Recover the importer's handedness,
    // yaw, scale and origin from the neutral rig, independently of its pose.
    bool Resolve(const FReferenceSkeleton& Skeleton,const TArray<FTransform>& Reference,bool bMale)
    {
        const int32 L = Skeleton.FindBoneIndex(FName(TEXT("foot_L")));
        const int32 R = Skeleton.FindBoneIndex(FName(TEXT("foot_R")));
        const int32 Toe = Skeleton.FindBoneIndex(FName(TEXT("toe1_1_L")));
        const int32 Head = Skeleton.FindBoneIndex(FName(TEXT("head")));
        if (L==INDEX_NONE || R==INDEX_NONE || Toe==INDEX_NONE || Head==INDEX_NONE) return false;
        const FVector Ankle = Reference[L].GetTranslation();
        const FVector Mid = (Ankle + Reference[R].GetTranslation())*.5;
        Left = Ankle-Mid;
        Left.Z = 0.;
        if (!Left.Normalize()) return false;
        Forward = FVector::CrossProduct(Left,FVector::UpVector);
        bReverse = FVector::DotProduct(Forward,Reference[Toe].GetTranslation()-Ankle)>0.;
        if (!bReverse) Forward = -Forward;
        const double AnkleHeight = bMale ? 7.15 : 6.82;
        const double HeadHeight = bMale ? 158.07 : 144.99;
        Unit = (Reference[Head].GetTranslation().Z-Mid.Z)/(HeadHeight-AnkleHeight);
        if (!FMath::IsFinite(Unit) || Unit<=0.) return false;
        Origin = Mid - Vector(0.,AnkleHeight,bMale ? 1.52 : 3.01)*Unit;
        return true;
    }
};
} // namespace HccSuitRuntime

struct FHccSuitState
{
    HccSuitRuntime::FSelection Selection;
    TWeakObjectPtr<USkeletalMesh> Asset;
    TSharedPtr<hcc::SuitField> Field;
    HccSuitRuntime::FBasis Basis;
    TArray<HccSuitRuntime::FVertex> Vertices;
    TArray<FTransform> InverseBind, Palette, LastPose;
    TArray<int32> Used, Indices;
    TArray<FVector> Fitted, FittedNormals, Positions, Normals;
    TArray<FColor> Colors;
    struct FSpan { int32 First,Count,Index,Total; };
    TArray<FSpan> Spans;
    std::vector<std::string> Regions;
    TArray<FProcMeshTangent> Tangents;
    hcc::Values Applied;
    bool bHasShape = false;
    unsigned GapMm = 0;

    bool Initialize(USkeletalMesh* Mesh,bool bMale)
    {
        Asset = Mesh;
        const auto& Skeleton = Mesh->GetRefSkeleton();
        const auto& Rest = Skeleton.GetRefBonePose();
        TArray<FTransform> Ref;
        Ref.Reserve(Rest.Num());
        InverseBind.Reserve(Rest.Num());
        for (int32 I=0;I<Rest.Num();++I)
        {
            const int32 Parent = Skeleton.GetParentIndex(I);
            if (Parent>=I) return false;
            const FTransform Transform = Parent==INDEX_NONE ? Rest[I] : Rest[I]*Ref[Parent];
            Ref.Add(Transform);
            InverseBind.Add(Transform.Inverse());
        }
        Palette.Init(FTransform::Identity,Ref.Num());
        LastPose.Init(FTransform::Identity,Ref.Num());
        return Basis.Resolve(Skeleton,Ref,bMale);
    }

    FString Append(const hcc::SuitMesh& Data,unsigned Enabled,const std::string& Code)
    {
        const auto& Skeleton = Asset->GetRefSkeleton();
        TArray<int32> Remap;
        Remap.Reserve(static_cast<int32>(Data.bones.size()));
        for (const auto& Label : Data.bones)
            Remap.Add(Skeleton.FindBoneIndex(FName(UTF8_TO_TCHAR(Label.c_str()))));

        unsigned Slot=0;
        for (const auto& Part : Data.parts)
        {
            const auto* Area=hcc::sectionRegion(Code,0,Slot++);
            if (!(Enabled & (1u<<(Part.layer-1)))) continue;
            const int32 Base = Vertices.Num();
            const int32 Count = static_cast<int32>(Part.vertices.size());
            if (Base+Count>400000) return TEXT("Outfit exceeds vertex budget");
            if (!*Area) return TEXT("Missing outfit shader binding");
            Regions.emplace_back(Area);
            Spans.Add(FSpan{Base,Count,Indices.Num(),static_cast<int32>(Part.indices.size())});
            Vertices.Reserve(Base+Count);
            Colors.Reserve(Base+Count);
            for (const auto& V : Part.vertices)
            {
                HccSuitRuntime::FVertex Record;
                Record.Rest = Basis.Origin+Basis.Vector(V.position[0],V.position[1],V.position[2])*Basis.Unit;
                Record.OriginalNormal = Basis.Vector(V.normal[0],V.normal[1],V.normal[2]).GetSafeNormal();
                Record.Link = Field->bind(V.position);
                for (int32 J=0;J<4;++J)
                {
                    if (!V.weights[J]) continue;
                    const int32 Index = Remap[V.bones[J]];
                    if (!InverseBind.IsValidIndex(Index))
                        return FString(TEXT("Missing outfit bone "))+UTF8_TO_TCHAR(Data.bones[V.bones[J]].c_str());
                    Record.Bone[J] = Index;
                    Record.Weight[J] = static_cast<double>(V.weights[J])/255.;
                    Used.AddUnique(Index);
                }
                Vertices.Add(Record);
                Colors.Emplace(V.color[0],V.color[1],V.color[2],V.color[3]);
            }
            // A reflected import already reverses the source winding.
            Indices.Reserve(Indices.Num()+static_cast<int32>(Part.indices.size()));
            for (std::size_t J=0;J<Part.indices.size();J+=3)
            {
                Indices.Add(Base+static_cast<int32>(Part.indices[J]));
                Indices.Add(Base+static_cast<int32>(Part.indices[J+(Basis.bReverse ? 2 : 1)]));
                Indices.Add(Base+static_cast<int32>(Part.indices[J+(Basis.bReverse ? 1 : 2)]));
            }
        }
        return {};
    }

    // Changes to the physique refit the bind surface, not the current frame.
    // A stationary rig pays no per-frame morph or mesh upload cost.
    bool Refit(const hcc::Values& Weights,unsigned NewGap)
    {
        if (bHasShape && Applied==Weights && GapMm==NewGap) return false;
        GapMm=NewGap;
        Applied = Weights;
        bHasShape = true;
        TArray<FVector> Shifts;
        Shifts.Init(FVector::ZeroVector,static_cast<int32>(Field->points.size()));
        bool bChanged = false;
        for (const auto& Channel : Field->channels)
        {
            const auto It = Weights.find(Channel.name);
            if (It==Weights.end() || It->second==0.f) continue;
            bChanged = true;
            const double Amount = static_cast<double>(It->second)*Basis.Unit/128.;
            for (const auto& D : Channel.changes)
                Shifts[D.sample] += Basis.Vector(D.shift[0],D.shift[1],D.shift[2])*Amount;
        }
        const int32 Count = Vertices.Num();
        Fitted.SetNum(Count);
        FittedNormals.SetNum(Count);
        Positions.SetNum(Count);
        Normals.SetNum(Count);
        Tangents.SetNum(Count);
        for (int32 I=0;I<Count;++I)
        {
            const auto& Vertex = Vertices[I];
            Fitted[I] = Vertex.Rest+Vertex.OriginalNormal*(GapMm*.1*Basis.Unit);
            FittedNormals[I] = bChanged ? FVector::ZeroVector : Vertex.OriginalNormal;
            if (bChanged)
                for (int32 J=0;J<4;++J)
                    Fitted[I] += Shifts[Vertex.Link.samples[J]]*double(Vertex.Link.factors[J]);
        }
        if (bChanged)
        {
            for (int32 I=0;I<Indices.Num();I+=3)
            {
                const int32 A=Indices[I],B=Indices[I+1],C=Indices[I+2];
                const FVector N = FVector::CrossProduct(Fitted[C]-Fitted[A],Fitted[B]-Fitted[A]);
                FittedNormals[A]+=N;
                FittedNormals[B]+=N;
                FittedNormals[C]+=N;
            }
            for (int32 I=0;I<Count;++I)
                if (!FittedNormals[I].Normalize()) FittedNormals[I]=Vertices[I].OriginalNormal;
        }
        return true;
    }

    bool Skin(USkeletalMeshComponent* Body,bool bForce)
    {
        const auto& Current = Body->GetComponentSpaceTransforms();
        bool bDirty = bForce;
        for (const int32 Index : Used)
        {
            // The first animation evaluation may not yet have run when
            // a new avatar is assembled. Its initial pose is the bind pose.
            if (!Current.IsValidIndex(Index)) continue;
            if (!bForce && Current[Index].Equals(LastPose[Index],1.e-6)) continue;
            LastPose[Index] = Current[Index];
            Palette[Index] = InverseBind[Index]*Current[Index];
            bDirty = true;
        }
        if (!bDirty) return false;
        for (int32 I=0;I<Vertices.Num();++I)
        {
            const auto& Vertex = Vertices[I];
            FVector Point = FVector::ZeroVector, Normal = FVector::ZeroVector;
            for (int32 J=0;J<4;++J)
            {
                const double Weight = Vertex.Weight[J];
                if (Weight==0.) continue;
                const auto& T = Palette[Vertex.Bone[J]];
                Point += T.TransformPosition(Fitted[I])*Weight;
                Normal += T.TransformVectorNoScale(FittedNormals[I])*Weight;
            }
            if (!Normal.Normalize()) Normal = FittedNormals[I];
            FVector TangentX,TangentY;
            Normal.FindBestAxisVectors(TangentX,TangentY);
            Tangents[I] = FProcMeshTangent(TangentX,false);
            Positions[I] = Point;
            Normals[I] = Normal;
        }
        return true;
    }

    void Upload(UProceduralMeshComponent* Piece,UMaterialInterface* Surface=nullptr)
    {
        // Keep one cloth fitting/skinning pass. A draw section per original
        // material lets two layers have independent ink without tinting vertices.
        TArray<FVector> Points,Directions;
        TArray<FProcMeshTangent> Axes;
        for (int32 I=0;I<Spans.Num();++I)
        {
            const auto& Span=Spans[I];
            Points.Reset(); Directions.Reset(); Axes.Reset();
            Points.Append(Positions.GetData()+Span.First,Span.Count);
            Directions.Append(Normals.GetData()+Span.First,Span.Count);
            Axes.Append(Tangents.GetData()+Span.First,Span.Count);
            if (Surface)
            {
                TArray<FColor> Tints;
                TArray<int32> Local;
                Tints.Append(Colors.GetData()+Span.First,Span.Count);
                Local.Append(Indices.GetData()+Span.Index,Span.Total);
                for (auto& Vertex : Local) Vertex-=Span.First;
                TArray<FVector2D> Pattern;
                Pattern.Reserve(Span.Count);
                for (int32 V=0;V<Span.Count;++V)
                {
                    const auto& P=Vertices[Span.First+V].Rest;
                    Pattern.Emplace(P.X+.47*P.Y,P.Z+.29*P.Y);
                }
                Piece->CreateMeshSection(I,Points,Local,Directions,Pattern,Tints,Axes,false);
                Piece->SetMaterial(I,Surface);
            }
            else Piece->UpdateMeshSection(I,Points,Directions,TArray<FVector2D>(),TArray<FColor>(),Axes);
        }
    }
};

void UHccAvatarComponent::ResolveShaderBasis(bool bMale)
{
    // The same reference-pose transform used by the native outfit fitter
    // converts incoming pre-skinned positions back to authoring centimetres.
    const auto& Skeleton=GetBody()->GetSkeletalMeshAsset()->GetRefSkeleton();
    const auto& Local=Skeleton.GetRefBonePose();
    TArray<FTransform> Rest;
    Rest.Reserve(Local.Num());
    for (int32 I=0;I<Local.Num();++I)
    {
        const int32 Parent=Skeleton.GetParentIndex(I);
        Rest.Add(Parent==INDEX_NONE ? Local[I] : Local[I]*Rest[Parent]);
    }
    HccSuitRuntime::FBasis Basis;
    if (!Basis.Resolve(Skeleton,Rest,bMale)) return;
    const auto V=[](FVector A) { return FLinearColor(float(A.X),float(A.Y),float(A.Z)); };
    ShaderOrigin=V(Basis.Origin);
    ShaderLeft=V(Basis.Left/Basis.Unit);
    ShaderFront=V(Basis.Forward/Basis.Unit);
    ShaderAxisZ=static_cast<float>(1./Basis.Unit);
}

FString UHccAvatarComponent::PrepareSuit(const hcc::Appearance& Look,USkeletalMesh* Asset)
{
    PendingSuit.Reset();
    HccSuitRuntime::FSelection Selection;
    const FString Error = HccSuitRuntime::Select(Look,Selection);
    if (!Error.IsEmpty() || Selection.empty()) return Error;
    if (!Asset) return TEXT("Outfit requires a body mesh");
    const bool bSameBody = ActiveSuit && ActiveSuit->Asset.Get()==Asset;
    if (bSameBody && ActiveSuit->Selection==Selection)
    {
        PendingSuit = ActiveSuit;
        return {};
    }
    if (!StyleSurface)
        StyleSurface = LoadObject<UMaterialInterface>(nullptr,
            TEXT("/HumanCharacterCreator/Characters/Styles/M_StyleSurface.M_StyleSurface"));
    if (!StyleSurface) return TEXT("Rebuild the style surface material with ImportLab");

    auto State = MakeShared<FHccSuitState>();
    if (!State->Initialize(Asset,Look.profile=="Male"))
        return TEXT("Cannot recover outfit alignment from the reference skeleton");
    const FString Profile(UTF8_TO_TCHAR(Look.profile.c_str()));
    if (bSameBody) State->Field = ActiveSuit->Field;
    else
    {
        TArray<uint8> Bytes;
        if (!HccSuitRuntime::Load(Profile+TEXT(".fit"),Bytes)) return TEXT("Missing outfit fitting field");
        auto Field = hcc::readSuitField(HccSuitRuntime::View(Bytes));
        if (Field.empty()) return TEXT("Invalid outfit fitting field");
        std::set<std::string> Channels;
        for (const auto& Entry : Field.channels) Channels.insert(Entry.name);
        for (const auto& Control : hcc::bodyControls)
            if (*Control.negative && (!Channels.contains(Control.negative) || !Channels.contains(Control.positive)))
                return TEXT("Missing outfit deformation channel");
        State->Field = MakeShared<hcc::SuitField>(MoveTemp(Field));
    }
    for (const auto& [Id,Mask] : Selection)
    {
        const FString File = FString(UTF8_TO_TCHAR(Id.c_str()))+TEXT("-")+Profile+TEXT(".glb");
        TArray<uint8> Bytes;
        if (!HccSuitRuntime::Load(File,Bytes)) return FString(TEXT("Cannot read outfit "))+File;
        const auto Data = hcc::readSuitMesh(HccSuitRuntime::View(Bytes));
        if (Data.empty()) return FString(TEXT("Invalid outfit mesh "))+File;
        const FString BindError = State->Append(Data,Mask,Id);
        if (!BindError.IsEmpty()) return BindError;
    }
    if (State->Vertices.IsEmpty()) return TEXT("No outfit geometry in selected layers");
    State->Selection = MoveTemp(Selection);
    PendingSuit = MoveTemp(State);
    return {};
}

void UHccAvatarComponent::ApplySuit(const hcc::StarterPose& Pose,unsigned GapMm)
{
    if (!PendingSuit)
    {
        if (ActiveSuit || SuitPiece) ReleaseSuit();
        return;
    }
    auto* Body = GetBody();
    const bool bReplace = PendingSuit!=ActiveSuit || !IsValid(SuitPiece.Get()) ||
        SuitPiece->GetAttachParent()!=Body;
    ActiveSuit = MoveTemp(PendingSuit);
    const bool bRefit = ActiveSuit->Refit(Pose.weights,GapMm);
    const bool bUpload = ActiveSuit->Skin(Body,bReplace || bRefit);
    if (bReplace)
    {
        if (IsValid(SuitPiece.Get())) SuitPiece->DestroyComponent();
        SuitPiece = NewObject<UProceduralMeshComponent>(GetOwner(),NAME_None,RF_Transient);
        // Body scale and actor transforms are inherited once. Vertices below
        // are in mesh component space, never world or socket space.
        SuitPiece->SetupAttachment(Body);
        SuitPiece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        SuitPiece->SetGenerateOverlapEvents(false);
        SuitPiece->SetCanEverAffectNavigation(false);
        SuitRegions=ActiveSuit->Regions;
        ActiveSuit->Upload(SuitPiece.Get(),StyleSurface.Get());
        SuitPiece->RegisterComponent();
        SetComponentTickEnabled(true);
    }
    else if (bUpload) ActiveSuit->Upload(SuitPiece.Get());
}

void UHccAvatarComponent::TickComponent(float DeltaTime,ELevelTick TickType,FActorComponentTickFunction* ThisTickFunction)
{
    Super::TickComponent(DeltaTime,TickType,ThisTickFunction);
    TickAccessoryMotion(DeltaTime);
    auto* Body = GetBody();
    if (!ActiveSuit || !IsValid(Body) || !IsValid(SuitPiece.Get()) ||
        ActiveSuit->Asset.Get()!=Body->GetSkeletalMeshAsset()) return;
    if (ActiveSuit->Skin(Body,false)) ActiveSuit->Upload(SuitPiece.Get());
}

void UHccAvatarComponent::ReleaseSuit()
{
    if (IsValid(SuitPiece.Get())) SuitPiece->DestroyComponent();
    SuitPiece = nullptr;
    SuitRegions.clear();
    ActiveSuit.Reset();
    PendingSuit.Reset();
    RefreshMotionTick();
}
