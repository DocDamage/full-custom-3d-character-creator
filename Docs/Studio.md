# Character Lab Studio

## Open the editor

Open **CharacterLab.html** in a desktop browser with WebGL 2. Leave the four scripts in **Offline** beside the HTML. The editor loads one profile at a time. To move the app as one file, use the portable build in **Saved/CharacterLab.html** after running `node Tools/Preview/standalone.mjs`. Neither edition needs a server.

## A quick fitting session

1. In **Character → Characters**, start with Scarlet, Aeriel, Multi or one of the six fit presets per profile. **Library** stores named versions on this device. Use **Save preset** to keep an independent HCC file.
2. Open **Body & skin → Skin**. Choose a tint or adjust the slider. The tint stays in place when you switch heads. Each portrait still supplies its own base complexion. Check the jaw and neck in Studio, Warm and Cool lighting.
3. Choose **Face & hair → Hairstyles**. Check Front, Side and Back, and use **4 views** for the reference. Click the star on a tile to save it under Favorites. Use **Search** or Ctrl K to search across assets and controls.
4. Under **Wardrobe → Armor**, choose a complete set or use the part menu. **Classic pieces** opens individual native slots. The **Outfits** gallery contains gowns and formalwear. Use **Currently worn** to inspect a layer, click a name to replace it, or select **Pick on model**. Hide and isolate are temporary. Return to **Show all** before exporting.
5. Choose a cosmetic item in **Gear**. The **Hand** camera follows the selected prop. **Two-handed pose** coordinates both arms on compatible items. **Single hand only** means the second hand did not have a continuous contact surface. Use **Walk**, pause, and scrub to check movement. Use **Lock view** to keep your camera when switching tools. **Save angle** and **Recall** store one view in this browser.
6. Use **Look & motion → Shader Style** for material styling. **Hold for original** temporarily removes styling. **Compare saved** shows the saved character. Use **Export 3D** to check the destination, model size, clips and material preview. The actual file size appears once the download is built.

## Fitting and movement

**LOD → Separate layers** is enabled by default. It adjusts clothing over the shaped body, then fits armor and outer pieces over the layers beneath them. The count in the menu reports the number of vertices moved during fitting. During motion a contact cage measures lost clearance between the layers and eases them back as the character moves. **Simulate cape** controls trailing fabric separately. Turn off **Separate layers** to compare the authored fit. **Guard extreme shapes** still limits shape combinations that would fold the original mesh.

**LOD → Full mesh self-collision** checks the full-detail triangles even when the displayed mesh uses fewer faces. The body is the fixed obstacle. Clothing, fitted armor and simulated capes can move. Shared seam vertices stay together. The solver checks for edge crossings and folds, including within the same garment. During playback a worker computes corrections in the background. On a detailed outfit the latest correction can lag behind movement. Pause or scrub for a fresh solve at that pose. Disable this option to keep the lighter contact cage.

The two-hand setting applies to 68 of 126 handheld models. It is a session setting, as are layer separation and cape simulation. The GLB opens in the selected pose. Idle and Walk carry the arm rotations when clips are enabled. OBJ captures the static pose. The FBX conversion kits use a neutral bind pose with the movement in the clips. Temporary cloth movement stays in the preview.

## Storage and compatibility

Browser storage belongs to the current browser and location. Moving an HTML file, clearing the browser or switching browser profiles may make local drafts and favorites unavailable. The library keeps up to 32 recent entries, including duplicates and recovered drafts. HCC preserves the editable character. Expressions, temporary hidden layers, displaced headwear, camera and playback controls are session or preview settings. An HCC file does not contain an image, a 3D model or a browser library.

Full-resolution 3D export uses the posed hand surface and the selected prop. Body animation is independent of the selected camera. Hand placement is based on a measured central cross-section. Irregular decorative meshes, extreme morphs and overlapping clothing may still intersect. Mixamo exports a simplified clothed character without extras. Unreal and Unity use Blender conversion kits. A successful conversion alone does not establish that either editor imported a character.

## Rebuild and check

Run these commands at the repository root. Generated outputs and optional test dependencies stay in the ignored Saved directory.

```powershell
npm.cmd ci --ignore-scripts --prefix Tools/Preview
node Tools/Preview/buildStudio.mjs --extract
node Tools/Preview/buildStudio.mjs
npm.cmd install --prefix Saved/TestTools --no-save --ignore-scripts jsdom@26.1.0
node Tests/StudioUI.mjs
node Tests/Contact.mjs Saved/Pack
node Tests/MeshContacts.mjs
node Tests/Layers.mjs
node Tests/Cape.mjs Saved/Pack
node Tests/StudioExport.mjs
node Tests/Catalog.mjs
node Tests/Heads.mjs Saved/Pack
node Tests/RegionCoverage.mjs Saved/Pack
node Tests/StyleCases.mjs
node Tests/ShaderCases.mjs
node Tests/VaultCases.mjs
python -B Tests/Verify.py
```

The compiled WebAssembly module ships in `Tools/Preview/contactKernel.js`. After editing `contactKernel.cpp`, run `node Tools/Preview/buildContacts.mjs` with Clang and wasm-ld available, then rebuild Studio. An optional first argument specifies the Clang executable.

See [Fitting and import results](FittingReport.md) for the tested combinations and limits. See [Native editor checks](Exports.md#native-editor-checks) for the isolated Unity and Unreal imports.

The fast build reuses the embedded catalog and checked-in model streams. Changes to the underlying catalog, reference artwork, shader definitions or Blender sources require the original art build. The optional `--manifest` flag takes an explicit list of changed paths and rejects unexpected checksum changes.

## Visual release checks

Use the same camera and quality level for each comparison. Save a front, side and back PNG of a clothed base character, mixed armor and the Aeriel preset. For each look repeat while paused mid-stride. Inspect visible gaps at the scalp, ears and neckline, body intersections through the clothing, hand contact and cape clearance. Repeat on the other body profile. Log the preset, view, lighting and frame for any defect.

**Export → Export options** includes a three-angle PNG and an eleven-style comparison sheet. Each captures the same frame and restores the current style and camera. Choose Full body, Face or Hand first to set the subject.

The LOD menu shows the first rendered frame time, number of draw calls and recent frame intervals. For comparable performance readings, test continuous playback on the intended hardware and record resolution and browser. Verify the resulting GLB or converted FBX in the target engine for scale, material, pose, clips and placement. The component suite stubs WebGL. The export test verifies the GLB rig and original base-color PNGs. Neither captures the live browser image.
