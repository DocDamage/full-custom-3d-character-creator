#include "HccAvatarComponent.h"
#include "HccShaderSections.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Materials/Material.h"
#include "Misc/Paths.h"
#include "Misc/PackageName.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"

namespace HccShaderRuntime
{
#include "HccPortraits.inl"

static void SetSkin(UMaterialInstanceDynamic* MID, const hcc::Appearance& Look, float AxisZ)
{
    const auto Control=[&Look](const char* Key)
    {
        return float(hcc::studioValue(Look.render,Key));
    };
    const bool bMale=Look.profile=="Male";
    const auto It=Portraits.find(hcc::headId(Look));
    const float Gain=1.f-.8f*Look.materials.at("SkinTone");
    const auto Set=[MID](const TCHAR* Name,float X,float Y,float Z)
    {
        MID->SetVectorParameterValue(FName(Name),FLinearColor(X,Y,Z));
    };
    const auto Tint=hcc::skinTint(Look);
    Set(TEXT("SkinTint"),Tint[0],Tint[1],Tint[2]);
    Set(TEXT("Ref"),bMale?1.f:0.f,It!=Portraits.end() ? .01f*Control("Portrait") : 0.f,AxisZ);
    if (It!=Portraits.end())
    {
        const auto& P=It->second;
        Set(TEXT("SkinTint"),P.R*Gain/.64f,P.G*Gain/.4f,P.B*Gain/.3f);
        Set(TEXT("SampleTone"),P.R*Gain,P.G*Gain,P.B*Gain);
        Set(TEXT("Eye"),P.EyeX,P.EyeY,P.Gap);
        Set(TEXT("Mouth"),P.MouthX,P.MouthY,Gain);
        Set(TEXT("Bounds"),P.Top,P.Bottom,P.Width);
    }
    const auto Hair=hcc::styleId(Look,"Hair");
    const bool bStyled=!Hair.empty() && Hair!="Hair" && !hcc::hairCovered(Look);
    const unsigned Dye=hcc::styleValue(Look,"Dye",0x6c4030u);
    MID->SetVectorParameterValue(TEXT("RootDye"),FLinearColor::FromSRGBColor(
        FColor(uint8(Dye>>16),uint8(Dye>>8),uint8(Dye),255))*.63f);
    const float Finish=Control("Finish");
    Set(TEXT("Surface"),Finish,bStyled ? .01f*Control("Scalp") : 0.f,0.f);
    MID->SetScalarParameterValue(TEXT("SkinRoughness"),.01f*Control("Roughness"));
    MID->SetScalarParameterValue(TEXT("SkinMetal"),Finish==3.f ? .82f : 0.f);
    MID->SetScalarParameterValue(TEXT("Scatter"),Finish==3.f ? 0.f : .01f*Control("Scatter"));
    const float Height=bMale ? 173.04f : 158.98f;
    Set(TEXT("MarkA"),(Control("InkX")-50.f)*.64f,Height*.01f*Control("InkY"),.25f+.15f*Control("InkScale"));
    Set(TEXT("MarkB"),(Control("ScarX")-50.f)*.64f,Height*.01f*Control("ScarY"),.25f+.15f*Control("ScarScale"));
    const float A=UE_TWO_PI*.01f*Control("InkTurn"), B=UE_TWO_PI*.01f*Control("ScarTurn");
    Set(TEXT("OrientA"),FMath::Cos(A),FMath::Sin(A),.01f*Control("Ink"));
    Set(TEXT("OrientB"),FMath::Cos(B),FMath::Sin(B),.01f*Control("Scar"));
}
// Resolve material slots only within their owning piece, never across meshes.
static std::string Region(const std::string& Part,const std::string& Slot)
{
    if (Part=="Hair") return "Hair.Crop."+Slot;
    if (Part.starts_with("Outfit")) return "Clothing."+Part+"."+Slot;
    if (Part!="Body") return "Armor."+Part+"."+Slot;
    if (Slot=="Skin" || Slot=="SkinCovered") return "Body."+Slot;
    if (Slot=="Eyes") return "Eyes.Left";
    if (Slot.starts_with("Base")) return "Clothing.Base."+Slot;
    return "Face."+Slot;
}
static FLinearColor Accent(const hcc::ColorRule* Rule)
{
    if (!Rule || Rule->mode=="Monochrome") return FLinearColor(-2,0,0,1);
    if (Rule->mode=="Original") return FLinearColor(-1,0,0,1);
    return FLinearColor::FromSRGBColor(FColor::FromHex(UTF8_TO_TCHAR(Rule->hex.c_str())));
}
}

void UHccAvatarComponent::ApplyShader(const hcc::Appearance& Look)
{
    using namespace HccShaderRuntime;
    const auto& Render=Look.render;
    const auto* Style=hcc::shaderDef(Render.style);
    if (!Style) return;
    const auto Value=[&Render](const char* Key,unsigned Fallback=0u)
    {
        return .01f*static_cast<float>(hcc::shaderValue(Render,Key,Fallback));
    };
    const bool bInk=Render.style=="NoirInk" || Render.style=="Manga";
    const bool bMale=Look.profile=="Male";
    bShaderFallback=false;
    // Choose the original lit parent for Realistic and for zero-strength materials.
    // Copy live tint and visibility overrides once when the parent changes. Every
    // derived shader value is recomputed from the look, never from a prior tint.
    const auto Apply=[&](UMeshComponent* Piece,int32 Index,UMaterialInterface* Original,const std::string& Id)
    {
        if (!Original) return;
        const auto* Area=hcc::colorRegion(Id);
        const std::string_view Family=Area ? Area->family : "Cloth";
        const auto FamilyScale=Value(Area ? Area->family : "Cloth",100);
        const float Strength=bInk ? 1.f : Value("Strength",100)*FamilyScale;
        const bool bEnabled=Style->index!=0 && Strength>0.f;
        const bool bSkin=Id=="Body.Skin" || Id=="Body.SkinCovered";
        auto* Parent=Original;
        const bool bSuitFinish=!bEnabled && Id.starts_with("Outfits.");
        if (bSuitFinish)
        {
            const FString Package=TEXT("/HumanCharacterCreator/Characters/Portraits/M_VaultFinish");
            auto& Variant=ShaderParents.FindOrAdd(Package);
            if (!Variant && FPackageName::DoesPackageExist(Package))
                Variant=LoadObject<UMaterialInterface>(nullptr,*(Package+TEXT(".M_VaultFinish")));
            if (Variant) Parent=Variant.Get();
        }
        if (bSkin)
        {
            const FString Name=Original->GetName();
            FString Folder=FString(TEXT("/HumanCharacterCreator/Characters/Portraits"))/
                (bMale ? TEXT("Male") : TEXT("Female"));
            if (bEnabled) Folder/=TEXT("ShaderV1");
            const FString Package=Folder/Name;
            auto& Variant=ShaderParents.FindOrAdd(Package);
            if (!Variant && FPackageName::DoesPackageExist(Package))
                Variant=LoadObject<UMaterialInterface>(nullptr,*(Package+TEXT(".")+Name));
            if (Variant) Parent=Variant.Get();
        }
        if (bEnabled && Parent==Original)
        {
            const FString Name=Original->GetName();
            const FString Path=FPaths::GetPath(Original->GetPathName())/TEXT("ShaderV1")/(Name+TEXT(".")+Name);
            auto& Variant=ShaderParents.FindOrAdd(Path);
            if (!Variant) Variant=LoadObject<UMaterialInterface>(nullptr,*Path);
            if (Variant) Parent=Variant.Get();
            else bShaderFallback=true;
        }
        auto* Previous=Piece->GetMaterial(Index);
        auto* MID=Cast<UMaterialInstanceDynamic>(Previous);
        if (!MID || MID->GetMaterial()!=Parent->GetMaterial())
        {
            if (Previous==Parent && Original==Parent) return;
            auto* Replacement=UMaterialInstanceDynamic::Create(Parent,Piece);
            if (!Replacement) { bShaderFallback=true; return; }
            if (MID) Replacement->CopyInterpParameters(MID);
            Piece->SetMaterial(Index,Replacement);
            MID=Replacement;
        }
        if (bSkin)
        {
            SetSkin(MID,Look,ShaderAxisZ);
            MID->SetVectorParameterValue(TEXT("HccOrigin"),ShaderOrigin);
            MID->SetVectorParameterValue(TEXT("HccLeft"),ShaderLeft);
            MID->SetVectorParameterValue(TEXT("HccFront"),ShaderFront);
            if (Id=="Body.SkinCovered")
                MID->SetScalarParameterValue(TEXT("VisibleRegion"),hcc::bodyLayers(Look).coveredSkin ? 1.f : 0.f);
        }
        if (bSuitFinish && Parent!=Original)
        {
            const auto Unit=[&Render](const char* Key){ return .01f*hcc::studioValue(Render,Key); };
            const bool bMetal=Family=="Metal";
            MID->SetScalarParameterValue(TEXT("FinishMetal"),bMetal ? .72f*(1.f-Unit("Rust")) : .03f);
            MID->SetScalarParameterValue(TEXT("FinishRoughness"),Unit(bMetal?"Metal":Family=="Leather"?"Leather":"Fabric"));
            MID->SetVectorParameterValue(TEXT("Wear"),FLinearColor(Unit("Scratch"),bMetal?Unit("Rust"):0.f,Unit("Dirt")));
        }
        if (!bEnabled || Parent==Original) return;
        const auto Set=[MID](const TCHAR* Key,const FLinearColor& Color)
        {
            MID->SetVectorParameterValue(FName(Key),Color);
        };
        Set(TEXT("HccMain"),FLinearColor(static_cast<float>(Style->index),Strength,FamilyScale));
        Set(TEXT("HccCurve"),FLinearColor(Value("Shadow",50),Value("Saturation",100),25.f*Value("Outline")));
        Set(TEXT("HccPattern"),FLinearColor(Value("Brush"),Value("Pattern"),Value("Tint")));
        Set(TEXT("HccInk"),FLinearColor(Value("Coverage",50),Value("Edge",25),0.f));
        Set(TEXT("HccFamily"),FLinearColor(Family=="Metal" ? 1.f : Family=="Leather" ? .32f : .05f,
            Family=="Hair" ? 1.f : 0.f,Family=="Eyes" || Family=="Skin" ? 1.f : 0.f));
        const auto* Base=hcc::resolveColor(Render,Area);
        const auto Resolve=[&](const std::string& Target)
        {
            const auto Found=Render.colors.find(Target);
            return Render.style=="NoirInk" && Found!=Render.colors.end() && Found->second.enabled ? &Found->second : Base;
        };
        const auto* Specific=Base;
        float Mask=0.f;
        if (Id=="Armor.SamuraiBelt.SamuraiBraid" || Id=="Armor.SamuraiBelt.SamuraiGold" || Id=="Armor.SamuraiBelt.SamuraiIron")
        {
            Mask=Id.ends_with(".SamuraiBraid") ? 5.f : 1.f;
            Specific=Resolve("Armor.SamuraiBelt.FrontKnot");
        }
        else if (Id=="Eyes.Left")
        {
            Mask=2.f;
            Specific=Resolve("Eyes.Left.Iris");
            Set(TEXT("HccOther"),Accent(hcc::resolveColor(Render,hcc::colorRegion("Eyes.Right"))));
            Set(TEXT("HccOtherIris"),Accent(hcc::resolveColor(Render,hcc::colorRegion("Eyes.Right.Iris"))));
        }
        else if (Id.starts_with("Capes."))
        {
            const auto Prefix=Id.substr(0,Id.rfind('.'));
            if (Id.ends_with(".edge")) Base=Resolve(Prefix+".Lining");
            Mask=3.f;
            Specific=Resolve(Prefix+".Clasp");
        }
        else if (Id=="Body.Skin")
        {
            Mask=4.f;
            Specific=Resolve("Body.Face");
        }
        Set(TEXT("HccAccent"),Accent(Base));
        Set(TEXT("HccSpecific"),Accent(Specific));
        Set(TEXT("HccSpace"),FLinearColor(Mask,bMale ? 1.f : 0.f,ShaderAxisZ));
        Set(TEXT("HccOrigin"),ShaderOrigin);
        Set(TEXT("HccLeft"),ShaderLeft);
        Set(TEXT("HccFront"),ShaderFront);
    };
    const auto PartsInOrder=hcc::visibleParts(Look);
    for (int32 I=0;I<Parts.Num();++I)
    {
        const auto& Slots=Parts[I]->GetSkeletalMeshAsset()->GetMaterials();
        for (int32 J=0;J<Slots.Num();++J)
        {
            const auto Slot=Slots[J].MaterialSlotName.ToString();
            Apply(Parts[I].Get(),J,Slots[J].MaterialInterface,Region(PartsInOrder[I],TCHAR_TO_UTF8(*Slot)));
        }
    }
    for (const auto& Pair : StylePieces)
    {
        FString Asset,Side;
        if (!Pair.Key.Split(TEXT("."),&Asset,&Side)) continue;
        const auto Wing=static_cast<unsigned>(FCString::Atoi(*Side));
        auto* Piece=Pair.Value.Get();
        for (int32 I=0;I<Piece->GetNumMaterials();++I)
        {
            const auto* Active=Piece->GetMaterial(I);
            auto* Original=Active && Active->GetBlendMode()==BLEND_Translucent ? StyleGlass.Get() : StyleSurface.Get();
            Apply(Piece,I,Original,hcc::sectionRegion(TCHAR_TO_UTF8(*Asset),Wing,static_cast<unsigned>(I)));
        }
    }
    if (SuitPiece)
        for (int32 I=0;I<SuitPiece->GetNumMaterials() && I<static_cast<int32>(SuitRegions.size());++I)
            Apply(SuitPiece.Get(),I,StyleSurface.Get(),SuitRegions[I]);
}
