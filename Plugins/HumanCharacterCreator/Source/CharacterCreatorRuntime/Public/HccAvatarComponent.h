#pragma once

#include "CoreMinimal.h"
#include "Engine/StreamableManager.h"
#include "Components/SceneComponent.h"
#include "HccStarter.h"
#include "HccAvatarComponent.generated.h"

class USkeletalMeshComponent;
class USkeletalMesh;
class UProceduralMeshComponent;
class UMaterialInterface;
struct FHccStyleStaging;
struct FHccSuitState;
struct FHccMotionState;
struct FHccRuntimeState;

DECLARE_MULTICAST_DELEGATE_OneParam(FHccBuildEvent, bool);

/** Owns one modular preview, including optional strand, cloth and generated parts. */
UCLASS(ClassGroup=(Character), meta=(BlueprintSpawnableComponent))
class CHARACTERCREATORRUNTIME_API UHccAvatarComponent : public USceneComponent
{
    GENERATED_BODY()
public:
    UHccAvatarComponent();
    // The owner can bind this before the initial request. Check GetBuildStatus on failure.
    FHccBuildEvent OnSettled;
    UFUNCTION(BlueprintCallable, Category="Appearance")
    bool ApplyPresetText(const FString& Text);
    UFUNCTION(BlueprintPure, Category="Appearance")
    FString GetBuildStatus() const { return Status; }
    UFUNCTION(BlueprintPure, Category="Appearance")
    USkeletalMeshComponent* GetBody() const;
    UFUNCTION(BlueprintCallable, Category="Appearance")
    bool SetExpression(FName Channel, float Strength);

    /** Preview settings are local to the avatar. Choose Auto or Still, or a named wing or tail action. */
    UFUNCTION(BlueprintCallable, Category="Appearance|Motion")
    bool SetAccessoryPlayback(bool bWings, FName Mode, float Speed = 1.0f, float Amount = 1.0f);
    /** Pass the active body action, Rest, Idle or Walk, to drive Auto playback. */
    UFUNCTION(BlueprintCallable, Category="Appearance|Motion")
    void SetAccessoryBodyMotion(FName Action);

    bool RequestLook(const hcc::Appearance& Look);
    bool IsReadyFor(const hcc::Appearance& Look) const;
    const hcc::StarterFrame& GetPreviewFrame() const { return PreviewFrame; }
    float FacingYaw() const { return FrontYaw; }
    float AccessoryScale() const { return WingFraming; }
    bool IsBuilding() const { return PendingLoad || ActiveToken != 0; }
    static FString MeshPath(const std::string& Profile, const std::string& Part);
    static FString CheckMesh(USkeletalMesh* Mesh, const std::string& Part);
    static FName ResolveMorph(USkeletalMesh* Mesh, const std::string& Id);

protected:
    virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    virtual void OnComponentDestroyed(bool bDestroyingHierarchy) override;
private:
    UPROPERTY(Transient) TArray<TObjectPtr<USkeletalMeshComponent>> Parts;
    // Each active mount or moving wing side owns one reusable mesh.
    UPROPERTY(Transient) TMap<FString,TObjectPtr<UProceduralMeshComponent>> StylePieces;
    UPROPERTY(Transient) TObjectPtr<UMaterialInterface> StyleSurface = nullptr;
    UPROPERTY(Transient) TObjectPtr<UMaterialInterface> StyleGlass = nullptr;
    TSharedPtr<FHccStyleStaging> PendingStyles;
    FString PrepareStyles(const hcc::Appearance& Look, USkeletalMesh* Body);
    void ApplyStyles(const hcc::Appearance& Look, const hcc::StarterPose& Pose);
    void ReleaseStyles();
    TSharedPtr<FHccMotionState> AccessoryMotion;
    void RefreshMotionTick();
    void TickAccessoryMotion(float DeltaTime);
    UPROPERTY(Transient) TMap<FString,TObjectPtr<UMaterialInterface>> ShaderParents;
    FLinearColor ShaderLeft=FLinearColor(1,0,0), ShaderFront=FLinearColor(0,-1,0), ShaderOrigin=FLinearColor::Black;
    float ShaderAxisZ=1.f;
    bool bShaderFallback=false;
    std::vector<std::string> SuitRegions;
    std::optional<hcc::Appearance> LoadingLook;
    void ResolveShaderBasis(bool bMale);
    void ApplyShader(const hcc::Appearance& Look);
    // Stage each outfit layer and material for the
    // next selection separately so failed imports preserve the live preview.
    UPROPERTY(Transient) TObjectPtr<UProceduralMeshComponent> SuitPiece = nullptr;
    TSharedPtr<FHccSuitState> PendingSuit;
    TSharedPtr<FHccSuitState> ActiveSuit;
    FString PrepareSuit(const hcc::Appearance& Look, USkeletalMesh* Asset);
    void ApplySuit(const hcc::StarterPose& Pose,unsigned GapMm);
    void ReleaseSuit();
    // One resolved morph name per component, rebuilt when the meshes change.
    std::map<std::string,TArray<FName>> MorphNames;
    TSharedPtr<FStreamableHandle> PendingLoad;
    hcc::BuildQueue Queue;
    hcc::Appearance Shown;
    hcc::StarterFrame PreviewFrame;
    float FrontYaw = 0.f;
    float WingFraming = 1.f;
    float ExpressionScale = 1.f;
    TMap<FName, float> Face;
    FString Status;
    uint64 ActiveToken = 0;
    bool bClosed = false;
    void Next();
    void Loaded(const hcc::Request& Job, const TArray<FSoftObjectPath>& Paths);
    TSharedPtr<FHccRuntimeState> Runtime;
    void Generate(const hcc::Request& Job,const TArray<FSoftObjectPath>& Paths);
    void Assemble(const hcc::Request& Job,const TArray<FSoftObjectPath>& Paths,bool bGenerated);
    void ApplyRuntime(const hcc::Appearance& Look);
    void ReleaseRuntime();
    FString ReadyMessage() const;
    void Shutdown();
    void ApplyFinish(const hcc::Appearance& Look);
    void ApplyValues(const hcc::Appearance& Look);
};
