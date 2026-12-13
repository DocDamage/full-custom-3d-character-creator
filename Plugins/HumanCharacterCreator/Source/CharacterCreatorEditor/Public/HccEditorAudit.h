#pragma once
#include "CoreMinimal.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "HccEditorAudit.generated.h"
class USkeletalMesh;

UCLASS()
class CHARACTERCREATOREDITOR_API UHccEditorAudit : public UBlueprintFunctionLibrary
{
    GENERATED_BODY()
public:
    /** Empty string on pass. Compares skeleton identity and every local rest transform. */
    UFUNCTION(BlueprintCallable, Category="Character Lab|Editor")
    static FString CheckStarterAsset(USkeletalMesh* Mesh, USkeletalMesh* Master, const FString& Part);
    /** Check a garment or armor piece's FBX shape list, allowing importer prefixes. */
    UFUNCTION(BlueprintCallable, Category="Character Lab|Editor")
    static FString CheckFitMorphs(USkeletalMesh* Mesh, const TArray<FString>& Targets);
};
