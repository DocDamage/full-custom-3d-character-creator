#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"

// Optional, session-local display choices. Only these cooked object paths can be loaded.
// No changes to the downloaded packages, collision, animation sequences or preset format.
namespace HccFab
{
struct FEntry
{
    const TCHAR* Name;
    const TCHAR* Tag;
    const TCHAR* Path;
    bool bLeft;
    double Anchor[3]; // Contact in the source mesh, in cm.
    double Scale;
    double Rotation[4]; // XYZW in the imported Character Lab body reference frame.
    double Female[5];   // Per-digit adjustments to the common hand pose, radians.
    double Male[5];
};

inline constexpr FEntry Items[] = {
    {TEXT("Atris 02"),TEXT("HccFab.SM_axe2"),
     TEXT("/Game/Atris_axes/Meshes/SM_axe2.SM_axe2"),false,
     {0.22,0.13,3},0.64,{-0.3034053143,0.4679847243,0.4515306685,0.6964593085},{-0.04,0.39,0.03,0.23,-0.13},{0,0.18,0,0.01,0.04}},
    {TEXT("Atris 03"),TEXT("HccFab.SM_axe3"),
     TEXT("/Game/Atris_axes/Meshes/SM_axe3.SM_axe3"),false,
     {-0.07,-0.04,0},0.893,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{0.01,-0.1,-0.06,0.05,-0.11},{-0.01,-0.08,-0.05,0.03,0.02}},
    {TEXT("Atris 04"),TEXT("HccFab.SM_axe4"),
     TEXT("/Game/Atris_axes/Meshes/SM_axe4.SM_axe4"),false,
     {-0.27,0.03,7},0.6545,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{-0.03,0.34,0.1,0.04,0.06},{-0.07,0.11,0.1,0.05,0.08}},
    {TEXT("Atris 05"),TEXT("HccFab.SM_axe5"),
     TEXT("/Game/Atris_axes/Meshes/SM_axe5.SM_axe5"),false,
     {-0.28,0,4},0.6885,{0.4997626654,0.3240076881,0.6740196947,-0.4369825482},{0.03,0.15,-0.04,0.02,0.03},{0.06,-0.04,-0.04,0.04,0.01}},
    {TEXT("Atris 06"),TEXT("HccFab.SM_axe6"),
     TEXT("/Game/Atris_axes/Meshes/SM_axe6.SM_axe6"),false,
     {-0.17,0,2},0.765,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{0.01,-0.07,-0.01,0,-0.01},{0,-0.11,-0.01,0.03,0.05}},
    {TEXT("Atris 07A"),TEXT("HccFab.SM_axe7a"),
     TEXT("/Game/Atris_axes/Meshes/SM_axe7a.SM_axe7a"),false,
     {3.21,0,4},0.663,{-0.3034053143,0.4679847243,0.4515306685,0.6964593085},{-0.01,-0.01,-0.15,0.12,-0.09},{-0.08,0.01,-0.14,0.07,0.09}},
    {TEXT("Atris 08"),TEXT("HccFab.SM_axe8"),
     TEXT("/Game/Atris_axes/Meshes/SM_axe8.SM_axe8"),false,
     {0.95,0,5},0.756,{0.4355564639,0.2823813235,0.7171860549,-0.4649682973},{-0.01,0.11,0.06,0.02,0.13},{0.01,-0.02,0.04,0.05,0.03}},
    {TEXT("Axe"),TEXT("HccFab.SM_Axe"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Axe.SM_Axe"),false,
     {0,0,8},0.68,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{-0.01,0.19,0,0.02,0.05},{-0.01,0.04,0,0.01,0.05}},
    {TEXT("Bow"),TEXT("HccFab.SM_Bow"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Bow.SM_Bow"),false,
     {11.15,0,-0.7},0.891,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{-0.13,0.53,0.3,0.38,0.53},{-0.28,0.53,0.26,0.25,0.53}},
    {TEXT("Crossbow"),TEXT("HccFab.SM_Crossbow"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Crossbow.SM_Crossbow"),false,
     {35.5,0,0.2},0.74,{-0.128570518,-0.0833552388,0.8291772383,-0.5375747702},{0.06,-0.17,0.02,0.17,0.09},{0.04,-0.12,0.03,0.22,0.15}},
    {TEXT("Dagger"),TEXT("HccFab.SM_Dagger"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Dagger.SM_Dagger"),false,
     {0,0,27},1.426,{-0.4515306685,0.6964593085,-0.3034053143,-0.4679847243},{0.11,-0.5,-0.53,-0.23,-0.3},{0.14,-0.3,-0.49,-0.15,-0.16}},
    {TEXT("Mace"),TEXT("HccFab.SM_Mace"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Mace.SM_Mace"),false,
     {0,0,0},0.9215,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{0,0.12,-0.01,0.03,-0.14},{-0.02,-0.02,-0.01,0.02,0.01}},
    {TEXT("Scythe"),TEXT("HccFab.SM_Scythe"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Scythe.SM_Scythe"),false,
     {0.43,0,6},0.801,{0.6747623681,0.4374640405,-0.4987594784,0.3233572987},{-0.02,0.02,-0.03,0.12,-0.08},{-0.04,-0.07,-0.01,0.1,-0.01}},
    {TEXT("Shield 1"),TEXT("HccFab.SM_Shield_1"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Shield_1.SM_Shield_1"),true,
     {-10.72,-4.26,5.6},1.05,{-0.3518172103,-0.5395971196,-0.4134356568,0.6435297637},{-0.1,0.16,0.49,0.07,0.36},{-0.02,0.15,0.41,0.07,0.13}},
    {TEXT("Shield 2"),TEXT("HccFab.SM_Shield_2"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Shield_2.SM_Shield_2"),true,
     {-12.53,-2.98,1.85},1.1,{-0.3365908453,-0.5159019276,-0.4259236958,0.6626770023},{-0.11,0.33,0.25,-0.16,0.38},{-0.03,0.28,0.16,-0.18,-0.04}},
    {TEXT("Shield 3"),TEXT("HccFab.SM_Shield_3"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Shield_3.SM_Shield_3"),true,
     {0,0.57,-0.9},0.85,{-0.3050795649,-0.4668950053,-0.4490332402,0.6980721039},{-0.02,-0.17,-0.02,0.02,0.03},{-0.02,0.02,-0.03,0.02,0.01}},
    {TEXT("Spear"),TEXT("HccFab.SM_Spear"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Spear.SM_Spear"),false,
     {0,0,105},1.0185,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{0.02,-0.09,-0.01,-0.01,-0.08},{0.05,-0.08,-0.02,-0.01,-0.01}},
    {TEXT("Staff"),TEXT("HccFab.SM_Staff"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Staff.SM_Staff"),false,
     {0,0,10},1.248,{0.4679847243,0.3034053143,0.6964593085,-0.4515306685},{0.02,-0.02,0,-0.02,-0.04},{0.03,-0.07,0.01,-0.02,-0.01}},
    {TEXT("Sword 1"),TEXT("HccFab.SM_Sword_1"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Sword_1.SM_Sword_1"),false,
     {0,0,71.7},0.95,{-0.4515306685,0.6964593085,-0.3034053143,-0.4679847243},{0,0.19,0.02,-0.07,-0.29},{-0.01,0,0.02,-0.07,-0.09}},
    {TEXT("Sword 2"),TEXT("HccFab.SM_Sword_2"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Sword_2.SM_Sword_2"),false,
     {0,0,68.7},1.35,{-0.4515306685,0.6964593085,-0.3034053143,-0.4679847243},{-0.02,0.03,-0.21,-0.33,-0.39},{-0.07,-0.06,-0.19,-0.3,-0.28}},
    {TEXT("Sword 3"),TEXT("HccFab.SM_Sword_3"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_Sword_3.SM_Sword_3"),false,
     {0,0,82.2},1.4,{-0.4515306685,0.6964593085,-0.3034053143,-0.4679847243},{0.1,-0.43,-0.53,-0.1,-0.29},{0.09,-0.39,-0.52,-0.08,-0.1}},
    {TEXT("Throwing axe"),TEXT("HccFab.SM_ThrowingAxe"),
     TEXT("/Game/Medieval_Weapons/Meshes/VOL2/SM_ThrowingAxe.SM_ThrowingAxe"),false,
     {0,0,19.4},0.664,{0.4525606277,0.2934055159,0.706579188,-0.4580916203},{0.01,0.04,-0.01,-0.07,-0.04},{0.01,-0.06,-0.02,-0.06,-0.02}},
};

inline const FEntry* Choice(const UActorComponent* Component, bool bLeft)
{
    if (Component)
        for (const auto& Item : Items)
            if (Item.bLeft==bLeft && Component->ComponentHasTag(FName(Item.Tag))) return &Item;
    return nullptr;
}

inline bool ShowRosette(const UActorComponent* Avatar)
{
    return Avatar->ComponentHasTag(TEXT("HccRosettePreview")) && !Choice(Avatar,true);
}
}
