# Fit Studio  /  Hairstyles, capes and wings

Open **CharacterLab.html** in Chrome or Edge on a desktop with WebGL 2. Everything the editor needs is embedded. Allow the first profile to load. The second profile loads the first time you choose it. Select any of the 280 head presets, then open one of the three new panels. Both profiles have all 180 styles.

| Panel | What you can do |
|---|---|
| Hairstyles | Filter by group or enter a code such as FHB-03. Pick any of 12 hair colors. Remove returns to a shaved head. The old swept crop is still in Wardrobe. |
| Capes | Select CP-01 through CP-60. The view turns to the back. Click Front to see the clasp, hood and collar. A style cape replaces the armor cape in the same slot. |
| Wings | Choose a pair, change size from 50% to 160%, and fold from 0° to 75°. Both controls use steps of five. |
| 4 views | Open the selected design's original four-view reference. Escape closes it. The 3D viewport remains independently rotatable. |

Capes and wings can be equipped together. A helmet or raised hood conceals your selected hair. Remove the headwear to restore it. Selecting a hood removes a helmet, and selecting a helmet removes a raised hood. Changing body profile preserves compatible accessories and clears any incompatible head or armor part. Undo and redo cover selections, color and fit edits. Use Save preset and Open preset to move between looks. **Examples/Styles** contains 120 combinations in sheet order, with 60 per profile. These are test combinations and include intentional extremes.

## Models and motion

The WebP thumbnails and four-view panels come from the supplied reference sheets under SourceArt/Styles. The editor constructs the 3D pieces in hairmodels.js, cloakmodels.js and wingmodels.js. The sixth and seventh cards in the mechanical wing set follow their printed codes. MECH-06 is Industrial iron and MECH-07 is Nano plasma shards.

The editor anchors hair to the head and the other pieces to spine01. Sampled displacements at the temples, skull, shoulders and torso adjust the placement. A spring chain moves the cape train in Idle and Walk with Simulate cape enabled. Wings use two seven-joint chains and a fixed central mount. Auto returns to the fitted pose in Rest. Choose Glide, Flap or Flutter to play independently. See [Motion](Motion.md). The existing body guard and body LOD0–3 remain available. The new accessories use one level of detail. The guard does not detect contact between independent accessories. Cape motion has no full-body collision solver. No performance budget is certified for these models.

[Sample renders](Tests/CharacterLab-Styles.png) · [Hair](Tests/AllHair.png) · [Capes](Tests/AllCape.png) · [Wings](Tests/AllWings.png) · [Blender fitting](StyleMeshes.md)

## Authoring and native use

The project includes the 180 individual GLBs under Content/Styles, the code list in SourceArt/Styles.json and editable fittings in Examples/StyleFits. To build another neutral assembly with Blender 4.3.2, run this from the project root with Blender on PATH. Supply a new output path. A single dash skips the corresponding slot. Raised hoods omit the hair object.

```sh
blender -b --factory-startup --python-exit-code 1 -P Tools/Art/style_fitting.py -- Female FHB-03 CP-03 FTH-08 MyFit.blend --fold 10 --size 100
```

This tool uses the neutral master and accepts three style codes. It does not reconstruct the browser portrait, armor, morph values or complete HCC preset. Existing files stay intact.

The HCC schema remains 1 with catalog 4. Style IDs use Hair, Cape and Wings. Optional Dye requires a style haircut. Span and Fold require wings. Zero fold and 100% span are omitted. Earlier files are still readable. Older builds lack these IDs and will reject a preset containing them. Use hcc::chooseStyle for atomic native changes. Style IDs and settings are excluded from the skeletal asset loader.

The Unreal source uses the engine ProceduralMeshComponent plugin and the generated GLB buffer directory. Keep the shipped GLBs as-is for native loading. Re-exporting a mesh from a general GLB editor drops that directory. Use export_styles.mjs to regenerate it. ImportLab.py creates two vertex-color materials and DefaultGame.ini stages the binary files as UFS data. The native renderer attaches components to bones and updates the wing and tail surfaces during playback. The procedural browser motion, portrait projection and emissive treatment differ. UE 5.9 compilation, import, packaging, Mutable and Chaos cloth remain unverified or outstanding.

## Checks

Tests/StylesPreview.py rendered 180 distinct nonempty WebGL frames, 30 per profile in each category. Tests/StyleStudio.py exercised the gallery, combined looks, history, armor, motion controls and save/reload. Tests/StyleImport.py imported every GLB with materials and color attributes in Blender. Tests/StyleCheck.cpp checked all 5,675,550 triangles across the collection, both profiles, dependent settings, corrupt headers and all 120 example saves. The triangle sum covers the entire collection. A single character uses only its equipped pieces. See Docs/Tests/Style*.txt for run evidence.

Run the following from the project directory. The Node dependencies are needed for re-export. The browser tests require Python Playwright with Chromium. Rebuilding the offline character data is covered in Armory.md.

```sh
python Tools/styles.py --check
python Tools/catalog.py --check
npm ci --prefix Tools/Preview
node Tools/Preview/export_styles.mjs
blender -b --factory-startup --python-exit-code 1 -P Tests/StyleImport.py
node Tests/StyleCases.mjs
g++ -std=c++20 -O2 -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public Tests/StyleCheck.cpp -o StyleCheck
node Tests/StyleCases.mjs --emit | ./StyleCheck
python Tests/StylesPreview.py CharacterLab.html Results
python Tests/StyleStudio.py CharacterLab.html Results
```
