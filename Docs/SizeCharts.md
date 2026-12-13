# Fit studio

## Choose a size

Open the local HTML in a current desktop browser. Start with **Rest** and the sportswear outfit. **Male** has a fitted A-shirt and longer biker shorts. **Female** has a sports bra and biker shorts. **View male reference** or **View female reference** opens the original artwork. The two sheets below show renders of the actual characters at full detail. The opposite region stays at step 05.

[Male sheet](Tests/Male-SizeChart.png) · [Female sheet](Tests/Female-SizeChart.png)

| Profile | Upper control | Lower control |
|---|---|---|
| Male | Pectoral fullness, rib cage width, shoulder breadth, upper arms, forearms and neck | Glutes, hip width, thigh size and calf size |
| Female | Breast size, width and roundness plus rib cage width | Glutes, hip width and thigh size |

**01** is the smallest chart position. **05** is the original body. **20** is the largest chart position. Both controls can be moved with the arrow keys or the numbered buttons. Switch between **¾ Front**, **¾ Rear** and **Side** to check shape, width and projection. The full set of body, chest, rear and face sliders remains available for more exaggerated shapes.

The reference artwork gives visual progressions without numeric vertex positions or a calibrated spatial scale. We assigned separate control curves to each profile. The men's chart distributes growth across the shoulders, arms and torso while limiting forward projection. The signed controls still have their full individual ranges. Selecting either chart position replaces only its listed controls. A whole row is a single undo step. **Custom** appears when the current group differs from all 20 positions. Switching profiles preserves the raw sliders. Use **Reset all** for a fresh 05 / 05 look.

## What was measured

On the body, the front measurement tracks the forwardmost point on the chest patch relative to the rig origin. Hip width follows a cut at 49.5% of rest height. These are centimeters on the master meshes. They are unsuitable for choosing a real clothing size.

| Profile | Measurement | 01 | 05 | 20 |
|---|---|---:|---:|---:|
| Male | Chest front | 11.09 | 14.61 | 18.21 |
| Male | Hip width | 32.63 | 35.31 | 45.23 |
| Female | Chest front | 12.31 | 16.00 | 25.73 |
| Female | Hip width | 32.42 | 35.77 | 48.61 |

The two original 20 × 20 sweeps cover 800 combinations with unrelated controls at neutral in the rest pose. The original base suit, Daywear and Trail leather passed 2,400 full-skin garment checks. All 9,120 directional comparisons increased. The two sportswear meshes passed another 800 full-skin checks. None of the nine original Dawnwarden pieces contacted the body, Trail leather or the training set in the sampled states. The armor and training set retained triangle orientation. The checks exclude armor-to-armor contacts, hair and mesh self-intersections. Results apply to the tested meshes and poses.

[Male measurements](Tests/MaleMatrixFit.json) · [Female measurements](Tests/MatrixFit.json) · [Training and armor](Tests/Training.json) · [Browser results](Tests/ChartPreview.txt) · [C++ results](Tests/NativeMatrix.txt)

See [Matrix Armory](Armory.md) for the separate tests on all four sets.

## Data for fitting

- [MaleMatrix.json](../SourceArt/MaleMatrix.json) and [Matrix.json](../SourceArt/Matrix.json) store signed slider hundredths in profile order. Generate HccSizeData.h using Tools/matrix.py. Browser and portable C++ presets save the actual slider fields in HCC catalog 3. The UI derives the position from those fields. This preserves custom edits across save, load and undo. Earlier editors may reject OutfitSport.
- [FitBounds.csv](../SourceArt/FitBounds.csv) holds 7,200 axis-aligned boxes. Filter by profile, chest step, pelvic step, mesh and patch. Each of the 800 pairs has torso, seat and upper-thigh boxes for the body, sportswear and Trail leather. Coordinates are Blender centimeters, Z up, front toward negative Y. Vertices are selected by dominant bone and rest height. The bands span 63–81%, 45–59% and 39–45% respectively. Use the measurements as initial fit envelopes. They omit motion allowances and engineering tolerances.
- [FitBindings.json](../SourceArt/FitBindings.json) stores the active shape weights for each pair and the matching target names on the original 28 FBXs. For example, select the Male profile and the 20-05 entry to use the largest male upper setting with neutral legs. Clear all chart targets before applying the sparse entry. Weights already include the curve and interaction terms for neutral surroundings. Recompute from the signed input tables when adding other controls. Use the FBX digest and target list to validate the source mesh. These are local source names. The actual imported morph names, Mutable operations and generation callbacks need verification in the installed editor.

## Moving garments and detail levels

The training garments share the masters' skeletons. The female mesh has 82 driven keys and the male mesh has 83. Each has at most four bone influences per vertex. The shorts use different hem loops per profile. The upper garment and hems interpolate geometry, UVs, bone weights and shape deltas at the same cut positions.

The browser keeps the exposed shoulders and midriff visible. Only interior triangles fully under the shorts are removed from the sportswear draw. The walk also gently widens arm swing for broad builds. View **Idle**, **Walk** and **Rest** at full detail to check a new shape. For each profile we sampled nine frames in both Idle and Walk for all nine pairings of 01, 05 and 20. With the full skin and the uncorrected [Blender clips](Tests/SportsMotion.json), there was contact with the shorts in 15 of 162 female samples and 69 of 162 male samples. These raw counts include hidden surfaces. With the [preview corrections](Tests/PreviewMotion.json), the skinned LOD0 triangles had zero detected skin contacts across the 324 samples. The mask and shoulder adjustment belong to the browser. They still need equivalents in Unreal. Other poses, lower detail levels and freeform edits can still clip.

Open **LOD** above the character to override automatic camera-distance selection. Switching mesh detail reuses the live skin, shape and animation buffers. Automatic selection has a 10% return margin to reduce repeated switching near the thresholds. The counts below include visible character sections once. They exclude shadows, transparent double passes and stage geometry.

| Profile and outfit | LOD0 | LOD1 | LOD2 | LOD3 |
|---|---:|---:|---:|---:|
| Male training set | 55,371 | 23,052 | 12,611 | 7,295 |
| Female training set | 54,053 | 22,115 | 11,931 | 6,836 |
| Male Dawnwarden | 109,314 | 38,425 | 22,323 | 14,916 |
| Female Dawnwarden | 109,926 | 38,435 | 22,329 | 14,910 |

Full armor exceeds the proposed hero budgets at LOD0, LOD2 and LOD3. The coarser meshes retain additional surface detail to reduce gaps. Small trim overlaps remain possible. These browser levels reuse the skeleton. No native skeletal LOD assets or performance benchmarks are included.

**Guard extreme shapes** checks full-resolution triangle orientation before posing. If needed it scales the requested deformations together. The badge shows how much of the deformation remains. HCC files retain the requested slider values. The [current guard tests](Tests/Guard.txt) cover the chart, the original wardrobe and each compatible set. Some individual extremes require adjustment with the new gear. Its scope excludes nonlocal intersections, animation and triangles unique to coarse detail levels. A different renderer may show a more extreme version of a guarded preset.

**Simulate cape** drives a pinned cloth grid over the skinned mantle during Idle and Walk. It uses sampled body and equipment points and resets on rest, removal or a shape change. The harness exercised 720 animation frames including detail changes and discontinuities. Sparse collision checks can miss fast or narrow contacts.

[Detail counts](Tests/Lod.json) · [Guard results](Tests/Guard.txt) · [Cape results](Tests/Cape.txt)

## Reproduce the checks

Run from the extracted project root. Use Blender 4.3.2, Python 3.12, Node 24 with npm, a C++17 compiler for the LOD builder and Python Playwright with Chromium for the interactive tests. The standalone HTML needs none of these development tools. Start from the included assemblies, or rebuild dawn.py followed by sport.py in a separate copy. Rebuilding changes the integrity hashes.

```sh
python Tools/matrix.py --check
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tests/MatrixFit.py -- --profile Male --json Docs/Tests/MaleMatrixFit.json
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tests/MatrixFit.py -- --profile Female --json Docs/Tests/MatrixFit.json
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tests/Training.py -- Docs/Tests/Training.json
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tools/Art/bounds.py
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tests/SportsMotion.py
npm ci --prefix Tools/Preview
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tools/Preview/pack.py -- PreviewBuild
python Tools/Preview/lod.py PreviewBuild
node Tests/Lod.mjs PreviewBuild
node Tests/Cape.mjs PreviewBuild
node Tests/Guard.mjs PreviewBuild
node Tests/PoseBuffers.mjs PreviewBuild PreviewBuild/pose.bin
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tests/PreviewMotion.py -- PreviewBuild/pose.bin PreviewBuild/motion.json
python Tools/Preview/make.py PreviewBuild PreviewBuild/CharacterLab.html
python Tests/ChartPreview.py PreviewBuild/CharacterLab.html PreviewBuild/Sheets
```

The native source includes the size tables, Slate controls, coverage rules and importer for both garments. Unreal Engine 5.9 compilation, import, Mutable generation, Chaos cloth, engine LOD setup and packaged performance require the real engine installation. See [Windows.md](Windows.md) for the build checks.
