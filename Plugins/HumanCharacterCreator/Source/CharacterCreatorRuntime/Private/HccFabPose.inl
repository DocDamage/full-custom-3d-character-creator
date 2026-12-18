// Fitted against the skinned finger samples in the two imported reference poses.
// Position and scale are always rebuilt from the selected look, never accumulated.
namespace HccFabPose
{
using HccStyleRuntime::FStyleBasis;

inline double Size(const hcc::StarterPose& Pose)
{
    const auto Value=[&Pose](const char* Key){
        const auto It=Pose.weights.find(Key);
        return It==Pose.weights.end() ? 0. : static_cast<double>(It->second);
    };
    return 1.+2.45*Value("HandSize")-.72*Value("HandSizeSmall");
}

inline FTransform Placement(const HccFab::FEntry& Item, const FVector& Palm,
                            const hcc::StarterPose& Pose, const FStyleBasis& Basis)
{
    const double* Q=Item.Rotation;
    const double* P=Item.Anchor;
    // The calibrated FBX frame faces +Y. Undo its original yaw, then use
    // this component's import basis. Reflect X only if handedness changed.
    const FQuat Frame=Basis.Yaw*FQuat(FVector::UpVector,UE_DOUBLE_PI);
    const double Sign=Basis.bFlipX ? 1. : -1.;
    const FQuat Turn=Frame*FQuat(Q[0],Sign*Q[1],Sign*Q[2],Q[3]).GetNormalized();
    const FVector Scale=FVector(Sign,1.,1.)*(Item.Scale*Size(Pose));
    const FVector Offset=Turn.RotateVector(FVector(P[0],P[1],P[2])*Scale);
    return FTransform(Turn,Palm-Offset,Scale);
}

// First knuckle pivots relative to the posed palm, left then right.
static constexpr double Female[10][3] = {
    {-1.229922,-1.377678,5.457608},
    {1.203035,3.06548,2.249479},
    {2.657317,1.376943,1.351442},
    {3.325869,-0.181107,0.711904},
    {3.471662,-1.946389,0.018861},
    {1.229924,-1.377665,5.457616},
    {-1.203042,3.065511,2.249488},
    {-2.657331,1.376961,1.351445},
    {-3.325884,-0.181092,0.711924},
    {-3.471658,-1.946372,0.018866},
};
static constexpr double Male[10][3] = {
    {-1.659749,-2.181134,6.262374},
    {1.241969,3.476169,2.860088},
    {3.040402,1.599309,1.579966},
    {3.878527,-0.260819,0.689179},
    {4.031393,-2.367364,-0.349271},
    {1.659734,-2.18113,6.262352},
    {-1.241977,3.476163,2.860065},
    {-3.04041,1.599305,1.579938},
    {-3.878509,-0.260818,0.689148},
    {-4.031378,-2.36735,-0.349304},
};

inline FTransform FingerAdjustment(const HccFab::FEntry& Item,bool bMale,int32 Digit,
                                   const FVector& Origin,double HandScale,const FStyleBasis& Basis)
{
    const double* P=(bMale ? Male : Female)[Digit+(Item.bLeft ? 0 : 5)];
    const FVector Pivot=Origin+Basis.Align(FTransform(FVector(P[0],-P[1],P[2]))).GetTranslation()*HandScale;
    const FVector Axis=Basis.Align(FTransform(FVector(Item.bLeft ? -.38 : .38,-.85,.38))).GetTranslation().GetSafeNormal();
    const double Angle=(bMale ? Item.Male : Item.Female)[Digit];
    const FQuat Curl(Axis,Basis.bFlipX ? Angle : -Angle);
    return FTransform(Curl,Pivot-Curl.RotateVector(Pivot));
}
}
