# Export a character

Open CharacterLab.html, finish your edits and choose **Export 3D**. The preset name becomes the file name. Leave **Include Idle and Walk** enabled to carry both clips into the rigged file. Downloads are local. You decide whether to send an OBJ to Mixamo.

Keep a separate **Save preset** HCC file to reopen the sliders and equipment. The camera button saves a PNG of the current view. Shader Style, lighting, outlines, region shading, camera, ground disc and cloth simulation belong to the preview. Engine files use standard materials, fitted face and eye textures, and vertex colors. Match any custom shader treatment in the destination engine.

| Destination | What you get | First step |
| --- | --- | --- |
| Blender, web, other glTF 2.0 tools | GLB with embedded images | Use a glTF 2.0 importer and select the GLB. |
| Godot | Rigged GLB | Copy the file into the project. Open the imported scene or instance it under a Node3D. |
| Unreal Engine | ZIP with GLB and offline FBX converter | Extract the entire ZIP and run the converter below. Import the SK_ mesh first, then any separate animation files against the new skeleton. |
| Unity | ZIP with GLB and offline FBX converter | Extract the ZIP and convert. Put the FBX and Textures folder into Assets. Start with a Generic rig. Check the clips on the Animation tab. |
| Mixamo | Single unrigged OBJ in a T pose | Upload the OBJ yourself, set the auto-rig markers and check the result. |
| Static OBJ | Full outfit and geometry in the rest pose | Import with Y up and metre units. OBJ outputs carry geometry and UVs only. |

## Convert locally with Blender

The ZIP includes a self-contained GLB, Convert.cmd, convert_character.py and a short readme. The optional converter needs Blender and its bundled glTF and FBX support. The textured export and bind-pose checks used Blender 5.3.1. The converter creates a fresh folder alongside the GLB and leaves the original in place.

**Windows** — Run Convert.cmd inside the extracted kit. For a custom Blender installation, set BLENDER_EXE to the full executable path. Alternatively, drag a Character Lab GLB onto the project's Tools/Art/Convert.cmd. A file ending in _Unity.glb selects a combined mesh and clips. Other names default to Unreal's separate files.

**Any desktop OS** — In the extracted folder, substitute your GLB's name and run one command. Use the full path to Blender if required.

```sh
blender -b --factory-startup --python-exit-code 1 -P convert_character.py -- "CL_Hero_Unreal.glb" unreal
blender -b --factory-startup --python-exit-code 1 -P convert_character.py -- "CL_Hero_Unity.glb" unity
```

The FBX converter joins the mesh pieces while preserving material slots. It writes named textures into a Textures folder and embeds images into the mesh file. Some materials require reassignment after FBX import. For painted pieces, multiply vertex color by the material's base color. In Unreal, allow imported vertex colors to replace existing values. Check transparent lashes and double-sided cloth. Compare the imported height and orientation with the GLB before saving engine-specific defaults.

## What travels with the character

- The GLB contains one skeleton, equipped visible pieces and the current fitted body, head and expression. Edits are baked into the full-resolution mesh, even when preview detail is lower. The mesh uses metres, Y up, +Z forward. Only the displayed armor and hair choices travel with it.
- The original 163-joint body rig carries four or fewer influences per vertex. Rigid accessories follow their mounting joints. Equipped wings and tails add joints. Animation rates are fitted to whole cycles for looping, with a longer Walk clip when needed. Choosing Still leaves the corresponding attachment static relative to its mount.
- Idle and Walk use the authored skeletal motion. The two-handed pose is baked into those clips. Cloth simulation and temporary collision displacements stay in Studio. Check clearance on heavily proportioned characters. Body sculpting changes the mesh while retaining the authored body rig. Extreme limb-length edits can require joint adjustment.
- This is a custom rig. Using another skeleton, such as an Unreal mannequin or Unity Humanoid avatar, requires mapping and retargeting. For direct playback, use the supplied skeleton and clips. In Godot, look for the Skeleton3D and AnimationPlayer in the imported scene.
- Mixamo gets the fitted body in a clean sports layer with arms extended. Hair, gear, robes, head attachments, wings and tails are omitted for auto-rigging. Upload success depends on the service and body proportions. Simplify extreme proportions if marker placement fails. A downloaded Mixamo rig has different bone names and needs retargeting to drive the equipped character.

## Reproduce the checks

From the project root, use Python with Playwright and a WebGL-capable Chromium browser. Start with an empty output folder. The browser test downloads a winged and tailed character, an OBJ, and a second profile without animation. The following commands exercise both converter modes, reimport the results in Blender, and read the GLB with Godot 4.

```sh
python Tests/ExportStudio.py CharacterLab.html check /path/to/chromium
blender -b --factory-startup --python-exit-code 1 -P check/convert_character.py -- check/CL_Aeriel_Unreal.glb unreal
cp check/CL_Aeriel_Unreal.glb check/CL_Aeriel_Unity.glb
blender -b --factory-startup --python-exit-code 1 -P check/convert_character.py -- check/CL_Aeriel_Unity.glb unity
blender -b --factory-startup --python-exit-code 1 -P Tests/ExportImport.py -- check
godot --headless --script Tests/ExportGodot.gd -- "$PWD/check/CL_Aeriel_Unreal.glb"
```

These checks cover local file structure, meshes, skinning, image presence, clip playback data, T-pose geometry and round-trip import. The native tests below include the original base-color textures. The Windows batch wrapper and the online Mixamo service require separate verification.

## Native editor checks

From the repository root, generate the test GLBs, then supply the full paths to the three installed executables. This uses a new directory under Saved for each run. No existing engine project is opened.

```powershell
node Tools/Preview/buildStudio.mjs --extract
node Tests/StudioExport.mjs
node Tests/NativeImports.mjs $BlenderExe $UnityExe $UnrealEditorCmdExe
```

The runner targets Blender 5.3, Unity 6000.7.0f1 and Unreal 5.9 on Windows. Unity needs an active license. It imports the combined FBX as a Generic rig, samples both animation clips, and checks the skinned mesh. Unreal imports the skeletal mesh and separate animation takes, verifies the skeleton and compares the imported reference pose with the GLB. Both tests use the two-handed pose on female and male profiles. The runner prints the paths to the test projects and logs.

The Unreal converter removes small non-rigid components from the exported rotations and writes matching skin-cluster and bind-pose matrices. Each animation take carries the joint bind pose. The conversion uses Blender's bundled Python FBX writer in the background process. If the writer format changes, rerun the native checks with the intended Blender version.

The runner rejects conflicting bind matrices and automatic time-zero rebind warnings. It checks the five textured slots on each profile in both engines and measures joint distances against the GLB. See [Fitting and import results](FittingReport.md) for results and test limits.
