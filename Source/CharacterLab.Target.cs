using UnrealBuildTool;

public class CharacterLabTarget : TargetRules
{
    public CharacterLabTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("CharacterLab");
    }
}
