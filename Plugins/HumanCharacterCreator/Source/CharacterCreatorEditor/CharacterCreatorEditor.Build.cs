using UnrealBuildTool;

public class CharacterCreatorEditor : ModuleRules
{
    public CharacterCreatorEditor(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "CharacterCreatorRuntime" });
        PrivateDependencyModuleNames.AddRange(new string[] { "UnrealEd" });
    }
}
