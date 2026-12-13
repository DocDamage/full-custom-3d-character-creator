# Host game integration

## Modules and ownership

| Module | Responsibility |
|---|---|
| CharacterCreatorRuntime | Header-only appearance data, validation, preset migration, editing history, queue and cache primitives. UHccAvatarComponent owns the active UE preview and async load handle. |
| CharacterCreatorUI | A Slate panel wired to the model. The standalone host supplies camera, lighting and motion callbacks. |
| CharacterCreatorEditor | Editor-only mesh, skeleton and bind-pose checks plus content automation. |
| CharacterLab | Standalone game mode and player controller. It spawns the character stage at runtime. |

The creator does not load the editor module at runtime. The Python importer runs in an editor process. The browser editor is an independent inspection path over geometry derived from the same sources. It has no dependency on the Unreal executable or its editor plugins.

## Native setup

1. Import and validate the standalone project using [Windows.md](Windows.md). Keep each family's imported skeleton distinct. Confirm that the generated content exists under the plugin mount `/HumanCharacterCreator/Characters`.
2. Copy the HumanCharacterCreator plugin including its imported content into the host project's Plugins directory. Enable it. Add `CharacterCreatorRuntime` to the host module dependencies. A game can omit the UI dependency. For a custom host panel, add `CharacterCreatorUI` and Slate dependencies as needed.
3. Carry over the packaging entry that always cooks `/HumanCharacterCreator/Characters`. These object paths are assembled from catalog IDs at runtime. Do not rely on the cooker inferring references from strings.
4. Attach a registered `UHccAvatarComponent` to an actor with the intended transform. With Blueprints, call **Apply Preset Text** and check **Get Build Status**. An accepted request may still be loading. The **Get Body** result can change on swaps. Rebind host animation state, sockets and materials when the component changes.
5. With C++, subscribe to `OnSettled` before requesting a profile or equipment swap. Request the appearance on the game thread. For a same-mesh update use `IsReadyFor` because scalar updates can complete synchronously without a completion event.

```cpp
#include "HccAvatarComponent.h"
#include "HccFits.h"

bool ApplyExplorer(UHccAvatarComponent& Avatar)
{
    auto Look = hcc::starterLook("Female", "Explorer");
    if (!hcc::fitReference("Athletic", Look).empty()) return false;
    const auto* Head = hcc::findHead("FELF03");
    if (!Head) return false;
    hcc::setHead(Look, Head);
    Look.equipment["Outfit"] = "OutfitB";
    Look.morphs["ChinWidth"] = 0.32f;
    Look.morphs["BodyMass"] = -0.45f;
    Look.morphs["EyeScale"] = 0.70f;
    Look.morphs["ChestSize"] = 0.25f;
    Look.morphs["BreastRoundness"] = 0.48f;
    Look.morphs["GluteLift"] = 0.25f;

    Look.morphs["Glutes"] = 0.40f;
    Look.materials["SkinTone"] = 0.45f;
    return Avatar.RequestLook(Look);
}
```

The component disables preview collision. A gameplay host must supply gameplay movement, collision, animation and replication as appropriate. The host owns the character ID. Do not let a preset choose arbitrary object paths or confer gameplay permissions.

## Appearance and persistence

The model in `Public/Hcc` validates the entire state before applying it. Presets use stable IDs, versioned schemas, sorted binary32 hex values and LF-only ASCII. The reader rejects malformed input and unknown values. Use binary I/O for the canonical bytes. The standalone native UI reads and writes `Saved/Characters/Look_<name>.hcc` under the current project saved directory. For transfers, copy a browser export there, enter the name without the Look_ prefix or extension and choose Open. The native panel also exposes fit references under Presets.

A request snapshots the appearance, starts at most one mesh load, and replaces any pending request with the latest. Each completion checks the token. Only the current successful load may replace the visible components. A failed load leaves the previous valid assembly visible. Ending play invalidates outstanding work. The async queue is exercised independently with simulated completions. Actual UE asset lifecycle behavior needs editor and packaged testing.

The native code projects the 76 appearance values into 130 nonnegative morph weights and one uniform scale. It also handles skin tint, five facial preview channels, three outfit IDs, hair, nine armor selections and a shared finish. A leader pose component follows the body rig. Main mesh material instances control the undergarment and covered skin. Hidden triangles still contribute to stored mesh size. The portable bounded cache implementation does not yet hold generated Unreal resources. Motion is a separate load stream controlled by the standalone player controller. No playback state is persisted.

## Editor content pipeline

Run `Tools/Unreal/ImportLab.py` through the supplied build script. It reads per-profile build and validation records, verifies hashes and imports the master before its followers and clips. It creates named materials from the diffuse maps and wardrobe palette. Existing compatible packages are reused. Existing content with incompatible paths, skeletons or materials blocks the import. A clean project copy is the reliable way to compare a changed source revision.

The script uses exposed Unreal editor task settings. Importer support and names can vary with the exact Interchange configuration. If a load fails, inspect the first diagnostic in the import log. Compare the resulting mesh, slots and morph names with the matching Build.json or Dawnwarden.json. Resolve the importer configuration on the installed engine before any reimport into an artist-edited destination. The module checks the actual skeleton asset and local bind pose for every referenced bone. It does not create a Mutable graph or bake generated assets.

## Next native acceptance gate

Run an editor build, import and automation test. Inspect the two source families with the real Unreal materials and compare camera framing, eye contact, pose following and section hiding with the editable source. Then exercise one profile in a packaged Development build. Use the local audit output to locate the installed Mutable module and examples. Verify generation and callback signatures with a compiled one-profile probe before binding controls. The intended proof includes one body shape, two skin tints, two outfits, hair and clipping. Verify morph retention, stale callbacks, failed generation and clean teardown. Expand to the second profile only after this gate passes. Release performance and content expansion come later.

