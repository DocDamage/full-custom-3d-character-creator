#pragma once
#include "HccStarter.h"
#include "Misc/Base64.h"
#include "Misc/Compression.h"

namespace HccStudio
{
// This envelope uses the same strict HCC parser as ordinary saves. Size and
// character data are untrusted, including when copied out of the editor.
inline FString EncodeDNA(const hcc::Appearance& Look)
{
    std::string Data;
    if (!hcc::encode(hcc::starter(),Look,Data).empty()) return {};
    const int32 Size=static_cast<int32>(Data.size());
    int64 Capacity=0;
    if (!FCompression::CompressMemoryBound(NAME_Zlib,Capacity,Size) || Capacity>131072) return {};
    TArray<uint8> Bytes;
    Bytes.SetNumUninitialized(int32(Capacity)+4);
    for (int32 I=0;I<4;++I) Bytes[I]=uint8(Size>>(8*I));
    if (!FCompression::CompressMemory(NAME_Zlib,Bytes.GetData()+4,Capacity,Data.data(),Size)) return {};
    Bytes.SetNum(int32(Capacity)+4);
    return TEXT("CL1.")+FBase64::Encode(Bytes);
}

inline bool DecodeDNA(const FString& Code,hcc::Appearance& Look)
{
    TArray<uint8> Bytes;
    if (Code.Len()>180000 || !Code.StartsWith(TEXT("CL1."),ESearchCase::CaseSensitive) ||
        !FBase64::Decode(Code.Mid(4),Bytes) || Bytes.Num()<=4) return false;
    uint32 Count=0;
    for (int32 I=0;I<4;++I) Count|=uint32(Bytes[I])<<(8*I);
    if (!Count || Count>hcc::MaxPresetBytes) return false;
    std::string Data(Count,'\0');
    if (!FCompression::UncompressMemory(NAME_Zlib,Data.data(),int64(Count),Bytes.GetData()+4,int64(Bytes.Num()-4))) return false;
    return hcc::decodeStarter(Data,Look).empty();
}

// Rebuild from the two original captures on every scrub. Keep the first
// parent's discrete choices and never mix skeletons or equipment.
inline hcc::Appearance Blend(const hcc::Appearance& A,const hcc::Appearance& B,float Mix,float Age)
{
    auto Out=A;
    const bool bMatch=B.profile==A.profile;
    for (const auto& [Id,Spec] : hcc::starter().controls)
    {
        auto& V=(Spec.material ? Out.materials : Out.morphs).at(Id);
        if (bMatch)
        {
            const auto Other=(Spec.material ? B.materials : B.morphs).at(Id);
            V=std::lerp(V,Other,Mix);
        }
        float Delta=0.f;
        if (Id=="Cheekbones") Delta=.19f;
        else if (Id=="CheekVolume") Delta=-.22f;
        else if (Id=="NoseLength") Delta=.09f;
        else if (Id=="EarLobe") Delta=.14f;
        else if (Id=="Muscle") Delta=-.19f;
        else if (Id=="TorsoLength") Delta=-.055f;
        else if (Id=="NeckSize") Delta=-.07f;
        else if (Id=="BellySize") Delta=.12f;
        V=std::clamp(V+Age*Delta,Spec.low,Spec.high);
    }
    if (Mix>0.f || Age>0.f) Out.seed.reset();
    return Out;
}

inline FString Review(const hcc::Appearance& A)
{
    FString Result;
    const auto Equipped=[&A](const char* Slot){ return A.equipment.contains(Slot); };
    if (hcc::hairCovered(A) && (Equipped("Hair") || Equipped("Horns")))
        Result+=TEXT("Headwear conceals hair or horns.\n");
    const char* Regions[]={"Head","Shoulders","Chest","Hands","Hands","Belt","Legs","Legs","Feet"};
    for (int32 I=0;I<9;++I)
        if (Equipped(Regions[I]) && A.equipment.contains("Layer"+std::to_string(I+1)))
            Result+=FString::Printf(TEXT("Two pieces occupy %s.\n"),UTF8_TO_TCHAR(Regions[I]));
    if (Equipped("Cape") && (Equipped("Wings") || Equipped("Tail") || Equipped("BackGear")))
        Result+=TEXT("Shared back space. Inspect the cape during Walk.\n");
    if (Equipped("Outfit") && (Equipped("Layer3") || Equipped("Chest")) && hcc::styleId(A,"Outfit")!="OutfitB")
        Result+=TEXT("Check the torso underlayer against the outer piece.\n");
    for (const auto& [Id,V] : A.morphs)
        if (std::abs(V)>.84f && hcc::starter().controls.at(Id).group=="Body")
        {
            Result+=TEXT("Extreme proportions. Inspect joints and coverage in motion.\n");
            break;
        }
    if (Result.IsEmpty()) Result=TEXT("No known slot conflicts.");
    return Result+TEXT("\nSlot review only. Use Make Game Ready for mesh distances.");
}
}
