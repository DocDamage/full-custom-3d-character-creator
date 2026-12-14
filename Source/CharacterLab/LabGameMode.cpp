#include "LabGameMode.h"
#include "HccAvatarComponent.h"
#include "HccPanel.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimBlueprintGeneratedClass.h"
#include "Animation/AnimInstance.h"
#include "UObject/UnrealType.h"
#include "Engine/AssetManager.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StreamableManager.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/PointLight.h"
#include "Engine/World.h"
#include "InputCoreTypes.h"
#include "Widgets/SWidget.h"
#include "Modules/ModuleManager.h"
#include "Misc/PackageName.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, CharacterLab, "CharacterLab");

ALabGameMode::ALabGameMode()
{
    PlayerControllerClass = ALabController::StaticClass();
    DefaultPawnClass = nullptr;
}

void ALabController::BeginPlay()
{
    Super::BeginPlay();
    if (!IsLocalController() || !GetWorld()->GetGameViewport()) return;
    auto* Model = GetWorld()->SpawnActor<AActor>();
    Avatar = NewObject<UHccAvatarComponent>(Model);
    Model->SetRootComponent(Avatar);
    Avatar->RegisterComponent();
    PreviewCamera = GetWorld()->SpawnActor<ACameraActor>();
    PreviewCamera->GetCameraComponent()->bConstrainAspectRatio = false;
    PreviewCamera->GetCameraComponent()->SetFieldOfView(62.f);
    PreviewCamera->GetCameraComponent()->PostProcessSettings.bOverride_AutoExposureMethod = true;
    PreviewCamera->GetCameraComponent()->PostProcessSettings.AutoExposureMethod = AEM_Manual;
    PreviewCamera->GetCameraComponent()->PostProcessSettings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
    PreviewCamera->GetCameraComponent()->PostProcessSettings.AutoExposureApplyPhysicalCameraExposure = false;
    bAutoManageActiveCameraTarget = false;
    SetViewTarget(PreviewCamera);
    auto Light = [this](FVector Position, FLinearColor Color, float Candelas) {
        auto* Actor=GetWorld()->SpawnActor<APointLight>(Position,FRotator::ZeroRotator);
        auto* C=CastChecked<UPointLightComponent>(Actor->GetLightComponent());
        C->SetMobility(EComponentMobility::Movable);
        C->SetAttenuationRadius(630.f);
        C->SetLightColor(Color);
        C->SetIntensityUnits(ELightUnits::Candelas);
        C->SetIntensity(Candelas);
        return Actor;
    };
    KeyLight = Light({170,-145,235},FLinearColor(1.f,.90f,.81f),6.5f);
    Light({95,170,140},FLinearColor(.62f,.8f,1.f),3.f);
    Light({-120,95,190},FLinearColor(.8f,.92f,1.f),6.f);
    Frame(TEXT("Front"));
    Avatar->OnSettled.AddUObject(this,&ALabController::OnLook);
    Panel = HccPanel::Create(Avatar,FHccViewAction::CreateUObject(this,&ALabController::Frame));
    GetWorld()->GetGameViewport()->AddViewportWidgetContent(Panel.ToSharedRef());
    bShowMouseCursor = true;
    SetInputMode(FInputModeGameAndUI().SetWidgetToFocus(Panel).SetHideCursorDuringCapture(false));
}

void ALabController::OnLook(bool bOk)
{
    if (bOk && Motion != TEXT("Rest")) PlayMotion();
    if (bOk && bClose) Frame(TEXT("Face"));
}

void ALabController::PlayMotion()
{
    const bool bCustom=Motion.StartsWith(TEXT("Clip/"));
    Avatar->SetAccessoryBodyMotion(bCustom ? FName(TEXT("Idle")) : FName(*Motion));
    const auto Token = ++MotionSerial;
    if (MotionLoad) MotionLoad->CancelHandle();
    MotionLoad.Reset();
    auto* Part = Avatar->GetBody();
    if (!Part) return;
    if (Motion == TEXT("Rest"))
    {
        Part->SetAnimationMode(EAnimationMode::AnimationSingleNode);
        Part->SetAnimation(nullptr);
        return;
    }
    const FString Profile = Part->GetSkeletalMeshAsset()->GetName().RightChop(3);
    const FString Name = bCustom ? Motion.RightChop(5) : TEXT("A_")+Profile+TEXT("_")+Motion;
    const FString Base=bCustom ? TEXT("/Game/CharacterLab/Animations/") : TEXT("/HumanCharacterCreator/Characters/");
    const FSoftObjectPath Address(Base+Profile+TEXT("/")+Name+TEXT(".")+Name);
    if (bCustom && !FPackageName::DoesPackageExist(Address.GetLongPackageName()))
    {
        Motion=TEXT("Rest");
        PlayMotion();
        return;
    }
    // Keep the same animation instance across Idle and Walk to preserve the
    // crossfade and phase. Imported clips still have a direct playback path.
    const FString GraphName=TEXT("ABP_")+Profile;
    const FSoftObjectPath Graph(TEXT("/Game/CharacterLab/Rigging/")+GraphName+TEXT(".")+GraphName+TEXT("_C"));
    const bool bUseGraph=!bCustom && FPackageName::DoesPackageExist(Graph.GetLongPackageName());
    TArray<FSoftObjectPath> Assets{Address};
    if (bUseGraph) Assets.Add(Graph);
    const TWeakObjectPtr<USkeletalMeshComponent> WeakBody(Part);
    auto Callback=FStreamableDelegate::CreateWeakLambda(this, [this,Token,Address,WeakBody,Graph,bUseGraph](){
        if (Token != MotionSerial || !WeakBody.IsValid() || Avatar->GetBody()!=WeakBody.Get()) return;
        if (bUseGraph)
        {
            auto* Class=Cast<UAnimBlueprintGeneratedClass>(Graph.ResolveObject());
            if (Class && Class->TargetSkeleton.Get()==WeakBody->GetSkeletalMeshAsset()->GetSkeleton())
            {
                if (auto* Walking=FindFProperty<FBoolProperty>(Class,TEXT("bWalking")))
                {
                    WeakBody->SetAnimInstanceClass(Class);
                    auto* Instance=WeakBody->GetAnimInstance();
                    if (Instance && Instance->IsA(Class))
                    {
                        Walking->SetPropertyValue_InContainer(Instance,Motion==TEXT("Walk"));
                        MotionLoad.Reset();
                        return;
                    }
                }
            }
        }
        auto* Anim = Cast<UAnimSequence>(Address.ResolveObject());
        if (Anim && Anim->GetSkeleton()==WeakBody->GetSkeletalMeshAsset()->GetSkeleton())
            WeakBody->PlayAnimation(Anim,true);
        else
            UE_LOG(LogTemp,Error,TEXT("Missing or incompatible clip %s"),*Address.ToString());
        MotionLoad.Reset();
    });
    MotionLoad=UAssetManager::GetStreamableManager().RequestAsyncLoad(MoveTemp(Assets),MoveTemp(Callback));
}

void ALabController::Frame(FString View)
{
    if (View==TEXT("Idle") || View==TEXT("Walk") || View==TEXT("Rest") || View.StartsWith(TEXT("Clip/")))
    {
        Motion = View;
        PlayMotion();
        return;
    }
    if (View==TEXT("Light"))
    {
        bWarm=!bWarm;
        KeyLight->GetLightComponent()->SetLightColor(bWarm ? FLinearColor(1.f,.63f,.40f) : FLinearColor(1.f,.90f,.81f));
        return;
    }
    if (View!=TEXT("Side"))
    {
        bChest=View==TEXT("Chest");
        bRear=View==TEXT("Rear");
    }
    bClose=View==TEXT("Face") || View==TEXT("Rear scalp");
    Turn=View==TEXT("Side")?90.f:(View==TEXT("Back") || View==TEXT("Rear scalp") || bRear)?180.f:View==TEXT("Iso")?45.f:0.f;
    PitchAngle=View==TEXT("Iso")?35.264f:0.f;
    Vertical=0.f;
    UpdateFraming();
    int32 Width=0, Height=0;
    GetViewportSize(Width,Height);
    const float Aspect=Height > 0 ? float(Width)/float(Height) : 16.f/9.f;
    Radius=bClose ? 67.f : (bChest || bRear) ? FMath::Max(96.f,68.f*Aspect) : FMath::Max(330.f,235.f*Aspect);
    auto* Lens=PreviewCamera->GetCameraComponent();
    Lens->SetProjectionMode(View==TEXT("Iso") ? ECameraProjectionMode::Orthographic : ECameraProjectionMode::Perspective);
    PlaceCamera();
}

bool ALabController::UpdateFraming()
{
    if (!Avatar) return false;
    const auto& Size = Avatar->GetPreviewFrame();
    // Use fixed framing for ordinary sizing. Above 190 cm, ease the camera
    // back gradually so stature still changes the apparent height on screen.
    const float NeutralScale=(bChest || bRear) ? Size.bodyScale : bClose ? FMath::Max(.35f, Size.headScale) :
        1.f+FMath::Max(0.f,Size.crown-190.f)/230.f;
    const float Scale=(bChest || bRear || bClose) ? NeutralScale :
        FMath::Max(NeutralScale,Avatar->AccessoryScale());
    const float Z=bChest ? Size.chestCenter : bRear ? Size.rearCenter : bClose ? Size.faceCenter : 90.f*NeutralScale;
    if (Scale==FrameScale && Z==FocusHeight && FrontYaw==Avatar->FacingYaw()) return false;
    FrontYaw=Avatar->FacingYaw();
    FrameScale=Scale;
    FocusHeight=Z;
    return true;
}

void ALabController::PlaceCamera()
{
    const FVector Focus(0,0,FocusHeight+Vertical*FrameScale);
    const auto Eye=Focus+FRotator(PitchAngle,Turn+FrontYaw,0).Vector()*(Radius*FrameScale);
    PreviewCamera->SetActorLocationAndRotation(Eye,(Focus-Eye).Rotation());
    PreviewCamera->GetCameraComponent()->SetOrthoWidth(1.2f*Radius*FrameScale);
}

void ALabController::PlayerTick(float DeltaTime)
{
    Super::PlayerTick(DeltaTime);
    if (!PreviewCamera) return;
    const bool bReframe=UpdateFraming();
    float DX=0,DY=0;
    if (IsInputKeyDown(EKeys::RightMouseButton)) GetInputMouseDelta(DX,DY);
    const float Zoom = (WasInputKeyJustPressed(EKeys::MouseScrollDown) ? 1.f : 0.f)
        - (WasInputKeyJustPressed(EKeys::MouseScrollUp) ? 1.f : 0.f);
    const float Spin = GetInputAnalogKeyState(EKeys::Gamepad_RightX);
    if (bReframe || DX || DY || Zoom || FMath::Abs(Spin)>.18f)
    {
        Turn+=DX*.6f+Spin*120.f*DeltaTime;
        Vertical=FMath::Clamp(Vertical+DY*.25f,-200.f,230.f);
        Radius=FMath::Clamp(Radius*(1.f+.10f*Zoom),36.f,1600.f);
        PlaceCamera();
    }
}

void ALabController::EndPlay(const EEndPlayReason::Type Reason)
{
    ++MotionSerial;
    if (MotionLoad) MotionLoad->CancelHandle();
    MotionLoad.Reset();
    if (Panel && GetWorld() && GetWorld()->GetGameViewport())
        GetWorld()->GetGameViewport()->RemoveViewportWidgetContent(Panel.ToSharedRef());
    Panel.Reset();
    Super::EndPlay(Reason);
}
