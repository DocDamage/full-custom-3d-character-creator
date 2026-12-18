// Included only from HccStyles.cpp. GPU body skinning remains separate from
// these cached local-space deformations of the mounted procedural sections.
struct FHccHandPose;
struct FHccMotionState
{
    TSharedPtr<FHccHandPose> Hands;
    TWeakObjectPtr<UStaticMeshComponent> Preview[2];
    struct FSource
    {
        hcc::motion::Point P, N;
        hcc::motion::Weight Influence;
    };
    struct FSection
    {
        TArray<FSource> Bind;
        TArray<FVector> Positions, Normals;
        TArray<FProcMeshTangent> Tangents;
    };
    struct FAttachment
    {
        hcc::motion::Rig Rig;
        TArray<FSection> Sections;
        bool bMoved = false;

        bool bHair=false;
        FVector LastHead=FVector::ZeroVector, Velocity=FVector::ZeroVector;
        FVector Offset=FVector::ZeroVector, Rate=FVector::ZeroVector;
        bool bSampled=false;

        void Bind(UProceduralMeshComponent* Piece, std::string_view Code, int32 Side, bool bCut)
        {
            bHair=bCut;
            double Width = 0., Drop=0.;
            for (int32 S=0; S<Piece->GetNumSections(); ++S)
                if (const auto* Section=Piece->GetProcMeshSection(S))
                    for (const auto& Vertex : Section->ProcVertexBuffer)
                    {
                        Width=FMath::Max(Width,FMath::Abs(double(Vertex.Position.X)));
                        Drop=FMath::Max(Drop,-double(Vertex.Position.Z));
                    }
            if (bCut && Drop<11.) return;
            if (!bCut)
            {
                Rig.build(Code,Side==1?-1:Side==2?1:0,Width);
                if (Rig.links<2) return;
            }
            Sections.SetNum(Piece->GetNumSections());
            for (int32 S=0; S<Sections.Num(); ++S)
            {
                const auto* Section=Piece->GetProcMeshSection(S);
                if (!Section) continue;
                auto& Data=Sections[S];
                const int32 Count=Section->ProcVertexBuffer.Num();
                Data.Bind.Reserve(Count);
                Data.Positions.SetNum(Count);
                Data.Normals.SetNum(Count);
                Data.Tangents.SetNum(Count);
                for (int32 I=0; I<Count; ++I)
                {
                    const auto& V=Section->ProcVertexBuffer[I];
                    const hcc::motion::Point P{V.Position.X,V.Position.Z,-V.Position.Y};
                    const double Tip=FMath::Clamp((-P.y-7.)/FMath::Max(8.,Drop-7.),0.,1.);
                    Data.Bind.Add(FSource{P,{V.Normal.X,V.Normal.Z,-V.Normal.Y},
                        bCut ? hcc::motion::Weight{0,Tip*Tip} : Rig.weight(P,I,Count)});
                }
            }
        }

        void Swing(UProceduralMeshComponent* Piece,double Dt,bool bPlaying)
        {
            if (!bPlaying && !bMoved) { bSampled=false; return; }
            if (Dt<=.0001) return;
            const auto Transform=Piece->GetComponentTransform();
            const FVector Head=Transform.TransformPosition(FVector(0.,0.,-12.));
            const auto Speed=bSampled ? (Head-LastHead)/Dt : FVector::ZeroVector;
            const auto Impulse=Transform.InverseTransformVector(Speed-Velocity).GetClampedToMaxSize(24.);
            LastHead=Head; Velocity=Speed; bSampled=bPlaying;
            if (bPlaying)
            {
                Rate-=Impulse*.48;
                Rate.Z=0.;
                // Substeps keep the damped spring stable on low frame rates.
                const int32 Steps=FMath::CeilToInt(Dt*120.);
                for (int32 I=0;I<Steps;++I)
                {
                    Rate-=(Offset*90.+Rate*11.)*(Dt/Steps);
                    Offset=(Offset+Rate*(Dt/Steps)).GetClampedToMaxSize(3.5);
                }
            }
            else Offset=Rate=Velocity=FVector::ZeroVector;
            bMoved=bPlaying;
            for (int32 S=0; S<Sections.Num(); ++S)
            {
                auto& Data=Sections[S];
                if (Data.Bind.IsEmpty()) continue;
                for (int32 I=0; I<Data.Bind.Num(); ++I)
                {
                    const auto& Src=Data.Bind[I];
                    Data.Positions[I]=FVector(Src.P.x,-Src.P.z,Src.P.y)+Offset*Src.Influence.mix;
                }
                Piece->UpdateMeshSection(S,Data.Positions,TArray<FVector>(),TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>());
            }
        }

        void Update(UProceduralMeshComponent* Piece,hcc::motion::Playback Play,double Phase)
        {
            if (Play.amount==0. && !bMoved) return;
            bMoved=Play.amount>0.;
            if (bMoved) Rig.evaluate(Play,Phase);
            for (int32 S=0; S<Sections.Num(); ++S)
            {
                auto& Data=Sections[S];
                if (Data.Bind.IsEmpty()) continue;
                for (int32 I=0; I<Data.Bind.Num(); ++I)
                {
                    const auto& Source=Data.Bind[I];
                    const auto P=bMoved ? Rig.position(Source.P,Source.Influence) : Source.P;
                    const auto N=bMoved ? Rig.direction(Source.N,Source.Influence) : Source.N;
                    Data.Positions[I]=FVector(P.x,-P.z,P.y);
                    Data.Normals[I]=FVector(N.x,-N.z,N.y).GetSafeNormal();
                    FVector X,Y;
                    Data.Normals[I].FindBestAxisVectors(X,Y);
                    Data.Tangents[I]=FProcMeshTangent(X,false);
                }
                Piece->UpdateMeshSection(S,Data.Positions,Data.Normals,TArray<FVector2D>(),TArray<FColor>(),Data.Tangents);
            }
        }
    };

    TMap<FString,FAttachment> Pieces;
    hcc::motion::Body Body=hcc::motion::Body::Rest;
    hcc::motion::Playback Wings, Tail;
    double WingPhase=0., TailPhase=0.;
};

void UHccAvatarComponent::SetAccessoryBodyMotion(FName Action)
{
    if (!AccessoryMotion) AccessoryMotion=MakeShared<FHccMotionState>();
    using EBody=hcc::motion::Body;
    AccessoryMotion->Body=Action==FName(TEXT("Walk")) ? EBody::Walk :
        Action==FName(TEXT("Idle")) ? EBody::Idle : EBody::Rest;
    RefreshMotionTick();
}

bool UHccAvatarComponent::SetAccessoryPlayback(bool bWings,FName Mode,float Speed,float Amount)
{
    if (!FMath::IsFinite(Speed) || !FMath::IsFinite(Amount)) return false;
    using EAction=hcc::motion::Action;
    EAction Selected;
    if (Mode==FName(TEXT("Auto"))) Selected=EAction::Auto;
    else if (Mode==FName(TEXT("Still"))) Selected=EAction::Still;
    else if (bWings && Mode==FName(TEXT("Glide"))) Selected=EAction::Glide;
    else if (bWings && Mode==FName(TEXT("Flap"))) Selected=EAction::Flap;
    else if (bWings && Mode==FName(TEXT("Flutter"))) Selected=EAction::Flutter;
    else if (!bWings && Mode==FName(TEXT("Sway"))) Selected=EAction::Sway;
    else if (!bWings && Mode==FName(TEXT("Wag"))) Selected=EAction::Wag;
    else if (!bWings && Mode==FName(TEXT("Swim"))) Selected=EAction::Swim;
    else return false;
    if (!AccessoryMotion) AccessoryMotion=MakeShared<FHccMotionState>();
    auto& Play=bWings ? AccessoryMotion->Wings : AccessoryMotion->Tail;
    Play={Selected,FMath::Clamp(Speed,.25f,2.f),FMath::Clamp(Amount,0.f,1.5f)};
    RefreshMotionTick();
    return true;
}

void UHccAvatarComponent::RefreshMotionTick()
{
    bool bMoving=ActiveSuit.IsValid();
    if (AccessoryMotion)
    {
        const auto& State=*AccessoryMotion;
        for (const auto& Pair : State.Pieces)
        {
            if (Pair.Value.bHair)
            {
                bMoving|=Pair.Value.bMoved || State.Body!=hcc::motion::Body::Rest;
                continue;
            }
            const bool bWing=Pair.Value.Rig.side!=0;
            const auto Play=(bWing ? State.Wings : State.Tail).resolved(bWing,State.Body);
            // Leave one update to return a stopped part to its rest mesh.
            bMoving|=Pair.Value.bMoved || Play.amount>0.;
        }
    }
    if (IsComponentTickEnabled()!=bMoving) SetComponentTickEnabled(bMoving);
}

void UHccAvatarComponent::TickAccessoryMotion(float DeltaTime)
{
    if (!AccessoryMotion || AccessoryMotion->Pieces.IsEmpty()) return;
    auto& State=*AccessoryMotion;
    const auto Wings=State.Wings.resolved(true,State.Body), Tail=State.Tail.resolved(false,State.Body);
    const double Step=hcc::motion::tau*FMath::Clamp(double(DeltaTime),0.,.05);
    State.WingPhase=std::fmod(State.WingPhase+Wings.speed*Step,hcc::motion::tau);
    State.TailPhase=std::fmod(State.TailPhase+Tail.speed*Step,hcc::motion::tau);
    for (auto& Pair : State.Pieces)
    {
        auto* Component=StylePieces.FindRef(Pair.Key).Get();
        if (!IsValid(Component)) continue;
        if (Pair.Value.bHair)
        {
            Pair.Value.Swing(Component,FMath::Clamp(double(DeltaTime),0.,.05),State.Body!=hcc::motion::Body::Rest);
            continue;
        }
        const bool bWing=Pair.Value.Rig.side!=0;
        Pair.Value.Update(Component,bWing ? Wings : Tail,bWing ? State.WingPhase : State.TailPhase);
    }
    RefreshMotionTick();
}
