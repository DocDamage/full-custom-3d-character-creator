#include "HccEditorAudit.h"
#include "HccAvatarComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Misc/AutomationTest.h"

FString UHccEditorAudit::CheckStarterAsset(USkeletalMesh* Mesh, USkeletalMesh* Master, const FString& Part)
{
    if (!IsValid(Mesh) || !IsValid(Master)) return TEXT("Missing input");
    const auto Problem = UHccAvatarComponent::CheckMesh(Mesh,TCHAR_TO_UTF8(*Part));
    if (!Problem.IsEmpty()) return Problem;
    if (Mesh->GetSkeleton() != Master->GetSkeleton()) return TEXT("Skeleton asset mismatch");
    const auto& A = Mesh->GetRefSkeleton();
    const auto& B = Master->GetRefSkeleton();
    if (!A.GetNum() || A.GetNum() != B.GetNum()) return TEXT("Bone count mismatch");
    for (int32 I=0; I<A.GetNum(); ++I)
    {
        if (A.GetBoneName(I) != B.GetBoneName(I) || A.GetParentIndex(I) != B.GetParentIndex(I) ||
            A.GetRefBonePose()[I].ContainsNaN() || !A.GetRefBonePose()[I].Equals(B.GetRefBonePose()[I],0.001f))
            return TEXT("Reference pose mismatch at ") + A.GetBoneName(I).ToString();
    }
    return {};
}

FString UHccEditorAudit::CheckFitMorphs(USkeletalMesh* Mesh, const TArray<FString>& Targets)
{
    if (!IsValid(Mesh) || Targets.IsEmpty()) return TEXT("Missing mesh or target list");
    for (const FString& Target : Targets)
        if (UHccAvatarComponent::ResolveMorph(Mesh,TCHAR_TO_UTF8(*Target)).IsNone())
            return TEXT("Missing or ambiguous fit morph ") + Target;
    return {};
}

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FHccAssetsTest, "CharacterLab.Content.SkeletalContract",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FHccAssetsTest::RunTest(const FString& Parameters)
{
    USkeletalMesh* Previous = nullptr;
    for (const auto& Profile : hcc::starter().profiles)
    {
        auto Load = [&Profile](const std::string& Part) {
            return LoadObject<USkeletalMesh>(nullptr,*UHccAvatarComponent::MeshPath(Profile,Part));
        };
        USkeletalMesh* Master = Load("Body");
        if (!TestNotNull(TEXT("Master"),Master)) return false;
        if (Previous && Previous->GetSkeleton()==Master->GetSkeleton())
            AddError(TEXT("Distinct reference poses unexpectedly share a skeleton"));
        Previous = Master;
        std::vector<std::string> Parts{"Body"};
        for (const auto& [Id,Item] : hcc::starter().items)
            if (hcc::meshSlot(Item.slot) && !hcc::findStyle(Id) && Item.profiles.contains(Profile)) Parts.push_back(Id);
        for (const auto& Part : Parts)
        {
            USkeletalMesh* Asset = Load(Part);
            const auto Error = UHccEditorAudit::CheckStarterAsset(Asset,Master,UTF8_TO_TCHAR(Part.c_str()));
            if (!Error.IsEmpty()) AddError(UHccAvatarComponent::MeshPath(Profile,Part) + TEXT(" ") + Error);
        }
    }
    return !HasAnyErrors();
}
#endif
