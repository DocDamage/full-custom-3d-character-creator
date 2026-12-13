#include "LabGameMode.h"
#include "HccAvatarComponent.h"
#include "HccPanel.h"
#include "Animation/AnimSequence.h"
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

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, CharacterLab, "CharacterLab");

ALabGameMode::ALabGameMode()
{
    PlayerControllerClass = ALabController::StaticClass();
    DefaultPawnClass = nullptr;
    HUDClass = nullptr;
}

void ALabController::BeginPlay()
{
    Super::BeginPlay();
    if (!IsLocalController() || !GetWorld()->GetGameViewport()) return;
    auto* Model = GetWorld()->SpawnActor<AActor>();
    Avatar = NewObject<UHccAvatarComponent>(Model);
    Model->SetRootComponent(Avatar);
    Avatar->RegisterComponent();
    Camera = GetWorld()->SpawnActor<ACameraActor>();
    Camera->GetCameraComponent()->bConstrainAspectRatio = false;
    Camera->GetCameraComponent()->SetFieldOfView(62.f);
    Camera->GetCameraComponent()->PostProcessSettings.bOverride_AutoExposureMethod = true;
    Camera->GetCameraComponent()->PostProcessSettings.AutoExposureMethod = AEM_Manual;
    Camera->GetCameraComponent()->PostProcessSettings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
    Camera->GetCameraComponent()->PostProcessSettings.AutoExposureApplyPhysicalCameraExposure = false;
    bAutoManageActiveCameraTarget = false;
    SetViewTarget(Camera);
    auto Light = [this](FVector Position, FLinearColor Color, float Strength) {
        auto* Actor=GetWorld()->SpawnActor<APointLight>(Position,FRotator::ZeroRotator);
        auto* C=CastChecked<UPointLightComponent>(Actor->GetLightComponent());
        C->SetMobility(EComponentMobility::Movable);
        C->SetAttenuationRadius(630.f);
        C->SetLightColor(Color);
        C->SetIntensity(Strength);
        return Actor;
    };
    KeyLight = Light({170,-145,235},FLinearColor(1,.90,.81),24.f);
    Light({95,170,140},FLinearColor(.62,.8,1),12.f);
    Light({-120,95,190},FLinearColor(.8,.92,1),26.f);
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
    Avatar->SetAccessoryBodyMotion(FName(*Motion));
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
    const FString Name = TEXT("A_")+Profile+TEXT("_")+Motion;
    const FSoftObjectPath Address(TEXT("/HumanCharacterCreator/Characters/")+Profile+TEXT("/")+Name+TEXT(".")+Name);
    const TWeakObjectPtr<USkeletalMeshComponent> WeakBody(Part);
    auto Callback=FStreamableDelegate::CreateWeakLambda(this, [this,Token,Address,WeakBody](){
        if (Token != MotionSerial || !WeakBody.IsValid() || Avatar->GetBody()!=WeakBody.Get()) return;
        auto* Anim = Cast<UAnimSequence>(Address.ResolveObject());
        if (Anim && Anim->GetSkeleton()==WeakBody->GetSkeletalMeshAsset()->GetSkeleton())
            WeakBody->PlayAnimation(Anim,true);
        else
            UE_LOG(LogTemp,Error,TEXT("Missing or incompatible clip %s"),*Address.ToString());
        MotionLoad.Reset();
    });
    MotionLoad=UAssetManager::GetStreamableManager().RequestAsyncLoad(Address,MoveTemp(Callback));
}

void ALabController::Frame(FString View)
{
    if (View==TEXT("Idle") || View==TEXT("Walk") || View==TEXT("Rest"))
    {
        Motion = View;
        PlayMotion();
        return;
    }
    if (View==TEXT("Light"))
    {
        bWarm=!bWarm;
        KeyLight->GetLightComponent()->SetLightColor(bWarm ? FLinearColor(1,.63,.40) : FLinearColor(1,.90,.81));
        return;
    }
    if (View!=TEXT("Side"))
    {
        bChest=View==TEXT("Chest");
        bRear=View==TEXT("Rear");
    }
    bClose=View==TEXT("Face");
    Turn=View==TEXT("Side")?90.f:(View==TEXT("Back") || bRear)?180.f:View==TEXT("Iso")?45.f:0.f;
    PitchAngle=View==TEXT("Iso")?35.264f:0.f;
    Vertical=0.f;
    UpdateFraming();
    int32 Width=0, Height=0;
    GetViewportSize(Width,Height);
    const float Aspect=Height > 0 ? float(Width)/float(Height) : 16.f/9.f;
    Radius=bClose ? 67.f : (bChest || bRear) ? FMath::Max(96.f,68.f*Aspect) : FMath::Max(330.f,235.f*Aspect);
    auto* Lens=Camera->GetCameraComponent();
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
    Camera->SetActorLocationAndRotation(Eye,(Focus-Eye).Rotation());
    Camera->GetCameraComponent()->SetOrthoWidth(1.2f*Radius*FrameScale);
}

void ALabController::PlayerTick(float DeltaTime)
{
    Super::PlayerTick(DeltaTime);
    if (!Camera) return;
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
