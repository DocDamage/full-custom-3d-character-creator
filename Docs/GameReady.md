# Character quality and Make Game Ready

## Try a look

1. Start a new Play session. Open **Head library** and choose a portrait. **Skin finish** adjusts the projection, roots, roughness, scattering, a stylized skin pattern and two markings. Use **Fit review → Rear scalp** to inspect the selected cut. Root color is optional because many fades intentionally expose skin.
2. In **Vault suits**, equip a layer. Under **Equipment fit** in Realistic, change metal, fabric or leather roughness and add scratches, oxidation or dirt. To test an attachment, equip a pouch under **Vault gear** and choose a hip, thigh, back or shoulder mount. The offsets follow the bone. **Fit review** flags known conflicts and extreme settings.
3. In **DNA and batch**, encode a look and copy the CL1 string. To blend two shapes, capture A, open another same-profile look or apply a DNA code, then capture B. Scrub the blend and age controls. A supplies the portrait, clothing and shader. Age is a reversible combination of existing sculpt channels. The batch button creates twelve new editable HCC files per run under `Saved/Characters`. Each file has a new name. Seeds reproduce the shapes and head selection.
4. **Expression** has two temporary pose captures and a transition slider. **Animations** discovers matching editor packages in `/Game/CharacterLab/Animations/<profile>`. The controller checks skeleton identity before playback. The included retargeted clips are cross-profile versions of Idle and Walk.
5. In the offline HTML, use **Skin** and expand **Outfit wear and pouch placement** under Outfits or Gear. New optional Studio parameters use the existing HCC 2 tweak stream. Older builds can reject presets containing these keys. Keep older builds and presets together. The skin controls use different lighting approximations in WebGL and UE.

## Process an external model

For a fresh checkout on Windows, install Node, uv and Blender. Run `Tools/GameReady/Setup.ps1` from PowerShell. This creates a local Python 3.12 environment, installs locked Node dependencies and generates the portrait atlas. Set `HCC_BLENDER` to the full blender.exe path if automatic detection fails. The processing commands use local files and do not upload artwork.

In Unreal use **Tools → Make Game Ready**. Choose GLB, FBX, OBJ or VRM. Every run has a separate directory under `Saved/CharacterLab/GameReady`. Review Report.json and the validation reports before accepting an output. For Unreal FBX, end Play before using **Tools → Import latest Game Ready FBX**. The importer checks the delivery hash and refuses an occupied run folder. Custom imports stay separate from the wearable catalog.

The CLI accepts the same options. Examples run from the project root.

```powershell
node Tools/GameReady/ready.mjs Content/Styles/FHS-01.glb --target unreal --uv --lod 0.5,0.25 --coverage
node Tools/GameReady/ready.mjs Animated.glb --body Body --garment Jacket --transfer --clearance 2 --poses
node Tools/GameReady/ready.mjs Sculpture.obj --retopo --target blender
```

- The [Khronos validator](https://github.com/KhronosGroup/glTF-Validator) checks the source GLB and generated files. [glTF Transform](https://github.com/donmccurdy/glTF-Transform) and [meshoptimizer](https://github.com/zeux/meshoptimizer) remove unused streams, reorder geometry and create requested LODs. The default triangle budget is 100,000 per model. Only triangle lists with embedded resources and supported extensions are accepted. The budget is advisory. LOD ratios are targets and skin or expression quality needs visual inspection.
- The UV switch runs [xatlas](https://github.com/jpcy/xatlas) for each primitive lacking UV0. The same seam remapping applies to vertex colors, joint weights and morph targets. Existing UVs remain intact. The independent Blender retopology workflow processes static copies and bakes diffuse color. It can change topology, increase triangle count on tiny meshes and lose other material channels. Check the bake for projection misses.
- Enter two node names to check rest-pose distances with [libigl](https://github.com/libigl/libigl). Both meshes must share a metre-scale bind frame. Signs depend on winding and surface closure. The optional clearance moves only samples within 30 mm of the surface. Weight transfer interpolates the nearest donor triangle, merges joint indices and normalizes the strongest four influences. It requires a skinned donor with four influences and a separate unskinned target. Check all poses before using a garment in production.
- On an animated source, enable the five-pose check or pass `--poses` with both mesh names. The processor evaluates transforms, morph weights and joint deformation in a separate copy at the beginning, quarter points and end of each clip. Review the signed distances and counts in `Report.json` under `poses`. Penetrations between samples and edges crossing between vertices can still go undetected.
- Godot and GLB output standard metre-scale glTF. Unreal and Unity add FBX with target scaling and a Blender reimport check. Blender output packs a scene. Mixamo creates a static OBJ from the supplied meshes. Supply an unequipped T-pose. No online service is called.
- VRM import extracts a standard glTF preview and keeps metadata separately. VRM export writes a basic VRM 1.0 humanoid extension using a single skin and a supplied `--meta` JSON file. The JSON must include `tPose` set to true, a `meta` object with the actual name, authors and applicable `licenseUrl`, and optionally a `bones` map from humanoid keys to joint names. Confirm the pose and licensing before export. This checks the mandatory bone hierarchy and glTF shell. It does not certify VRM compliance, transfer spring bones or reproduce MToon. See the [VRM schema](https://github.com/vrm-c/vrm-specification/tree/master/specification/VRMC_vrm-1.0/schema).

## Native assets and checks

The `/Game/CharacterLab/Rigging` folder contains two FK Control Rigs, matching IK rigs, reciprocal retargeters, physics assets, Animation Blueprints, Mutable objects and instances, and Chaos Cloth cape graphs. The main preview uses the matching Animation Blueprint for Idle and Walk with a 0.22 second blend. It keeps the existing avatar assembly, imported-clip player and procedural accessory motion. The animation graphs include a DefaultSlot for montages.

For a separate cloth test, place `BP_ClothStudio_Female` or `BP_ClothStudio_Male` in a test level. These actors use the body, hair and sports outfit from the corresponding Mutable instance. Begin Play links the hair and outfit to the body's pose and requests a Mutable update. The mantle uses the attached body pose. The cape graph samples the simulation section's height into a clamped weight, with fixed shoulders and 43 cm or 47 cm of allowed movement at the hem. The weight map remains editable for local corrections. Only the simulation section drives the cloth. The source meshes stay unchanged. Check clipping and attachment placement with the intended garments and poses before using this setup in a game.

Run `Tools/Unreal/CheckStudio.py` in the Unreal Python console to check skeletons, rig counts and pose changes in eight clips. The native automation tests run under the CharacterLab filter. End Play and save any look you want to keep before starting editor automation. Running automation can end an active preview.

Portrait parents and the Vault wear material are under `/HumanCharacterCreator/Characters/Portraits`. For fresh content, import the base assets, run setup, then execute `Tools/Unreal/BuildPortraits.py` in a rendering editor. The portrait calibration uses two cheek patches constrained by the existing sample and projects through calibrated eyes, mouth and chin. Profiles and rear geometry remain approximate. Root coverage is color underpainting. Longer style meshes use damped secondary motion during native playback.

```powershell
node Tests/GameReady.mjs --blender
Tools/GameReady/.venv/Scripts/python.exe Tools/GameReady/scan_hair.py
uv run --no-project -p 3.12 --with playwright Tests/StudioSurface.py CharacterLab.html "C:/Program Files/Google/Chrome/Application/chrome.exe"
```

The scanner casts 154 rays per hairstyle in its authored local frame and writes `Saved/CharacterLab/RearScalp.json` and a filterable `RearScalp.html` in the same folder. Orange dots show missed directions. Hover to read the angles and check the style in **Fit review → Rear scalp**. Short styles can have intentional gaps. The editor tests are under the CharacterLab automation filter.

## Optional live features

Begin a new Play session after building. The switches default to off and travel with an HCC 2 save or DNA. The HTML editor preserves the native options. It previews the three tucking switches.

* Choose one of the 60 cuts under **Hairstyles**, then enable **Skin finish → Groom strands**. The procedural mesh supplies volume, silhouette and root coverage. Strands add surface detail and inherit the fitted mount and dye. Covered cuts release their groom. These rigidly mounted curves do not follow per-vertex tip animation. The original short starter mesh has no groom.
* Enable **Equipment fit → Generate skeletal outfit with Mutable**. The matching profile graph receives the body, starter hair when visible, and any of the three starter outfits. The generated core must pass the existing skeleton, material and morph checks. The standard assembly remains available on generation failure. Only the latest request may commit. Armor, Vault meshes and accessories still use their own fitting paths. A host copying this plugin needs the matching content in /Game/CharacterLab and its cook rule.
* Equip a Dawn cape on either profile or the female Obsidian train, then enable **Chaos cloth for Dawn or Obsidian**. The profile-specific cloth component attaches to the current pose leader and inherits its scale. Its baked cloth asset supplies weights and collision. Turning it off restores the morphed source. Inspect extreme proportions, back attachments and fast movement. Other capes have no authored Chaos data. Tools/Unreal/BuildTrain.py builds the train from the female Dawn graph, using a separate embedded graph with a 36 cm hem allowance.
* Tuck the shirt, pants and shoes separately under corresponding armor. Shared trim stays until both regions are covered. Clearing armor restores the selected outfit. The **Vault shell offset** adds up to 10 mm along authored normals before pose deformation. This is an offset, not an intersection solver. Check cuffs and open shells.

### Previewing hand contact

The visual hand pose follows the wrist during preview animation. Selecting a held accessory activates the right hand. In Unreal, use **Equipment fit → Hand preview → Rosette shield on left hand** for the decorative left-hand preview. The browser version has the same checkbox under the Gear or Outfits panel. The hands can be previewed separately or together. Remove an accessory to return that hand to its ordinary animation. The shield is a session preview and is excluded from saved looks.

In Unreal Play mode, open **Fab props** for the installed Atris and Medieval mesh previews. Select one prop for the right hand and one shield for the left. Pick an active entry again or use **Clear left** or **Clear right** to release that hand. The right preview temporarily replaces the Vault prop. The left preview and the Rosette preview are mutually exclusive. These selections last for the Play session and are excluded from exported looks. The original Fab assets stay in their own packages.

The Fab previews use a mesh-specific anchor, rotation, uniform scale and five finger adjustments per profile. They follow the animated wrist and the palm offsets from body edits. The regular Vault accessories use the shared hand pose. Review close-ups with gloves and extreme hand or finger sliders. The neutral Rosette check measures the nearest skin vertices to the rounded decorative band. It does not check the entire surface for intersections.

With both packs installed, run the async `check()` in `Tests/FabPreview.py` in a fresh Play session to check the two profiles, mesh and material bindings, alignment, resets and animated wrist drift. The preview uses static display meshes and does not simulate gameplay or a second hand on the same object.

After changing the reference bodies, regenerate the palm markers with `node Tools/GameReady/palm.mjs`, then run `node Tools/Preview/bakeHands.mjs` and `node Tests/Hands.mjs`. Rebuild the editor and offline preview when the generated data changes. The async `check()` in `Tests/HandAttachment.py` uses a fresh Play session and checks the individual hands, pose reset, catalog attachment origins and animation drift.

### Checking a rebuilt wardrobe

After regenerating character materials, run the material audit in the editor. It checks skeletal mesh and morph target support on the original and stylized parents, including the skin materials that the portrait system assigns at runtime. It also checks clothing usage for simulated capes. It skips unrelated packages and stops before modifying a parent with unsaved edits.

```python
from pathlib import Path
import runpy, unreal
root = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
prepare = runpy.run_path(str(root/'Tools/Unreal/PrepareWardrobeMaterials.py'))['prepare']
audit = prepare()
for start in range(0, audit['total'], 16):
    prepare(save=True, start=start, count=16)
assert not prepare()['changed']
```

Run the CharacterLab automation group. In a fresh Play session, an async Unreal Python console can run `await runpy.run_path(str(root/'Tests/RuntimeWardrobe.py'))['check'](all_cuts=True)`. This replaces the preview during the test. It checks Mutable updates and cancellation, cloth and material bindings, garment coverage at each LOD, reversible shell spacing, and hair mounts, dyes and bounds for all 60 cuts. Review clipping and movement visually on the poses you plan to ship.

For face and body shape changes, run `await runpy.run_path(str(root/'Tests/RuntimeWardrobe.py'))['check_morphs']()` in Play mode. This cycles through the head library, then applies matching chest and pelvis steps and changes body mass on all three starter outfits for both profiles. It checks live skin materials, selected morph weights and resets. Inspect the viewport separately. In particular, compare the base face with W-01 and watch the neck, waistband and limbs as body mass crosses zero. Missing morph support on the runtime skin can make these regions turn black while the outfit continues to resize.

## Rebuilding hair

Run `node Tools/Preview/grooms.mjs`, then `blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P Tools/GameReady/groom.py`. Run `Tools/Unreal/BuildGrooms.py` in a rendering editor with Groom and Alembic Groom Importer enabled. Generated JSON and Alembic intermediates are under Saved/CharacterLab/Grooms. The importer checks counts and scale before saving new assets. It preserves existing packages. Move assets you want to regenerate to a backup folder first. Cuts are reconstructed from the original authored sweeps and sampled scalp, including intentional fade boundaries. This does not infer hidden details from photographs.

## Layered authoring and handoffs

The Make Game Ready layers field accepts comma-separated node names in inside-to-outside order. All meshes must share a bind frame. Each garment is checked against the body and every fitted inner layer. The final pass records residual penetrations for each pair. With **WeightXfer**, each unskinned garment gets up to four influences from the original body. Report.json records matched and unmatched samples and mean absolute weight difference summed over bones per vertex versus the existing barycentric method. WeightXfer uses the mesh Laplacian and a 5 cm match threshold. Disconnected walls, open meshes and loose fabric still need review. Setup installs the pinned [WeightXfer](https://github.com/memgrafter/weightxfer) revision and requires Git.

```powershell
node Tools/GameReady/ready.mjs Animated.glb --body Body --layers Shirt,Jacket --weightxfer --clearance 2 --poses
node Tools/GameReady/ready.mjs Character.glb --target godot --look Tests/Shader_Travel.hcc --uv
node Tools/GameReady/ready.mjs Character.glb --target unity --shader Watercolor
```

The optional [HairDeck](https://github.com/hyz317/HairDeck) launcher uses an existing local checkout, its Python interpreter and installed model weights. Review its dependencies and model terms before use. It sends each generated hair_seed GLB through the validation pipeline in a new run. Keep external add-ons in their own installations. The [Avatar Cloth Fit](https://github.com/Peppxrr/avatar-cloth-fit) handoff preselects body, clothing and armature for interactive adjustments. The curves and rig workflows provide ordinary Blender objects for further editing. They do not run GBH or Rigger operators. All Blender commands below require a new output filename.

```powershell
python Tools/GameReady/author.py hairdeck portrait.png --repo C:/Art/HairDeck --python C:/Art/HairDeck/.venv/Scripts/python.exe
$empty = 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)'
blender -b --disable-autoexec --python-exit-code 1 --python-expr $empty -P Tools/GameReady/author.py -- fit Wardrobe.glb Fit.blend --body Body --garment Jacket
blender -b --disable-autoexec --python-exit-code 1 --python-expr $empty -P Tools/GameReady/author.py -- curves Saved/CharacterLab/Grooms/GR_FHB_01.json Hair.blend
blender -b --disable-autoexec --python-exit-code 1 --python-expr $empty -P Tools/GameReady/author.py -- rig Animated.glb Rig.blend
```

### Bringing edited strands back from Blender

Use the curves command above to make a Blender copy. Keep one Character Lab curve object with open poly splines and apply any modifiers. Edit in meters. Keep the roots aligned with the existing mesh hair. Save your work to a new file. The return command converts the object transform and coordinates back to the cut's local space. Choose a fresh variant name for each export.

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P Tools/GameReady/author.py -- return-curves Hair.blend RevisionA
```

The generated JSON and Alembic files are under Saved/CharacterLab/GroomEdits. With Play stopped, run the following in Unreal Python for the FHB-01 example above.

```python
import runpy, unreal
from pathlib import Path
root = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
hair = runpy.run_path(str(root/'Tools/Unreal/BuildGrooms.py'))
hair['import_edit']('FHB-01', 'RevisionA')
```

Imported variants live in `/Game/CharacterLab/Grooms/Edits`. Start Play, choose FHB-01 and enable Groom strands. Run `hair['preview_edit']('FHB-01','RevisionA')` to compare the edit and `hair['preview_edit']('FHB-01')` to restore the original. The preview uses the existing mount and dye. Variants are editor previews and are not stored in HCC presets. For the included FHL-01 example, use `hair['preview_edit']('FHL-01','SoftSweep')` after choosing that cut.

## Destination materials

Select an HCC 2 file in **Shader from look**, or use a shader ID on the CLI. This reads only the shader block. The geometry and textures still come from the model. Realistic retains the imported PBR graph. Ten stylized modes use the selected style and numeric settings.

* For Godot 4, copy the GLB, Surface.json, CharacterLab.gd and CharacterLab.gdshader together. Set the GLB Import Script to CharacterLab.gd and reimport. The importer assigns ShaderMaterial overrides. Use --uv for geometry without UVs.
* For Unity's built-in pipeline, import the FBX, CharacterLab.shader and CharacterLabSurface.cs. Attach CharacterLabSurface to the model root and assign the generated shader. It switches the renderer materials at runtime.
* For Unreal use **Import latest Game Ready FBX**. Matching opaque untextured slots get instances of the native style parent with their original tint. Textured, transparent and ambiguous slots keep their imported materials.

For Noir Ink, uniquely named material regions carry enabled custom, original and monochrome choices. The exporter converts custom sRGB colors to linear RGB and checks the parent rule when a child has no active rule. Name materials with their catalog IDs or exported slot names such as `CP-06 shell`. Details sharing a single material still require separate masks. Unmatched materials use family estimates. Stacked transparency, lighting and postprocessing can differ. No style conversion runs for Blender, Mixamo, generic GLB or VRM. VRM4U, automatic wearable registration, full photo reconstruction, per-cape cloth painting, and packaged-build verification remain outstanding.
