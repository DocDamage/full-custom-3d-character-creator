# Character Lab | Shader styles

**Implementation plan · Fit Studio · Offline browser editor and Unreal Engine 5.9**

## What the player gets

Choose **Shader Style** on the left, select a look, and see the current character change immediately. The same head, proportions, armor, hairstyle, cape, wings and animation stay in place. Save the look with the character. Keep **Realistic** as the default for existing presets.

**First playable set** — Put the same walking samurai on screen in Realistic, Anime, Superhero Comic, Hand-Painted and Noir Ink. Switch between them without interrupting the walk. Save the Noir Ink character with a single red knot, reopen it in both editors and verify the accent. Switch back to Realistic to confirm the original colors survived. Prove this on one character before expanding to eleven looks.

**Status** — Planned feature. The existing project files are unchanged. Native behavior needs testing in the installed Unreal build.

[Eleven styles](#1-art-direction) · [Choosing color areas](#choose-exactly-what-gets-color) · [Implementation](#3-build-against-the-current-project) · [Saving](#5-saving-characters-and-selections) · [Delivery and tests](#6-delivery-order-and-exit-tests)

## 1. Art direction

The first five looks test face readability, linework, brushwork, selective color and the ability to restore the original materials.

| Release | Menu label | What makes it recognizable | What to inspect |
|---|---|---|---|
| First | Realistic | Current textured materials, studio reflections and skin shading | Same output as the current editor under matching light |
| First | Anime | Two or three bands of light, soft face shadows, shaped hair highlights and thin colored lines | Eyes stay expressive. A moving shadow never cuts a cheek into noisy patches |
| First | Superhero Comic | Bold outer ink, deep shadow shapes, sharp metal glints and optional halftone dots | Gold trim reads against black steel. Dots fade before they shimmer |
| First | Hand-Painted | Broad color masses, warm lights, cool shadows and directional brush grain | Strokes follow the coat and cape during a walk |
| First | **Noir Ink** | Frank Miller–inspired black and white with user-selected spots of color | Black armor stays legible through white cuts of light. Only chosen details carry color |
| Second | Manga | Monochrome ink, solid blacks, white highlights and controlled screen tones | Face and dark hair stay separate in grayscale |
| Second | Cartoon | Rounded light transitions, simplified highlights, strong colors and soft rim light | Distinct from Anime even with outlines disabled |
| Second | Dark Fantasy | Muted midtones, rich shadows, worn surface detail and restrained highlights | Both dark and light skin tones remain readable in shadow |
| Second | Watercolor | Translucent-looking washes, paper grain and soft pigment pooling near edges | The background stays clean. Fine features survive close-ups |
| Second | Clay | Matte sculpting material, broad soft highlights and optional tint | A useful way to inspect silhouettes, anatomy and armor forms |
| Second | Retro PS1 | Low-resolution character rendering, limited color values, dithering and pixel sampling | The interface stays sharp. No vertex jitter or changes to actual mesh detail |

All eleven looks use the existing rigs. Shaders change how surfaces catch light and display detail. Larger anime eyes, different jaw shapes and exaggerated superhero builds belong in optional head and body presets. Choosing a shader must never apply those changes automatically.

### Featured look · Noir Ink

**The shot to aim for** — A white slash catches the crescent of the samurai helmet. Most of the face disappears into black, with a sliver of light along one cheek. The player selects the knot at the waist and makes it scarlet. It becomes the only color. The gold armor, red banner and remaining cords all read in black and white.

- **Light and shape.** Use broad solid blacks, white negative space and narrow white cuts on armor edges. Allow a small anti-aliased transition at boundaries. Avoid gray washes, gradient shading, halftone dots and crosshatching. Those textures belong to Manga and Comic.
- **Face.** Protect a few landmarks such as the eye line, nose bridge and lip edge with a local threshold adjustment. Check the result from the side and on multiple skin tones. Avoid bright outlines around every eyelash or plate.
- **Starting state.** Start with a completely black-and-white character and an empty selection. Set Black coverage to 50% and Edge light to 25% as starting values for testing. Show **Choose color areas** beside these controls. The artist decides what stays colored.

### Choose exactly what gets color

1. **Pick on the model.** Click **Choose color areas** and hover over the character. Outline the selectable region temporarily and show its name. For example, hovering over the waist can show **Samurai → Belt → Front knot**. Click to add it. Click again to remove it. Dragging continues to orbit. Escape exits picking.
2. **Choose the size of the selection.** Switch between **Detail**, **Material on this piece** and **Whole piece**. Make Detail the default where an authored mask exists. A separate **Color all matching materials** action can deliberately select all gold trim. Never select matching colors automatically.
3. **Use the list when a detail is hard to reach.** Show searchable groups for face, hair, clothing, armor, capes, wings and accessories. Include separate left and right targets when the data supports them. A player can select only the left iris, both irises, a cape lining, individual armor trim or an entire wing. Highlight the same region in the viewport and list. Keep the list keyboard accessible.
4. **Set the color.** Offer **Keep original**, a color picker with hex entry, saved swatches and **Use one color for all selected**. Keep original follows the current hair dye, cloth or armor finish. A custom swatch is local to Noir Ink. Picking a new region starts it at Keep original. Offer scarlet as a one-click swatch.
5. **Combine selections.** Each region has an independent swatch, visibility toggle and remove button. Allow multiple colors. More specific choices win over broad ones. Include **Keep black and white** to exclude a detail from a larger selection, such as coloring a cloak while keeping the clasp black and white.
6. **Review and save.** Hold **Black and white** to preview the character without accents. **Clear colors** removes all selections in one undoable action. The saved character retains every enabled and disabled choice. Preserve these choices when switching to a different shader and back. **Reset Noir Ink** intentionally clears them.

**Examples the interface must support**

| Player action | Result |
|---|---|
| Select only the samurai belt knot and choose scarlet | The other cords, banner and gold trim stay black and white |
| Select both eyes in blue and the cape lining in red | The two groups retain different colors. The outside of the cape stays monochrome |
| Select the right wing and choose Keep original | Only that wing returns to its authored colors |
| Select the entire cape and exclude its clasp | The clasp stays black and white even if the cape swatch changes |
| Remove a selected item, equip another and then restore the first | The original item's choices return. Its color never jumps to the replacement |

**Keep the noir look under player control.** Small accents are the suggested starting point. Do not impose a percentage limit, reduce a user's selection or automatically substitute a colored area. A full red cape is valid if the player picks it.

## 2. Editor experience

- Place **Shader Style** beside **Skin** and **Armor**. Keep Hairstyles, Capes and Wings as separate asset pickers. The existing Studio, Warm and Cool buttons continue to control lighting.
- Use eleven labeled thumbnails rendered from one actual Character Lab character in the same pose and lighting. Selecting a tile previews the user's current character. Show the current look by name, keyboard focus and a checkmark.
- Show only controls that affect the selected look. Start with a short row of controls, then expose **Fine tune** and **Material overrides**. Keep orbit, camera framing, expression and playback time unchanged.
- Provide **Hold for original** to temporarily show the same current character in Realistic. Releasing the button or losing focus restores the active look. Keep **Compare** for the existing saved-state comparison. Neither comparison writes history.
- One slider drag creates one undo step. **Reset style** restores that tile’s defaults. For Noir Ink, label this action **Reset Noir Ink** and make it undoable. **Realistic** shows the original materials and keeps the saved Noir choices dormant. A tile change uses the new style’s defaults on first visit and restores earlier edits on return. Each change can be undone. Outfit, body and head edits retain the active look. **Reset all** restores Realistic and clears the saved color choices.
- Preserve the choice through profile changes, equipment swaps, save/load and undo/redo. Keep normal character randomization independent. A future **Randomize style** action can be opt-in.

### Proposed controls

| Control | Starting design | Behavior |
|---|---|---|
| Style strength | 0–100%, steps of 5 | Blend the stylized result with the base. Zero also removes edges and patterns |
| Outline width | 0–4 px at 1080p, steps of 0.25 | Scale for output size, clamp at distance and suppress tiny internal edges |
| Shadow strength | 0–100%, steps of 5 | Adjust separation of dark and light regions while protecting eyes |
| Saturation | 0–150%, steps of 5 | 100% preserves the authored color balance. Hide for monochrome looks |
| Brush strength | 0–100%, steps of 5 | Use only for Hand-Painted and Watercolor |
| Ink pattern | 0–100%, steps of 5 | Set halftone or screen-tone intensity in Comic and Manga |
| Material overrides | Inherit or 0–100%, steps of 5 | Independently scale the effect on skin, eyes, hair, metal, cloth, leather, capes and wings |

Use one global style with local strength adjustments for the first release. For example, an Anime character can use the full effect on hair, 65% on steel and 20% on eyes. Resolve the visible material's family once. A gold trim section on a cloak counts as metal when its authored data identifies it. In color styles, an override of zero retains the base surface. Outline width remains a character-wide control. In Manga and Noir Ink, overrides control local contrast and detail inside the monochrome palette. Only the regions selected in Noir Ink can introduce color. Hide the global blend and saturation controls for both monochrome looks.

## 3. Build against the current project

Start from **CharacterLab-UE59-Styles.zip** and the standalone character creator master plan. The Styles project includes the armor, 280 head presets, 60 hair options, 60 capes and 60 wing sets. Its browser renderer uses Three.js 0.175.0 with WebGL 2. The Unreal source targets 5.9. Treat the installed engine and a successful local build as the authority for native behavior.

| Existing code | Implementation decision |
|---|---|
| `Tools/Preview/app.js` and `styles.js` | Add a dedicated `shaderPanel.js` with the existing commit, history and comparison behavior. Keep asset IDs separate |
| `Tools/Preview/scene.js` | Split material updates from mesh fitting. The current full refresh resets the cape. A style-only change must skip that path |
| `Tools/Preview/portrait.js` | Preserve the existing skin projection, iris logic, shader hooks and program keys |
| `Tools/Preview/attachments.js`, `headpieces.js` and the three accessory generators | Register new objects as they appear. Release their style resources when removed |
| `Tools/Preview/wire.js`, `Tools/catalog.py` and `Public/HccStarter.h` | Generate a shared list of valid choices and maintain strict cross-editor preset compatibility |
| `Tools/Unreal/ImportLab.py`, `HccAvatarComponent.cpp`, `HccStyles.cpp` and `HccPanel.cpp` | Author and validate native materials in the editor. Apply them per character at runtime |

The browser currently does more with portraits than the Unreal starter. A native face can differ because fitted portrait textures, supplementary deformations and some fantasy geometry are browser features. Record the Realistic baseline separately in each renderer and compare the change in shading. Track missing native head features separately from shader defects.

## 4. How the renderer should work

**Shared definition.** Create `SourceArt/ShaderStyles.json` with immutable IDs, display labels, defaults, supported controls, curve and pattern references, material responses and quality fallbacks. Generate the browser data and a C++ lookup table from that one source. Keep a revision for authored defaults. Include small original or licensed lighting ramps, brush marks, ink screens and paper grain with their provenance. Ship them offline.

**Order of operations**

1. Run the existing fit, skinning, expressions, visibility masks, level of detail and accessory logic when the character changes. Preserve the resulting geometry.
2. Resolve existing skin tone, fitted portrait, iris, hair dye, underlayer color, armor finish, vertex colors, opacity and emission. Capture these as the inputs to shading. Repeated switches must never tint an already tinted color.
3. Apply the selected lighting response by material family. Preserve the separation between skin, gold, polished steel, lacquer, dyed cloth and leather. Keep hair highlights broad and suppress busy detail around the mouth and eyes.
4. Apply brush and wear patterns in stable UV or rest-position coordinates. Use a stable local mapping on procedural pieces without UVs. Filter fine patterns as they shrink. Preserve alpha and apply output color conversion once.
5. Add optional silhouettes and screen-space effects to visible character pixels only. Respect occluders, avoid seams between armor pieces and keep the floor, interface and world untouched. Keep transparent lashes and glass wings out of the solid silhouette unless a tested mask is available.

**Face quality gate.** The fitted portrait can already contain painted lighting. Check it with side light and a rotating camera before approving Anime. If two conflicting shadows appear, reduce low-frequency portrait contrast inside a face mask while retaining eyes, brows and lips. Keep the original texture untouched. If an individual head still needs artwork, flag its ID for a separate texture pass.

### Region selection and masks

- Define the same named regions for both renderers in `SourceArt/ColorRegions.json`. Use stable semantic IDs such as `Armor.SamuraiBelt.FrontKnot`, `Eyes.Left.Iris` and `Wings.FTH-08.Right`. Use the wearer's left and right. Store asset-specific selections against the asset ID. Keep anatomy selections such as iris color across compatible heads. A hidden or missing target becomes dormant. Removing a part must never delete its rules. Save any reusable swatch palette as an editor preference. Save the exact chosen color with the character so it works without that palette.
- Start with selectable pieces and per-piece materials. Add authored detail masks for the front knot, irises, trim, lining and wing sections. `SamuraiBraid` appears on several pieces. Even within the belt, a section can contain multiple cords. Isolate the knot with a local mask. Use existing UVs where reliable and side-specific vertex or procedural attributes where UVs overlap or are missing. Maintain correspondence at every detail level without changing the original masters.
- For viewport picking, render a small on-demand ID buffer using the visible pose, deformation, depth, active detail level and alpha cutouts. Decode the ID under the pointer and resolve it to a stable region. Keep IDs free of tone mapping, color conversion, blending and edge smoothing. Never persist triangle indices, draw order, screen coordinates or temporary buffer IDs. Let the list handle occluded details and ambiguous transparent layers.
- Resolve a selection by the most specific enabled rule, then material on that piece, then whole piece, then monochrome. A disabled row lets its parent apply. An explicit black-and-white rule blocks the parent. Bulk selection expands into individual rows for the currently equipped items. No automatic selection of future items. If the player selects both eyes and then changes one, keep separate left and right entries so the two choices can be edited independently.
- Produce the ink image first. Restore color only inside the resolved, visible masks. Keep original uses the tinted surface color. A custom swatch replaces its hue and chroma while preserving local light and ink detail. Keep absolute ink shadows black and highlights readable. Preserve alpha. Test for color spilling from reflections, glow or the edge filter. A montage or thumbnail must exclude selection overlays.
- **Honest granularity.** If a part lacks a detail mask, label the available piece or material and disable unavailable finer choices. A future freehand brush could author new masks on supported surfaces. Freehand painting and portable user-painted textures are a separate feature.

### Browser implementation

1. Bundle definitions and small textures in `Tools/Preview/make.py`. Keep the HTML usable offline. Keep `styles.js` for accessories. Add focused shader, picking and mask modules.
2. Install the new shading hooks after the portrait and iris hooks. Chain their existing `onBeforeCompile` and `customProgramCacheKey` logic. Include shader structure and material family in the program key. Use uniforms or a compact lookup texture for slider and swatch changes. Do not compile a new program per swatch.
3. Create one render function for animation, still frames and the PNG snapshot. `scene.js` currently renders them through separate calls. Mark a style-only change dirty without calling the full `show()` path. Register newly equipped objects after fitting. Release masks, targets and material bindings on disposal.
4. Keep Realistic on the existing direct render path. Run optional edge and paper effects only where needed. Retro renders the character at lower resolution and upscales it separately. Use a readable, temporary marker for picking that never appears in the exported portrait.

### Unreal implementation

1. Start with `Build.cmd -AuditOnly` on Windows and compile a small 5.9 test before expanding the material library. Use the project's existing importer and separate editor, runtime and UI modules. Create versioned material assets alongside the originals. Detect stale generated assets on repeat imports and preserve user edits.
2. Build shared material functions for lighting bands, ink, brushwork and color masks. Keep opaque, masked and translucent surfaces separate. Start with a controlled light direction for stylized shading in the creator. Validate lighting in the intended game map separately. Do not assume a standard material exposes every light or shadow term.
3. In `HccAvatarComponent.cpp`, update per-avatar material instances after `ApplyStyles` on both reused and newly loaded meshes. Extend `HccStyles.cpp` beyond hair to capes and wings. Retain `StyleTint`, `SkinTint`, `TrailTint`, `VisibleRegion`, armor finishes, opacity and vertex colors. Reapply the latest state after asynchronous swaps. Never change shared parent materials at runtime.
4. Use an avatar mask and depth comparison for visible outlines. Coordinate stencil values with the host game. Use a separate region lookup for detailed picks. Never allocate one global stencil value per selectable detail. Provide the same searchable region list in `HccPanel.cpp`. Test adjacent characters with different styles and overlapping silhouettes.

## 5. Saving characters and selections

**Recommended format after adding multi-area color selection** — Introduce **HCC 2, catalog 5** with a bounded rendering section. The current **HCC 1, catalogs 1–4** reader expects fixed counts, a single SkinTone material value and an exact terminator. A dedicated section keeps a variable number of colors outside armor and morph data. Confirm that these version numbers are still free before merging.

| Saved data | Rule |
|---|---|
| Active shader | Stable ID such as `NoirInk` and a defaults revision |
| Adjustments | Sparse rows by style, control and material family. Use validated integer steps and restore previously edited styles |
| Color choices | One row per target ID with enabled flag, mode and optional six-digit sRGB swatch. Include dormant rows on every save, even when the active style is Realistic. Modes are Original, Custom and Monochrome |
| Local preferences | Leave lighting, quality, camera, wireframe, hover, selection mode and temporary comparisons out of the character file |

- Extend the plain C++ `Hcc/Model.h`, `Preset.h`, `Session.h` and starter migration path together with browser `wire.js`. Store rendering state inside appearance history. Keep it out of morph randomization, coverage masks, mesh requests and geometry cache keys. Include it in rendered thumbnail keys.
- Use identical field order, ASCII identifiers, sorted records, LF endings and the existing 65,536-byte cap. Size-test a fully populated preset. Check bounds before accepting an edit. Reject malformed colors, duplicate targets, unknown IDs and unsupported versions without replacing the active character. Never silently discard user selections.
- Validate old files with their original rules first. Migrate them to Realistic with no overrides and an empty selection. Keep the old saves intact. Write new saves separately. Provide an explicit **Export for older editor** option only if it warns that shader data will be omitted.
- Update version checks in `Tools/catalog.py`, `Tools/Preview/pack.py`, `Tools/Build.ps1`, `Tests/Verify.py` and the preset fixtures. Preserve old catalog definitions and evidence. Do not classify a shader or a color target as a new armor item.
- A valid selection temporarily unavailable on one renderer stays in the file and is identified in the UI. HCC carries the editable look. PNG captures its appearance. Existing GLBs and FBXs remain usable. Matching custom shaders in other engines requires a separate implementation.

## 6. Delivery order and exit tests

| Stage | Work | Evidence required to move on |
|---|---|---|
| 0 · Baseline | Freeze the current build, author region IDs, audit engine and inventory all material slots | Matching reference cameras and lighting, existing tests recorded, original project untouched |
| 1 · Color selection prototype | Realistic and Noir Ink on a samurai. Pick, recolor, exclude and restore parts in the browser. Prove one native mask | A red knot with a monochrome banner, a second independent color, and a clear-all capture |
| 2 · First five | Add Anime, Comic and Hand-Painted. Implement both editors, HCC migration and undo | Five matched captures of the same walking character. A browser → native → browser round trip retains the exact choices |
| 3 · Full library | Add Manga, Cartoon, Dark Fantasy, Watercolor, Clay and Retro PS1. Finish material overrides and selection coverage | Eleven distinct looks on both profiles, a region coverage report and no broken original controls |
| 4 · Release | Profile, stabilize, document and package | Updated offline HTML, source and plugin, versioned presets, comparison sheet, mask inventory, migration tests and packaged Windows build results |

### Acceptance checklist

- [ ] **Player control.** Start monochrome. Pick the knot without coloring other cords. Give eyes and cape different colors. Exclude the clasp. Undo and redo. Unequip, replace and restore an item. Test Clear colors, temporary preview, switching away and reopening the file.
- [ ] **Color isolation.** In fixed-light captures, compare fully monochrome and selectively colored frames against an independent expected mask. Outside approved areas, require neutral RGB within two 8-bit levels on opaque character interiors. Evaluate anti-aliased edges and transparency separately. Check that the selected swatches are actually visible and the background is unchanged.
- [ ] **Appearance.** Review close-up, full-body, rear and isometric views under Studio, Warm and Cool. Capture Rest, Idle and Walk, with LOD 0–3 where available. Check line thickness, face detail, mask alignment, pattern shimmer and exposed seams. Switching styles must preserve vertex positions, pose time and cape motion.
- [ ] **Coverage.** Exercise all 280 heads and 180 accessories in Realistic and Noir Ink. Review a representative subset across all eleven looks. Include both body profiles, all twelve fit presets, size steps 01, 05 and 20, sportswear, both Samurai fits, Dawnwarden, Obsidian, Mirror, a hood, a translucent wing and a simulated cape.
- [ ] **Compatibility.** Round-trip the same new fixtures through JavaScript and C++ and compare canonical bytes. Read legacy catalogs 1–4. Test truncation, invalid swatches, unsupported IDs, rapid swaps, stale loading callbacks, same-seed body randomization and independent avatars. Refresh the asset manifest and run the integrity verifier.
- [ ] **Performance.** Measure Realistic first. Test one avatar on the Iris Xe laptop and an RTX 3060 desktop. Use the master plan's proposed 1080p/60 fps desktop scene with four heroes and six enemies. Record median, p95 and p99 frame times, GPU time, memory, first-use hitches, pick latency, 50 swaps and 10 level transitions. Record actual results separately.
- [ ] **Fallbacks.** On lower quality settings, reduce outline resolution, pattern samples and paper effects first. Keep the selected areas and colors. If an effect fails, report it and retain the requested look in the preset. Run editor import, packaged Development and Shipping smoke tests on the installed engine. List missing native capabilities explicitly.

## Project references

The working baseline is the Styles archive, especially `Docs/Styles.md`, `Docs/Heads.md`, `Docs/Armory.md`, `Docs/Core.md` and `Docs/Windows.md`. The hardware and release goals follow the standalone character creator master plan, sections 9–12.

Implementation references include [Three.js material hooks and caching](https://threejs.org/docs/pages/Material.html), [Epic's material instance guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/instanced-materials-in-unreal-engine) and [Epic's post-process and stencil guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-materials-in-unreal-engine). Verify behavior against the pinned browser dependency and installed Unreal headers before shipping.
