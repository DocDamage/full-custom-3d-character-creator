# Shader Style

Open **CharacterLab.html**, then **Open preset** and select **Examples/Shaders/Scarlet.hcc**. Switch to **Full body** and **Walk**, then open **Shader Style** in the left menu. Scroll the menu if necessary. All eleven cards show one matched camera and walking frame from the editor. **Hold for original** temporarily displays Realistic. **Compare** displays the saved appearance. The camera button captures the rendered character without the selection highlight.

## Selecting a look

The Realistic tile keeps the existing studio lighting, textures and reflections. Anime shades the surface in bands. Superhero Comic and Manga expose an ink screen under **Fine tune**. Hand-Painted adds directional grain, Watercolor soft washes, Cartoon broader lit shapes and Dark Fantasy a colder shadow. Clay shows the sculpt with optional surface tint. Retro PS1 renders the character separately at a lower resolution, then samples the image on a pixel grid.

**Fine tune** varies by style. Outline widths are in pixels at 1080p. Material overrides scale the local style effect. Move a family slider fully left to inherit. Monochrome looks keep their palette when contrast changes. **Reset style** affects the current style. **Reset Noir Ink** also clears the saved colors. **Reset all** restores the default character and Realistic.

## Noir Ink

Start with an unstyled character to see black and white without accents. Black coverage starts at 50% and Edge light at 25%. Try these steps.

1. Click **Choose color areas**. Hover for the region name and click the model. Click again to remove a region. Drag to orbit. Escape exits picking.
2. Choose Detail, Material on this piece or Whole piece. The smallest available region is shown for Detail. For a small feature, search the list below the controls and expand its group. The eyes and wing sides use the character's left and right.
3. Click a selection row to edit it. Keep original follows the equipped finish. Choose a swatch, click the color well or enter a six-digit RGB code. Saved swatches stay in this browser when local storage is available.
4. A more specific choice wins. **Keep black and white** excludes a detail. Disabling a row lets the parent's rule apply. Use the × button to remove a rule. Replacing an item makes its rules dormant until you equip that exact item again.
5. **Color all matching materials** applies to currently visible materials with the same material tag. **Use one color for all selected** copies the current color mode to every selected area except explicit black-and-white exclusions. Hold **Black and white** to inspect the result without accents. **Clear colors** is one undoable edit.

The editor generates a one-pixel ID buffer only while picking. It uses the active camera, skinning and mesh detail. Transparent surfaces with alpha below 0.29 are ignored for viewport picks. Use the list for obscured details. The turquoise highlight is temporary. The master meshes are unchanged. The original belt primitive ranges come from connected components in each bind mesh. Regenerate those ranges if the source topology changes. The clasp mask is authored inside the brooch generator. A separate inner lining exists on CP-05, CP-06, CP-40 and CP-60.

## Files and limitations

**Save preset** writes HCC 2, catalog 5. Characters saved by older releases load with the original materials. Older editors cannot open new files. The 768 rule limit includes dormant selections. HCC stores frozen hexadecimal swatches, independently edited styles and material overrides. It excludes camera, environment, playback controls, temporary comparisons and the hover state. Save PNG for a matching still and HCC for the editable character. Exported GLBs and FBXs use standard surface materials.

The native project has separate shader sources, a list picker and importer. See [Native Shader Style](NativeShaders.md) for differences. Hardware benchmarks, Unreal 5.9 compilation and image parity with Unreal have not been verified. The web renderer uses an object silhouette, not a world occlusion pass. The preview does not provide a freehand brush. Layered surfaces, extreme edits and fine translucent features can still require visual review.

## Reproducing the checks

Use the Node dependencies installed for the preview. The final argument of the browser tests is an optional local Chromium path. The tests use Python Playwright and a WebGL 2 browser. Run one graphics test at a time on low-memory machines. The packed folder contains the Female and Male gzip files used by make.py.

```sh
python Tools/shader_regions.py
python Tools/catalog.py --check
node Tests/RegionCoverage.mjs packed
python Tests/RenderStyles.py CharacterLab.html captures
python Tests/InkSelection.py CharacterLab.html selections
python Tests/ShaderSheet.py captures Comparison.png
```

The sheet utility needs ImageMagick and DejaVu Sans. See **Docs/Tests/StudioChecks.txt** for tested cases. The samples cover a subset of poses and combinations. The geometry inventory checks each selectable ID separately from complete viewport captures.
