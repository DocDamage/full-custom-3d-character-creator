// Included once by HccStyles.cpp. The pose belongs to one preview component.
// Never modify the mesh, animation sequence or reference skeleton.
#include "HccFabPose.inl"

namespace HccHandData
{
struct FHandKey
{
    const TCHAR* Bone;
    FQuat Rotation;
    FVector Offset;
};
#include "HccHandKeys.inl"
}

struct FHccHandPose
{
    struct FJoint
    {
        int32 Bone;
        int32 Wrist;
        FTransform Relative;
    };
    TWeakObjectPtr<USkeletalMeshComponent> Leader;
    FDelegateHandle Listener;
    TArray<FJoint> Joints;

    ~FHccHandPose()
    {
        if (auto* Mesh=Leader.Get(); Mesh && Listener.IsValid())
            Mesh->UnregisterOnBoneTransformsFinalizedDelegate(Listener);
    }

    void Apply()
    {
        auto* Mesh=Leader.Get();
        if (!Mesh || Joints.IsEmpty()) return;
        check(IsInGameThread());
        // Finalization is synchronous on the game thread after parallel
        // evaluation has completed. The editable buffer is the *next* frame
        // here. Never disable double buffering or replace the animation pose.
        const auto& Final=Mesh->GetComponentSpaceTransforms();
        for (const auto& Joint : Joints)
            if (Final.IsValidIndex(Joint.Wrist) && Final.IsValidIndex(Joint.Bone))
            {
                // The component owns mutable transforms. Its finalized view
                // exposes const elements only. Limit writes to these digits
                // on the avatar's own leader in this callback.
                auto& Digit=const_cast<FTransform&>(Final[Joint.Bone]);
                Digit=Joint.Relative*Final[Joint.Wrist];
            }
    }

    static void Update(TSharedPtr<FHccHandPose>& Owner, USkeletalMeshComponent* Mesh,
                       const hcc::Appearance& Look, const hcc::StarterPose& Pose,
                       const HccStyleRuntime::FStyleBasis& Basis, bool bLeft, bool bRight,
                       const HccFab::FEntry* LeftItem, const HccFab::FEntry* RightItem)
    {
        using namespace HccStyleRuntime;
        if (Owner && Owner->Leader.Get()!=Mesh) Owner.Reset();
        if (!Owner)
        {
            Owner=MakeShared<FHccHandPose>();
            Owner->Leader=Mesh;
            Owner->Listener=Mesh->RegisterOnBoneTransformsFinalizedDelegate(
                FOnBoneTransformsFinalizedMultiCast::FDelegate::CreateSP(Owner.ToSharedRef(),&FHccHandPose::Apply));
        }
        auto* Asset=Mesh->GetSkeletalMeshAsset();
        const auto& Skeleton=Asset->GetRefSkeleton();
        Owner->Joints.Reset(30);
        const double Size=HccFabPose::Size(Pose);
        const auto& Keys=Look.profile=="Male" ? HccHandData::Current::MalePose : HccHandData::Current::FemalePose;
        for (const bool bIsLeft : {false,true})
        {
            if (bIsLeft ? !bLeft : !bRight) continue;
            const FName WristName(bIsLeft ? TEXT("wrist_L") : TEXT("wrist_R"));
            const int32 Wrist=Skeleton.FindBoneIndex(WristName);
            if (Wrist==INDEX_NONE) continue;
            const auto WristRest=BindPose(Asset,WristName);
            const FVector Origin=Basis.Align(VaultPlacement(Look,Pose,bIsLeft?"Shield":"Prop")).GetTranslation();
            for (const auto& Key : Keys)
            {
                if (FCString::Strstr(Key.Bone,bIsLeft ? TEXT("_L") : TEXT("_R"))==nullptr) continue;
                const FName Name(Key.Bone);
                const int32 Index=Skeleton.FindBoneIndex(Name);
                if (Index==INDEX_NONE) continue;
                // Convert the authored rotation and offset through the same
                // reference basis as the palm marker, including reflection.
                const auto& Q=Key.Rotation;
                FQuat Turn(Q.X,-Q.Z,Q.Y,Q.W);
                if (Basis.bFlipX) { Turn.Y=-Turn.Y; Turn.Z=-Turn.Z; }
                Turn=(Basis.Yaw*Turn*Basis.Yaw.Inverse()).GetNormalized();
                const auto& V=Key.Offset;
                const FVector Delta=Basis.Align(FTransform(FVector(V.X,-V.Z,V.Y))).GetTranslation()*Size;
                const FTransform Deform(Turn,Origin-Turn.RotateVector(Origin)+Delta);
                auto Posed=BindPose(Asset,Name)*Deform;
                if (const auto* Item=bIsLeft ? LeftItem : RightItem)
                {
                    // All three bones of a digit rotate about the same first joint.
                    const int32 Digit=Key.Bone[6]-TEXT('1');
                    if (Digit>=0 && Digit<5)
                        Posed=Posed*HccFabPose::FingerAdjustment(*Item,Look.profile=="Male",Digit,Origin,Size,Basis);
                }
                Owner->Joints.Add(FJoint{Index,Wrist,Posed.GetRelativeTransform(WristRest)});
            }
        }
        // Reset inactive fingers even if a stationary preview never ticks again.
        Mesh->RefreshBoneTransforms();
    }
};
