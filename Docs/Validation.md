# Validation record

## Studio workflow

The [Make Game Ready guide](GameReady.md) covers the new controls and current limitations. On Windows with Unreal 5.9, Live Coding applied the native changes and both CharacterLab automation tests passed. The editor preview switched from Walk to Idle using the profile Animation Blueprint. Both Mutable instances compiled and generated body, hair and sportswear. Both cape components simulated on temporary actors in the editor while the bodies walked. This check measured changing cloth bounds and solver limits. It did not assess clipping on every frame. The two standalone actors still need a combined in-game test.

The offline browser checks exercised skin, markings, save and reload, undo, reset, wear and mounting controls. The head sweep covered 840 combinations. The scalp report sampled 9,240 directions on 60 cuts and flagged 17 for review. The GLB pipeline tests included a rig with morphs, animation, UV generation, garment transfer, five sampled poses, basic VRM import and export, output conversion in Blender and the retopology guard. Unreal imported a 10,918-triangle static FBX in editor mode. Full destination-engine tests and packaged-build verification remain open.

## Earlier releases

See [head preset tests](Heads.md) for the current build. The following reports describe the original source assemblies and earlier builds.

See [Size charts and sportswear](SizeCharts.md) and [Dawnwarden](Armor.md) for this release. The original Sculpt measurements below refer to the base models and clothing.

This release contains a working offline inspection editor and a partial native implementation. The target Unreal acceptance gates are still open. Testing used Linux x86-64, Blender 4.3.2, GCC 14.2, Python 3.12, a headless Chromium 138 build with software WebGL, and the PowerShell 7.4.19 parser. The Windows editor, SDK and engine headers were unavailable.

| Check | Actual result | Evidence |
|---|---|---|
| Input provenance and integrity | 72 core and 20 system asset inputs matched their source. See the current integrity report for the expanded file count. | [Integrity](Tests/Integrity.txt), [manifest](AssetManifest.json) |
| Portable C++20 | 36,757 passing checks. Includes malformed presets, migration, randomization locks, history, queued swaps and cache limits. | [Portable results](Tests/Portable.txt) |
| Starter library | All 12 fit files and four additional examples passed strict round trips. The four examples also passed all 12 garment checks at rest. The independent browser and C++ encoders produced identical bytes for a saved male trail preset with seed 42 and a locked skin tone. | [Sample export](../Tests/Look_Travel.hcc), Tests/CrossCheck.cpp |
| Source anatomy | 13,380 body vertices, 26,756 body triangles and 163 bones per profile. Distinct reference transforms. Every one of the 137 shape keys displaced vertices. | SourceArt/Male and SourceArt/Female reports |
| Size directions | 876 direction checks passed across 56 signed deformations, 112 endpoints per profile and intermediate steps. Runtime overall scale tested separately. | [Measurements](SizingTests.md) |
| Shape endpoints | Both bodies passed all 137 isolated target checks. Of 9,458 raw stress configurations per profile, 185 on Male and 216 on Female had triangles turned past their original plane. These occurred only in combinations. | Tools/Art/validate.py and per-profile Validation.json |
| FBX interchange | Blender reimported eight skeletal and four animation files. The four clips retained the measured bind transforms, durations and tracked joint paths within tolerance. | [Source art guide](SourceArt.md) |
| Static garment fit | All 672 isolated size and clothing tests passed in the rest pose. With native weights applied, 404 of 18,480 tests of two simultaneous endpoints and 15 of 24 all-control stress tests had contact. | [Run log](Tests/StaticFit.txt) |
| Posed garment fit | 438 of 756 sampled motion cases had some body and garment contact outside the hidden skin section. | [Breakdown](SourceArt.md) |
| Browser interactions | Loaded both masters with no HTTP requests. Exercised views, fit reference, camera capture, morph changes, pose selection, outfits, history, locking, seed, save, load, comparison, all 12 fit files, malformed-file rejection, resizing and wireframe. | [Browser run](Tests/Preview.txt) and Tests/Preview.py |
| Windows tooling | PowerShell parsing and static checks passed. The Linux guard correctly blocked the build. | Tools/Build.ps1 and [Windows instructions](Windows.md) |
| Unreal compilation, content import, automation, package and target PC | Unrun. No Windows executable, packaged metrics or engine pass claimed. | Must run with the installed toolchain |

The browser uses at most four influences. Source and FBX retain up to eight on the body. Test the chosen profile, outfit and motion in the destination engine. SkinCovered suppresses interior regions on the three original outfits, and intersections can still occur near exposed seams or when limbs pass the torso.

### Rear size

[Side and back captures](Tests/Rear.png) show both profiles in the same pose and camera at +100, with all other shape inputs at zero. [The nine-step comparison](Tests/RearFit.json) measures each change from the corresponding neutral mesh. Width spans both sides at 49.5% of standing height. Depth tracks the farthest rear point. The last column measures the smaller of the two vertical spans in a plane 2 cm in front of each side’s farthest point.

| Profile | Version | Added width | Added depth | Vertical span |
|---|---|---:|---:|---:|
| Female | Previous | 3.59 cm | 16.32 cm | 10.01 cm |
| Female | Revised | 9.89 cm | 7.80 cm | 12.66 cm |
| Male | Previous | 5.93 cm | 17.83 cm | 9.32 cm |
| Male | Revised | 10.45 cm | 8.03 cm | 11.70 cm |

[The full sweep](Tests/RearFitAll.json) covers each integer from −100 to +100 at rest. Both profiles changed in the intended direction across the sampled positions. No reversed triangles or clothing contacts were found in those 402 positions and 1,206 garment checks. Reimported FBX coordinates for the neutral, small and large rear shapes on the body and fitted layers matched the masters within 0.001 cm.

~~~sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P Tests/RearFit.py -- --all-steps --json rear-all.json
~~~

The runtime kept positive Rear size at full strength and passed all 660 garment checks pairing it at +100 with either endpoint of another shape control. At maximum rear size, the maximum positive Belly deformation is reduced by 18%, maximum thigh narrowing by 12%, and maximum hip narrowing and thigh shortening by 6% each. Reductions fade to zero at neutral rear size. The saved values stay unchanged.

Tests/RefreshFit.py recomputed all 113 affected poses per profile for the direct and native reports. Other rows were retained after checking the previous reports, meshes, remaining shape targets and unaffected native weights. See [Garments.md](Garments.md) to repeat the complete screen. Other mixed shapes and motion can still cause contact.

### Chest profile and regional controls

With native slider weights, **all 3,744 checks of two sliders from the same panel** passed at rest for Breasts or Pectorals and Rear. Each panel has 78 unique pairs. The test uses four endpoint directions, three outfits and both models. It checks garment intersections against the body. Midpoints, more than two simultaneous adjustments, and animation can yield different results.

The runtime reduces overlapping changes when combining deep cleavage and a wide chest contour, large size and low lift, or a small rear with reduced projection, lower fullness or roundness. Changing either slider back to zero removes the paired adjustment. Individual slider settings remain unchanged in the preset.

The previous female Daywear size control added 19.08 cm of forward depth at +100. The revised shirt adds 10.01 cm, and its width measured 1.5 cm behind the leading point grew from 9.00 cm to 10.69 cm. On the underlying female mesh the increase in forward depth changed from 18.99 cm to 10.04 cm. The comparison uses each version’s own neutral surface. The separate Projection slider can deliberately extend the new profile farther.

[ChestFit.json](Tests/ChestFit.json) compares nine positions per profile from −100 to +100, using the actual slider curve. All 54 garment checks passed. The rear and chest contour tests in [SizingTests.md](SizingTests.md) check individual landmarks on the body and all three clothing layers. The full stress test includes combined extremes that can still intersect.

Run the following in the project root to repeat the overall chest check. Append `-- --all-steps` for all 201 integer positions or `-- --legacy /path/to/catalog2/SourceArt --json chest.json` for the previous release comparison.

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P Tests/ChestFit.py
```

The browser uses the same shape weights as the native starter. It blends active relative positions and normals into dynamic geometry buffers only when the weights change. Skeletal animation and orbiting use these buffers. The rest view stops redrawing when nothing moves.

### Reproduce the checks

From the extracted project root, use the standard library integrity check first.

```sh
python Tests/Verify.py
```

The portable tests require a C++20 compiler. These commands write test executables into the system temporary directory on Linux.

```sh
for target in CoreTests CoreStarter CrossCheck Matrix
do
  g++ -std=c++20 -O2 -Wall -Wextra -Werror -pedantic -fno-exceptions -fno-rtti \
    -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public \
    Tests/$target.cpp -o /tmp/$target || exit 1
done
/tmp/CoreTests
/tmp/CoreStarter
/tmp/CoreStarter --check Presets/*.hcc Examples/*.hcc Tests/Look_Travel.hcc Tests/Legacy_Travel.hcc Tests/Sizing_Travel.hcc
/tmp/CrossCheck Tests/Look_Travel.hcc
/tmp/Matrix
```

For an independent DCC check, use the validation and wardrobe commands in [SourceArt.md](SourceArt.md). The construction command regenerates source files. Use it only in a separate copy. Fresh exports may have different hashes.

The bundled HTML runs directly. Development-only rebuilding uses Blender, Node with npm and Python. To regenerate it, run the following in a working copy.

```sh
blender -b -t 4 --factory-startup --python-exit-code 1 -P Tools/Preview/pack.py -- Saved/Offline
npm ci --prefix Tools/Preview
python Tools/Preview/lod.py Saved/Offline
python Tools/Preview/make.py Saved/Offline Saved/CharacterLab.html
```

To run browser tests, install Python Playwright and its Chromium build in your development environment. Optionally append the executable path of an available Chromium build. The script produces test captures in the requested output folder.

```sh
python Tests/Preview.py CharacterLab.html Saved/BrowserTest
/tmp/CrossCheck Saved/BrowserTest/Look_Travel.hcc
```

### Outstanding release gates

1. Compile and run against the exact installed Unreal Engine 5.9 headers. Verify editor import, generated materials, all bind transforms, the CharacterLab map, packages and a second host project.
2. Correct underarm contact, check the face, eye and mouth through combined shapes, and review foot placement, lighting and animation blending. The swept crop is opaque geometry. There is no simulated hair or fabric.
3. Author and test a Mutable graph and adapter in a packaged build. Verify retention of morphs, clothing, hidden surfaces and animation. The source includes a modular alternative for inspection. No Mutable result is represented by that code.
4. Expand the art catalog only after the one-profile packaged proof. Full release counts, lower LODs, high-detail material sets, IK retargeting, physics, baking and the expanded equipment and animation collections are outstanding.
5. Run the 4-hero and 6-enemy cases at 1080p on the target Windows PC. Measure frame time distributions, memory, cold/warm latency, 50 live swaps, 10 level transitions, editor and packaged Development and Shipping behavior. The portable queue simulation does not measure engine performance.

