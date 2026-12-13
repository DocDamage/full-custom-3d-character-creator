# Matrix Armory

Open **CharacterLab.html** in Chrome or Edge on a desktop. The initial screen keeps the Matrix sportswear and 05 / 05 proportions. Choose **Armor** and a set. Selecting a full set preserves your body settings and equips Trail leather under the plates. **Wardrobe** lets you switch back to the fitted sportswear. The style menus let you mix pieces and the check marks toggle them.

## Four new fits

| Set | Profile | Equipped slots | Armor triangles at LOD0 |
|---|---|---:|---:|
| Samurai | Female | 8 | 61,782 |
| Samurai | Male | 8 | 61,774 |
| Obsidian | Female | 7 | 67,530 |
| Mirror | Female | 6 | 56,138 |

![Obsidian, Mirror and Samurai shown on the project rigs](Tests/Armory.png)

**Samurai** includes a crescent helmet and mask, shoulder guards, lacquered cuirass, bracers and gloves, skirt plates and sash, armored thighs and shins, footwear and a removable banner. Toggle **Back gear** to lower the silhouette. Turn off the helmet to show the selected hairstyle.

**Obsidian** follows the left suit in the provided photo. It combines dark steel, a fitted collar, gold shoulder and hip plates, flower guards, articulated gauntlets, gold knee guards, burgundy footwear and a floor-length black cape. **Mirror** follows the polished right suit with pale straps, bright gauntlets and an open back view of the armor. The plate suits share a cut. The hidden surfaces and fastenings were inferred from the single view. Neither preset includes a helmet.

[Dawnwarden](Armor.md) remains available on both profiles. Its three finishes apply to Dawnwarden pieces. Unsupported female pieces clear when changing to Male. Undo restores the previous selection. A preset saved with the new IDs requires the updated editor.

## Check a fit

[Compare all four fits at sizes 01, 05 and 20](Tests/Armor-Fit.png)

1. Choose **Size chart** with armor equipped. Set both controls to **01**, **05** or **20**. Try a large upper body with small hips, then reverse the two.
2. Orbit the model to inspect the collar, armholes, tassets and knee clearance. Choose **Idle** and **Walk** in turn. Switch back to **Rest** to inspect the shape without posing.
3. Select **LOD** and force level **0** to review the actual high-detail geometry. Keep the shape guard enabled for large freeform edits. The display can reduce extreme values while preserving the requested numbers in the saved preset.
4. Use **Save preset** to store a mix. The four matching HCC examples in **Examples** can be reopened from the editor.

## Editable files

In **SourceArt/Female** and **SourceArt/Male**, open the corresponding **SK_Female_Collection.blend** or **SK_Male_Collection.blend**. The new masters contain the Matrix body, sportswear, other outfits, original Dawnwarden and the new pieces. They open wearing Samurai. In the Outliner, hide objects with the Samurai prefix and reveal the desired set, including the hair for the helmetless looks. Set both viewport and render visibility. Use the Body shape keys to drive clothing and armor.

The browser, studio renderer and assembled GLB exports color the underlayer from the cuirass. The shared Trail material in Blender retains its base color for editing. The color values for each set are stored under **dyes** in **Collection.json**.

Each new mesh has an individual FBX named for profile, set and slot, such as **SK_Female_MirrorChest.fbx**. Use the matching profile skeleton. The 163-bone hierarchy is shared in name, with separate bind transforms. [ArmoryBindings.json](../SourceArt/ArmoryBindings.json) extends the existing 800 chart projections to the current 57 FBXs, retaining the source target names and file checksums. The original 28-mesh FitBindings and 7,200 measurements remain available.

## Evidence and limits

All 800 size combinations passed 56,400 checks against the body and clothing in the rest pose. The first walk test found a sleeve touching the male Samurai elbow guard at upper step 20. After reshaping the guard, all 9,396 checks across 324 idle and walking samples passed. These results cover the tested meshes and frames.

[Portable C++ and PowerShell checks](Tests/ArmoryNative.txt) cover the size controls, preset handling and the 57 source mesh files.

- [Rest-pose chart validation](Tests/SizeArmor.json) covers 400 upper and lower combinations per profile. Each compatible armor part is checked against the full body, sportswear and Trail leather separately. The report also checks orientation and verifies sampled weight projections against live Blender drivers.
- [Blender and FBX](Tests/Collection.json) covers all 29 new exports. It includes the editable scene, geometry, shape keys, UVs, materials, weights, reimport measurements and motion samples at 05 / 05. [Belt cycle](Tests/BeltCycle.json) checks both women's waist pieces on every frame of the neutral walk.
- [Preview motion](Tests/ArmorMotion.json) uses the actual preview skinning paths and the arm clearance for armored characters. It samples the nine pairings of upper and lower 01, 05 and 20. [Obsidian cape](Tests/ObsidianCape.txt) tests cloth motion separately.
- [Detail levels](Tests/Lod.json) and [shape protection](Tests/Guard.txt) cover the web renderer. [Browser equipment tests](Tests/CollectionPreview.txt) check the four complete outfits and independent slots. [Assembled GLBs](Tests/Costumes.txt) were imported separately in Blender.
- The tests do not guarantee all poses or unrestricted sliders. Contacts between moving plates, hair and accessories can occur, particularly with mixed sets and reduced detail. The browser simulations and shape protection do not carry over to FBX. The GLBs use the neutral fit and skeleton animations.
- The native source targets Unreal Engine 5.9. Test it on Windows before shipping. The importer, cooked builds, Mutable graph, native cloth and native skeletal LODs remain unverified or unfinished. A fresh project copy avoids stale materials and mesh packages from older imports. See [Windows setup](Windows.md).

## Rebuild from the included Matrix masters

Use a copy to preserve manual edits. From the project root with Blender 4.3.2, Python, Node, npm and a C++17 compiler available, run the following commands.

```sh
blender -b --factory-startup --python-exit-code 1 -P Tools/Art/forge.py
python Tools/Art/armory_bindings.py
blender -b --factory-startup --python-exit-code 1 -P Tests/Collection.py -- --json Docs/Tests/Collection.json
blender -b --factory-startup --python-exit-code 1 -P Tests/SizeArmor.py
blender -b --factory-startup --python-exit-code 1 -P Tests/BeltCycle.py
npm ci --prefix Tools/Preview
blender -b --factory-startup --python-exit-code 1 -P Tools/Preview/pack.py -- PreviewBuild
python Tools/Preview/lod.py PreviewBuild
python Tools/Preview/make.py PreviewBuild CharacterLab.html
python Tools/Preview/costumes.py PreviewBuild Outfits
blender -b --factory-startup --python-exit-code 1 -P Tests/Costumes.py -- Outfits
node Tests/Lod.mjs PreviewBuild
node Tests/Guard.mjs PreviewBuild
node Tests/ObsidianCape.mjs PreviewBuild
node Tests/ArmorBuffers.mjs PreviewBuild PreviewBuild/armor.bin
blender -b --factory-startup --python-exit-code 1 -P Tests/ArmorMotion.py -- PreviewBuild/armor.bin PreviewBuild/ArmorMotion.json
python Tests/CollectionPreview.py CharacterLab.html PreviewBuild/ArmorUI
```

Playwright and Chromium are used by the last check. Stored checksums describe the distributed build. Regenerating files can change checksums.
