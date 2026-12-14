using UnrealBuildTool;

public class CharacterCreatorRuntime : ModuleRules
{
    public CharacterCreatorRuntime(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine" });
        PrivateDependencyModuleNames.AddRange(new string[] {
            "ProceduralMeshComponent", "CustomizableObject", "ChaosClothAssetEngine",
            "HairStrandsCore", "RHI", "RenderCore", "Renderer", "MeshDescription"
        });
    }
}
