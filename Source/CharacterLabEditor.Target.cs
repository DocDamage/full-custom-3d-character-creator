using UnrealBuildTool;

public class CharacterLabEditorTarget : TargetRules
{
    public CharacterLabEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("CharacterLab");
    }
}
