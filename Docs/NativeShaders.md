# Native Shader Style

## What is included

The Unreal source adds eleven style choices to **Shader Style**, including a direct path to the original lit parents for Realistic. Choose **Noir Ink** and use the search field to find a material, a whole piece or a supported detail. Select **Scarlet** or type six sRGB hex digits and press Enter. **Monochrome** blocks a broader color rule. **Disable** allows the parent to apply again. **Black and white** and **Hold for original** preview without writing history. The two eye rows remain independently editable.

The state lives on each appearance and goes through the existing undo and redo history. Material changes alone bypass mesh fitting, loading and animation setup. When a request is already loading the same geometry, its callback reads the latest validated appearance. A shader-only edit affects the thumbnail key. It leaves the geometry key, morph randomization and coverage unchanged.

Native saves use `Saved/Characters/Look2_<name>.hcc`. Open looks for that file first and then `Look_<name>.hcc`. Existing HCC 1 saves remain intact. To open the included example in a running build, copy `Examples/Shaders/Scarlet.hcc` to `Saved/Characters/Look2_Scarlet.hcc`, enter **Scarlet** and choose **Open**.

## Source and import

- `SourceArt/ShaderStyles.json` and `SourceArt/ColorRegions.json` define defaults revision 1 and the 2,733 semantic IDs. Run `python Tools/catalog.py --check` from the project root to verify the generated C++ tables. Run without `--check` to refresh them.
- The material bindings come from original GLB primitive names. For changes to the authored capes, rebuild the GLBs and run `node Tools/Unreal/BroochMasks.mjs` with the preview dependencies installed. Regenerate the color regions and C++ tables afterwards. The tool checks the geometry counts and section names against the native GLBs.
- On Windows, run `Build.cmd -AuditOnly` against the target UE 5.9 installation before following [the build instructions](Windows.md). The importer creates separate `ShaderV1` parents in the existing cooked character directories. Its metadata records a digest of the importer, HLSL and both rendering definitions. A stale or untagged parent stops import. Move that package aside in the editor to retain edits before rebuilding it.
- The shared HLSL consumes the existing tints, armor switches and vertex colors. Opacity masks and glass opacity stay on separate graph outputs. Each avatar owns its dynamic instances. A missing parent produces a build status warning, retains the original material for that section and preserves the requested shader in the preset.

## Presets and verification

HCC 2, catalog 5 adds a shader ID, defaults revision, sorted integer control edits and sorted color rows before the exact LF terminator. Family names double as override keys. A color row contains an ID, 0 or 1, Original, Custom or Monochrome, and a lowercase six-digit color for Custom or a dash otherwise. Disabled and dormant rows count toward the 768-row limit. The original 65,536-byte cap applies. HCC 1 catalogs 1–4 validate against their previous rules before migrating to Realistic.

Run these checks from the project root with C++20 and Node installed.

```sh
g++ -std=c++20 -O1 -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public Tests/ShaderCheck.cpp -o ShaderCheck
node Tests/ShaderCases.mjs --emit | ./ShaderCheck | node Tests/ShaderCases.mjs --verify
python Tests/NativeSurface.py
```

The portable round trip covered all eleven styles, 768 of the longest region IDs and every tweak in 36,860 bytes. It also checked 2,130 truncations, invalid settings, independent avatars, undo, dormant choices and stale requests. The optional Python test uses libshaderc to compile the isolated 19-input HLSL expression to SPIR-V.

## What still needs an installed engine

Unreal compilation, editor import, in-engine images, animation playback, packaging, performance and Windows hardware checks are unverified. Standalone shader compilation cannot verify Unreal material graphs, material permutations or rendering on a target device.

- The native panel uses labeled buttons, hex entry and a searchable region list. The browser provides rendered style thumbnails, viewport ID picking, a system color picker and reusable swatches.
- The native stylized path uses controlled lighting, a local rim for ink and a dithered palette for Retro. A depth-aware screen-space silhouette and separately upscaled low-resolution character buffer are absent. Partial style strength blends against the controlled lighting approximation. Realistic and zero-strength materials use their original lit parents.
- The samurai knot, iris and face use pre-skinned coordinate masks in Unreal. Check fit and leakage on both imported rigs, especially under extreme shapes. Cape clasp spans and lining sections are derived from the native GLBs. Browser-only portrait projections and supplemental head geometry remain unavailable on the original Unreal meshes. Their rules remain dormant.
- Separate native outfit draw sections now allow independent materials on mixed suit layers. Measure the additional draw calls and CPU uploads on the intended hardware. Compare changing colors during a walk, loading a second character with another style, swapping outfits rapidly, returning to Realistic and reopening the saved preset before release.
