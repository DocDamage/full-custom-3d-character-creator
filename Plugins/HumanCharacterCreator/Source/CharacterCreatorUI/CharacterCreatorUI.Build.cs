using UnrealBuildTool;

public class CharacterCreatorUI : ModuleRules
{
    public CharacterCreatorUI(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "CharacterCreatorRuntime", "Slate", "SlateCore" });
        PrivateDependencyModuleNames.AddRange(new string[] { "InputCore" });
    }
}
