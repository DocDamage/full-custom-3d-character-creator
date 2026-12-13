#pragma once
#include "CoreMinimal.h"
#include "Engine/StreamableManager.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/PlayerController.h"
#include "LabGameMode.generated.h"

class SWidget;
class ACameraActor;
class APointLight;
class UHccAvatarComponent;

UCLASS()
class ALabController final : public APlayerController
{
    GENERATED_BODY()
public:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    virtual void PlayerTick(float DeltaTime) override;
private:
    void Frame(FString View);
    void OnLook(bool bOk);
    void PlaceCamera();
    bool UpdateFraming();
    void PlayMotion();
    FString Motion = TEXT("Rest");
    TSharedPtr<FStreamableHandle> MotionLoad;
    uint64 MotionSerial = 0;
    UPROPERTY() TObjectPtr<ACameraActor> PreviewCamera;
    UPROPERTY() TObjectPtr<UHccAvatarComponent> Avatar;
    UPROPERTY() TObjectPtr<APointLight> KeyLight;
    TSharedPtr<SWidget> Panel;
    float FrontYaw = 0.f, Turn = 0.f, Vertical = 0.f, Radius = 325.f, PitchAngle = 0.f;
    float FocusHeight = 90.f, FrameScale = 1.f;
    bool bWarm = false, bClose = false, bChest = false, bRear = false;
};

UCLASS()
class ALabGameMode final : public AGameModeBase
{
    GENERATED_BODY()
public:
    ALabGameMode();
};
