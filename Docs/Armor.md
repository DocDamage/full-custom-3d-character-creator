# Dawnwarden armor

Open **CharacterLab.html** from disk. Choose **Armor → Dawnwarden** for all nine pieces over Trail leather. Switch between **Female** and **Male** to inspect each fit. Click any equipment row to toggle it. Click **Back** to see the journal and mantle, or **Isometric** to check the silhouette from above.

**Dawn** pairs dark blue steel with wine cloth and gold trim. **Frost** uses pale steel, blue cloth and icy gems. **Ember** uses dark metal, copper and amber stones. The finish only applies to the Dawnwarden pieces. Choose an underlying outfit and hairstyle in **Wardrobe**. Equipping the full set selects Trail leather. Removing the set leaves your outfit and finish in place. The helm hides the selected hair until you remove it.

**Save preset** records the fit, outfit, hair choice, armor pieces and finish in an HCC file. The Dawnwarden examples use full armor. The Ember examples omit the helm, cape and journal. Opening an earlier preset with no armor restores its original wardrobe. Click **Equip full set** to add plate to that character. The original Sculpt editor cannot read new armor IDs.

## Nine wearable pieces

Each profile has its own FBX for every row. Under `SourceArt/Female` or `SourceArt/Male`, append the listed item to `SK_Female_` or `SK_Male_` and add `.fbx`. Open `SK_Female_Dawnwarden.blend` or `SK_Male_Dawnwarden.blend` for the editable assembly. Use the Body object's shape keys. The gear follows those keys through drivers.

| Slot | Item | Design and fit | Triangles |
|---|---|---|---:|
| Head | DawnHead | Plumed open sallet with cheek guards. The face remains visible. | 4,420 |
| Shoulders | DawnShoulders | Paired layered pauldrons with sunburst bosses and a channel for the mantle. | 5,264 |
| Chest | DawnChest | Profile-specific breastplate with a raised collar, faceted stone and four overlapping waist plates. | 7,204 |
| Cape | DawnCape | Clasped mantle and pleated train with double edging and a raised sun motif. | 11,280 |
| BackGear | DawnBackGear | Leather journal with a gilt clasp and two straps. It moves with the upper spine. | 2,376 |
| Hands | DawnHands | Paired forearm shells and plates over the backs of the hands. Fingers and palms stay free. | 4,744 |
| Belt | DawnBelt | Leather girdle, three plates on each hip and an embroidered center panel. | 3,706 |
| Legs | DawnLegs | Thigh plates, knee guards and fluted greaves with clearance behind the knees. | 9,784 |
| Feet | DawnFeet | Segmented sabatons and ankle trim that follow foot dimensions. | 5,264 |
| **Full set** | | **LOD0, excluding the character and clothing** | **54,042** |

Both profiles retain their original 163-bone hierarchies and distinct bind transforms. Use each part with its matching profile. Armor has at most four bone influences per vertex. The assemblies use the rounded masters. The reference presets now select the training set.

## What passed

- Blender 4.3.2 reimported all 18 armor FBXs. The largest basis or shape coordinate change was under 0.00014 cm. All 690 individual armor shape endpoints retained triangle orientation.
- At default proportions the nine pieces cleared exposed skin and Trail leather for both profiles at rest and at nine sampled frames each of Idle and Walk. The 684 comparisons exclude hidden skin and contact between armor pieces. Overlapping panels and attachment points intentionally meet.
- The portable C++ tests round-tripped 512 equipment combinations with three finishes on two profiles. Browser checks measured a rendered change for each piece, verified saving and reopening presets, and exercised the original sculpt controls.

**Limits.** In 62 of 90 extreme combined-shape tests at least one triangle turned past its original plane. The tests include combinations that activate both ends of a slider. These counts do not predict a failure rate in normal use. Inspect exaggerated shapes and new animations from multiple angles. Equipment provides visual customization only. The offline editor simulates the cape during Idle and Walk. The source FBX uses skin weights. See [Size charts](SizeCharts.md) for the preview controls and limits.

[Blender measurements](Tests/Dawnwarden.json) · [Armor editor checks](Tests/ArmorPreview.txt) · [Portable C++](Tests/Portable.txt) · [Classic editor checks](Tests/Preview.txt)

## Unreal handoff

The included source targets UE 5.9 and uses a pose leader with modular meshes. The import script expects 57 skeletal meshes and four clips. The native modules and importer still need a Windows build and editor test. See [Windows setup](Windows.md).

Preserve the nine slot IDs for later outfits. A fitted jacket can use Chest. A long coat or robe can pair a Chest upper with a split or full Legs piece. Keep the current per-profile bind poses when authoring those variants. Each new garment needs its own coverage and deformation tests.

The discussion's proposed shared Mutable parent and male and female children remain future work. Map the catalog to the proposed `CO_Hero_Base`, `CO_Hero_Male` and `CO_Hero_Female` after testing generation on the installed engine. The current rigs do not contain the proposed five cape bones, `scabbard_proxy` or the named Unreal twist bones. Adding these requires a versioned skeleton change and re-export. The transcript's example mid-calf row uses five influences and some center blends add more. Repaint and normalize those weights if keeping the four-influence budget.

Before release, check coverage and bone retention at each new LOD on both bodies. Test cape physics, animation reinitialization, rapid profile swaps, disconnects and travel with four heroes in a cooked build. Measure draw calls, memory and frame time on the target machine. The current tests do not establish those results.

## Rebuild and verify

From the project root with Blender 4.3.2, Python, Node and the dependencies pinned under Tools/Preview, use these commands. The first command regenerates armor assemblies and FBXs from the two original masters. Keep hand edits in separate files before regenerating.

```sh
blender -b --factory-startup --python-exit-code 1 -P Tools/Art/dawn.py
blender -b --factory-startup --python-exit-code 1 -P Tools/Art/sport.py
blender -b --factory-startup --python-exit-code 1 -P Tests/Dawnwarden.py -- --json Docs/Tests/Dawnwarden.json
python Tools/catalog.py
blender -b --factory-startup --python-exit-code 1 -P Tools/Art/sport.py
blender -b --factory-startup --python-exit-code 1 -P Tools/Art/forge.py
npm ci --prefix Tools/Preview
blender -b --factory-startup --python-exit-code 1 -P Tools/Preview/pack.py -- PreviewBuild
python Tools/Preview/lod.py PreviewBuild
python Tools/Preview/make.py PreviewBuild CharacterLab.html
python Tests/ArmorPreview.py CharacterLab.html PreviewBuild/ArmorTests
python Tests/Preview.py CharacterLab.html PreviewBuild/ClassicTests
```

The browser tests need Python Playwright and Chromium. An optional third argument supplies the browser executable. The integrity manifest records the distributed files. Regeneration can change their hashes.
