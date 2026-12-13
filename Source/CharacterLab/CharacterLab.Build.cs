using UnrealBuildTool;

public class CharacterLab : ModuleRules
{
    public CharacterLab(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "CharacterCreatorRuntime", "CharacterCreatorUI" });
        PrivateDependencyModuleNames.AddRange(new string[] { "Slate", "SlateCore", "InputCore" });
    }
}
