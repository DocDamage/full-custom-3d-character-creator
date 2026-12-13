#include "HccAvatarComponent.h"
#include "HccShaderSections.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Materials/Material.h"
#include "Misc/Paths.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"

namespace HccShaderRuntime
{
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
        auto* Parent=Original;
        if (bEnabled)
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
        if (Parent==Original) return;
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
