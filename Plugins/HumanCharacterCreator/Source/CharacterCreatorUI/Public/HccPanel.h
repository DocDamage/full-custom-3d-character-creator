#pragma once
#include "CoreMinimal.h"
#include "Widgets/SWidget.h"
class UHccAvatarComponent;
DECLARE_DELEGATE_OneParam(FHccViewAction, FString);
namespace HccPanel
{
    CHARACTERCREATORUI_API TSharedRef<SWidget> Create(UHccAvatarComponent* Avatar, FHccViewAction View);
}
