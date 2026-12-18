# Character Lab Studio

[Studio guide and verification](Docs/Studio.md) · [3D export guide](Docs/Exports.md) · [Unreal build](Docs/Windows.md)

Choose **Character → Characters** for starter looks. **Library** stores snapshots and recovers local drafts. Use **Wardrobe → Armor** for the complete armor gallery, **Currently worn** to inspect individual pieces, and **Gear** with the **Hand** camera for cosmetic prop placement. Use Ctrl K to search. Portrait changes retain the skin tint.

**Running from GitHub** — Download and extract the repository. Keep the `Offline` folder beside `CharacterLab.html` and double-click the HTML file. The four local scripts contain the model data. No server, installation or Git LFS is needed.

For a portable single-file edition, run `node Tools/Preview/standalone.mjs` from the project folder. It writes `Saved/CharacterLab.html` and reports its SHA-256 hash. You can use that copy on its own.

## Open the project in Unreal Engine 5.9

Build the editor modules as described in [Unreal build](Docs/Windows.md), then open `CharacterLab.uproject` with UE 5.9.0 and press **Play**. The creator starts in Play mode. Compiled binaries are not kept in this repository.

A prebuilt Win64 snapshot for UE 5.9.0 build 61469031 is preserved at the [`archive/ue5.9-win64`](https://github.com/DocDamage/full-custom-3d-character-creator/tree/archive/ue5.9-win64) tag. [Download it](https://github.com/DocDamage/full-custom-3d-character-creator/archive/refs/tags/archive/ue5.9-win64.zip), extract it to a short, writable path and open it without compiling. That snapshot predates the merged studio features. Other platforms or engine builds may require recompilation.

The [UE 5.9 plugin tools](Tools/UE59Plugins/README.md) work with your own local Marketplace installations. The seven plugins are optional. This repository excludes their packages, third-party asset packs and local import runs. The earlier versioned release remains a separate snapshot.

See [Character quality and Make Game Ready](Docs/GameReady.md) for the Unreal authoring tools, portrait materials, DNA and batch controls, equipment finishes, animation library, offline skin controls and model conversion tests. Earlier release notes below describe the original baseline.

Open **CharacterLab.html** in desktop Chrome or Edge. The editor runs offline. To start with a finished character, use **Open preset** and choose **Examples/Shaders/Scarlet.hcc** or **Examples/Shaders/Aeriel.hcc**. Select **Full body** and **Walk**.

[Compare the eleven looks](Docs/Tests/ShaderComparison.webp) · [Watch wings and tail in motion](Docs/Tests/CharacterLab-Motion.mp4) · [Read test results](Docs/Tests/StudioChecks.txt)

| Task | Where to start |
| --- | --- |
| Change the look | [Shader Style](Docs/ShaderStyles.md) has eleven looks. Noir Ink lets you choose colored details. |
| Animate accessories | [Wings and Tails](Docs/Motion.md) each have a Motion selector, Speed and Amount. Choose Flap and Wag for playback while the body rests. |
| Save an editable character | **Save preset** stores HCC 2, catalog 5. Existing HCC 1 presets open in Realistic. |
| Export a rigged character | [Export 3D](Docs/Exports.md) creates a GLB, a local Blender conversion kit for Unity or Unreal FBX, a clean Mixamo OBJ or a static equipped OBJ. |
| Review the native implementation | [Unreal shader notes](Docs/NativeShaders.md) and [Windows build](Docs/Windows.md) describe the source, remaining work and required tools. |

**Gear** contains 126 handheld visual props and 36 other accessories. The browser fits the right hand and fingers to the selected prop using the shaped skin and the prop’s central cross-section. The fit is part of the exported geometry. Two-hand posing, gameplay behavior and full collision simulation remain outside this system. Inspect placement at extreme proportions.

**Validation limits** — The offline editor, portable C++ code, Blender import and Godot GLB import were exercised. The Mixamo service, Windows packaging, Mutable and Chaos cloth remain unverified or incomplete. The native editor has a different shader control surface. The browser exporter uses standard materials. To keep the exact rendered style, save the editable HCC and a PNG separately.

## Outfits and equipment

In **Wardrobe**, choose **Armor**, **Outfits**, **Horns**, **Tails** or **Gear**. Try **Armor → ARM-01** and expand **equipped · edit pieces** to remove a layer. Use the **Equip entire set** menu to swap one numbered piece at a time. **Open preset** loads any of the 61 example looks under **Examples/Vault**.

[Equipment guide](Docs/Vault.md) · [Actual 3D renders](Docs/Tests/CharacterLab-Vault.png) · [Mesh index](Content/Vault/Index.csv)

This update adds 15 armor sets for both profiles, three gowns, six men's formal outfits, 30 horn sets, 30 tails and 162 cosmetic gear designs. The source ZIP contained JPEG references. The 3D models are procedural interpretations. Some layered items can overlap, particularly in motion and with extreme shapes.

The previous collections include 60 hairstyles, 60 capes, 60 wing sets, 280 head presets, two editable adult masters, 12 fit-reference presets, an offline 3D editor, and native project and plugin source targeting Unreal Engine 5.9.

**Build status** — The offline editor and portable C++ core have been exercised here. A local Windows build of the Unreal Engine 5.9 editor modules passed both CharacterLab automation tests. The importer verified 57 skeletal meshes and four animation clips. Windows packaging remains untested. This archive contains no Windows executable, cooked Unreal content or compiled Mutable graph. The full release gates in [the original specification](Docs/Specification.md) remain open.

## Hairstyles, capes and wings

Open **CharacterLab.html** in desktop Chrome or Edge. Choose **Hairstyles**, **Capes** or **Wings** on the left. Search by name or printed code. Try **FHB-03**, **CP-03** and **FTH-08** together. Click **4 views** to compare the reference artwork with the actual model. Choose **Front** or **Back** and drag to orbit.

[Style guide](Docs/Styles.md) · [3D preview](Docs/Tests/CharacterLab-Styles.png) · [Blender and GLB guide](Docs/StyleMeshes.md)

**Examples/StyleFits** contains two editable Blender assemblies. **Content/Styles** contains the 180 individual GLBs. **Examples/Styles** contains 120 HCC presets that exercise every style on both profiles.

## Choose a head

Open **CharacterLab.html**. The editor starts in **Heads** with W-01 on the female profile. Choose a group or search for a code such as **ELF-03**. Switch to the male profile for codes such as **DRG-06**. There are 140 choices on each profile. The thumbnails show your supplied reference portraits. The viewport shows the editable 3D results.

Use **Face details**, **Nose**, **Mouth** and **Ears** for adjustments. Use **Hairstyles** to pick a cut and color. **+ Hair** restores the selected cut or the original swept crop. **Shave** hides it. Choosing a different head replaces the 24 local facial settings. Body dimensions, tint, gear and hair stay in place. **Reset** in Heads restores the base face. **Undo** brings the previous look back.

[Rendered gallery](Docs/Tests/CharacterLab-Heads.png) · [All 140 female renders](Docs/Tests/Female-Heads.png) · [All 140 male renders](Docs/Tests/Male-Heads.png) · [How the heads work](Docs/Heads.md)

The portraits provide front views only. The editor fits them to the two shared character rigs. Side profiles, head depth and fantasy features are approximations. Unreal source includes the preset picker, facial shape settings and tint. The fitted textures, extra sculpting and attached fantasy geometry are browser features.

## Body and clothing

Open **CharacterLab.html** in desktop Chrome or Edge. Choose **Male** for the fitted A-shirt and biker shorts or **Female** for the sports bra and biker shorts. Both start at **05 / 05**. The 12 fit presets now use sportswear. Existing HCC files keep their own clothing.

In **Size chart**, select an upper and a lower step independently. Try **01**, **05** and **20** with **¾ Front** and **¾ Rear**. The original reference for the selected profile opens inside the panel. The chart is a visual interpretation. Its maximum leaves room for more extreme changes using the individual controls.

Changing profiles retains the slider values. Choose **Reset all** after switching for a neutral start. **Custom** means a region no longer matches an exact step. Choosing a numbered step replaces just that group. **Reset** on the chart restores both groups and preserves unrelated settings.

[Male comparison sheet](Docs/Tests/Male-SizeChart.png) · [Female comparison sheet](Docs/Tests/Female-SizeChart.png) · [Measured fit bounds and validation](Docs/SizeCharts.md)

Open **LOD** beside the viewport to select automatic or fixed mesh detail, turn the shape guard on or off, or switch cape simulation. Equip the cape under **Armor** and choose **Idle** or **Walk**. These display options are local to the browser preview.

## Revised rear shape

Choose **Rear → Rear size** and click **Side** or **Back**. Try +75, then +100 with **Projection** at zero. Both profiles now grow across the hips and fill out lower down, with a smoother transition into the thigh. Use Projection to add extra depth independently. The neutral and negative shapes are unchanged. Saved HCC files keep their values, so an older preset with positive rear size will take on the new shape.

[Compare the old and new shapes at +100](Docs/Tests/Rear.png) · [Measurements and fit tests](Docs/Validation.md#rear-size)

If you previously imported the character into Unreal, use a fresh extract and repeat the import. Existing mesh packages retain their previous morph targets until replaced.

## Try the armor

Choose **Armor** in the left menu. Select **Samurai** on either profile, or **Obsidian** and **Mirror** on Female. **Dawnwarden** remains available with its original three finishes. A full set selects Trail leather and keeps your proportions. Mix pieces with the individual menus. Choose **Size chart** to resize a dressed character. Use **Wardrobe** to switch the underlayer to sportswear.

[See the fitted armor](Docs/Tests/Armory.png) · [Inventory, fit results and export instructions](Docs/Armory.md) · [Dawnwarden details](Docs/Armor.md)

The newest Blender assemblies are **SK_Female_Collection.blend** and **SK_Male_Collection.blend** in the matching **SourceArt** folder. The original Matrix assemblies and the 12 size presets are preserved.

## Sculpt controls

Open **CharacterLab.html** locally in Chrome or Edge. Choose **Reset all**, **Female**, then **Wardrobe → Daywear / Jade**. Select **Breasts** to see the scooped neckline. On **Male**, this panel is called **Pectorals**. Select **Rear** for the corresponding lower-body controls.

| What you want to change | Where to start |
|---|---|
| Visible cleavage | Try Cleavage at +80 and Spacing at −25. Use Front to judge the inner curve. The base suit and Trail leather have higher necklines. |
| A rounder side profile | Increase Roundness and Lower fullness. Use Projection to set how far the chest or rear extends. Try Size at +65 and Roundness at +45 in Side view. |
| Body proportions without changing the rib cage or pelvis | Use Width or Height in the regional panel. Chest width and Hips in Body adjust the larger torso dimensions. |
| Unequal sides | Use the two balance sliders for relative size and height. Positive favors the character's left. |
| A fine facial change | Select Face details → Advanced, then edit a specific feature. |

Both regional panels have 13 sliders. Size, definition of the center, spacing, width and height determine the overall shape. Projection, lift, upper and lower fullness, roundness and angle refine the profile. Size and height balance let you adjust asymmetry. The broad size sliders under Body → Torso share their values with these panels. Other slider values are preserved when the editor reduces overlapping deformations near the extremes.



[Heads](Docs/Tests/Studio.png) · [Control and preset reference](Docs/Core.md)

## Try a finished example

Choose **Open preset** and select an HCC file from **Examples/Heads** to load a complete starter look. Use the Heads panel to change only the face while keeping your outfit and body settings.

## Change proportions

Open **CharacterLab.html** and start in **Rest**. Use **Body** for broad adjustments, **Breasts** or **Pectorals** for chest shape, **Rear** for the seat, and **Face details** for facial shaping. Drag left for smaller, right for larger and use the reset arrow to return one control to neutral. Use the arrow keys after clicking a slider for fine adjustments. The middle of each slider is precise. The ends exaggerate the shape. The default Average reference starts at zero.

| To adjust | Choose |
|---|---|
| Lean to heavy, overall scale or muscularity | Body → Build |
| Chest width, chest fullness, belly, waist, hips, rear, shoulders or torso length | Body → Torso |
| Upper arms, forearms, wrists, hands or finger length | Body → Arms |
| Thighs, shins, calves, ankles, feet or toes | Body → Legs |
| Head, eyes, nose, ears or mouth in close-up | Face details in the left menu |
| Neck length and thickness alongside face and head sizing | Body → Head |

**Side** shows belly, chest fullness and rear projection most clearly. **Front** helps compare width. The fit references use moderate values. You can move well past them. Try Body mass at −100, 0 and +100. Overall size spans 35% to 200% and the camera makes room for large silhouettes. The floor and stage help judge scale.

This editor writes HCC 2, catalog 5. It validates and migrates HCC 1, catalogs 1–4. Older editors cannot read the new format. It ignores the retired slider in older saves and leaves the head ID empty until you choose a reference. Keep copies of your original presets to reproduce their old appearance.

[View small, neutral and large measurements for every shape](Docs/SizingTests.md).

## Try it now

1. Extract the ZIP. Open **CharacterLab.html** from disk in a desktop browser with WebGL 2 and gzip DecompressionStream support. The preview contains both characters, their maps, the two motion clips per character and the control code. It makes no remote requests. An attachment viewer may disable scripts.
2. Select **Female** or **Male**, then a **Fit reference**. A reference updates the body, preserving your selected face, local facial settings, tint and equipment. The twelve reference files live in `Presets`.
3. Try **Body → Torso**, **Face details**, **Skin** and **Wardrobe**. Choose sportswear, the base layer, Daywear or Trail leather. Toggle the swept crop or shaved look. The three outfits replace the base garment in the preview.
4. Drag the character to orbit, scroll to zoom and use the right mouse button to pan. Switch between Full body, Chest, Rear view, Face and Isometric. Front, Side and Back change the viewing angle. Use the camera icon to save a PNG of the current view. Try **Idle** and **Walk** to inspect deformation. **Rest** returns to the neutral pose.
5. Lock controls to keep them fixed during seeded randomization. Undo and redo affect the appearance. **Compare** displays the last saved or loaded appearance, or the initial sportswear character before the first save. Click it again to edit. Expressions and motion belong to the preview and stay out of saved presets.
6. Enter a short name using letters, digits, underscores or hyphens. Choose **Save preset** and keep the downloaded `Look_<name>.hcc`. **Open preset** reads these files and the 12 supplied references. The browser works without installation or a local server. The full 3D preview needs a desktop GPU or compatible software WebGL support.

## What is included

| Path | Purpose |
|---|---|
| CharacterLab.uproject and Source | Native game target, preview stage, camera and lighting |
| Plugins/HumanCharacterCreator | Portable C++20 model plus runtime, Slate UI and editor modules |
| SourceArt/Male and SourceArt/Female | Editable Blender masters, 35 female and 22 male skinned FBX files, two animation FBX files per profile, build records and numerical checks |
| SourceArt/Upstream | Pinned CC0 geometry, textures, rig data and morph inputs |
| Examples/Heads | 280 ready-to-load shaved looks grouped by profile |
| Examples | Sculpt, Caricature, Dawnwarden, Ember, Samurai and both female plate presets |
| Tools/Art | Independent Blender authoring and validation scripts |
| Tools/Preview | Source for the self-contained browser inspection tool |
| Tools/Unreal | Automated import, material creation and test-map authoring for the installed editor |
| Build.cmd and Tools/Build.ps1 | Windows preflight, editor build, import, automation and packaging |
| Tests and Docs/Tests | Reproduction harnesses, sample export and run results |

## Windows and Unreal

Extract to a short writable path such as `D:\CharacterLab`. With a local UE 5.9 installation and its supported C++ toolchain, start from Command Prompt in the project directory.

```bat
Build.cmd -AuditOnly
Build.cmd -EditorOnly
Build.cmd -Configuration Development
```

If detection fails, add `-EngineRoot "D:\Epic Games\UE_5.9"` with the actual engine directory. The full build repeats preflight, import and automation. Inspect the results in `Saved\CharacterLab\Runs`. [Windows setup and troubleshooting](Docs/Windows.md) describes the test gate and package layout. Keep a clean extract for the initial import. The importer preserves existing packages. No network installer is included.

The project uses the engine Entry map and creates its preview actors in C++. The import step creates an additional CharacterLab test map and plugin content. The native module uses modular skeletal meshes, an explicit skin coverage material and pose followers. A Mutable implementation requires a verified installed API and packaged proof. There are no speculative Mutable calls.

## Known limitations

- The browser guard reduces folds before skinning. It cannot guarantee collision-free skin, clothing or armor. Extreme edits can change appearance when switched between guarded and unguarded renderers. In 324 motion samples the raw sportswear assets had 84 contacts. The browser corrections reduced detected contacts to zero in the same sample grid. Native coverage and arm corrections, cape simulation, reduced detail assets and the Mutable graph remain outstanding.

- In the original clothing tests, all 672 isolated size and clothing tests passed in the rest pose. With native weights applied, 404 of 18,480 tests of two simultaneous endpoints and 15 of 24 all-control stress tests had contact. 438 of 756 sampled motion cases had some body and garment contact outside the hidden skin section. Length controls deform mesh positions while joint pivots stay fixed. Inspect extreme edits in Rest before testing Idle or Walk. Facial features can stretch or intersect when several reach their endpoints together.
- The earlier Armor panel has four sets. Outfits has the 24 new designs. Dawnwarden offers three finishes. The offline editor has LOD0–3. FBX files supply full detail. Each profile has the original swept crop plus 60 style meshes, three outfits, a base layer, 76 morph sliders, one tint control and five expression shapes. Skin tone uses the source color texture and a tint parameter. The library and shader work are incomplete.
- Detailed control rigs, retargeters, corrective poses, secondary motion, Chaos cloth, more armor sets, the full animation library, generated-asset baking and measured game performance remain outstanding. The browser uses a four-influence glTF export for inspection. Blender and FBX retain up to eight influences on the body.
- After the [Windows editor build and import](Docs/Windows.md), open `CharacterLab.uproject` in Unreal Engine 5.9 and press **Play** to start the creator. The initial level is empty until play begins. The default preview was checked offscreen. Individual controls and packaged builds still need interactive testing.

## Guides

- [Reproducible tests and acceptance status](Docs/Validation.md)
- [Runtime integration and editor import](Docs/Integration.md)
- [Editable sources and animation](Docs/SourceArt.md)
- [Garment design and fitting](Docs/Garments.md)
- [Core API and preset format](Docs/Core.md)
- [Asset provenance](Docs/Provenance.md) and [individual asset hashes](Docs/AssetManifest.json)

