# Editable characters and interchange

Open SK_Female_Dawnwarden.blend or SK_Male_Dawnwarden.blend to edit the [sportswear](SizeCharts.md) and [Dawnwarden](Armor.md) layers. The assembly opens in sportswear. The original Sculpt measurements below refer to the base models and clothing.

Start with `SourceArt/Male/SK_Male.blend` or `SourceArt/Female/SK_Female.blend` in Blender 4.3.2. Keep the complete `SourceArt` folder together. Both files resolve their texture references through the adjacent `Upstream` directory.

## Inspect a master

1. Open a working copy. Select **Body** and open **Object Data Properties → Shape Keys**. Set a key between 0 and 1. All keys default to 0. Watch the same deformation on the relevant garment or face detail. Blender drivers connect those secondary keys to Body.
2. Try **Muscle** or **WaistSize**, then **ChinWidth** or **NoseProjection**. For an expression, use **Smile**, **Frown**, **LipPurse**, **BrowRaise** or **Squint**. The master retains 132 appearance keys for asset compatibility. The current runtime uses 130. The last five are expression channels. Use one side of a size pair at a time. **BuildLean** and **BuildHeavy** are the weight pair. The other controls use the main name for positive values and the **Small** suffix for negative values. Blender exposes raw keys. The runtime adds slider response, interaction adjustments and an overall scale.
3. The initial preview uses **Base** and **Hair**. To inspect an outfit, enable **OutfitA** or **OutfitB** and switch off **Base**. Match viewport and render visibility. Keep one complete clothing layer enabled throughout. See [Garments.md](Garments.md) for section visibility and the fit test.
4. For a motion check, unhide **Armature**, select it, open the Dope Sheet in **Action Editor** mode and select the matching action. Idle runs on frames 1–97 and Walk on frames 1–31 at 30 fps. Each loop repeats the first pose on the final frame. The walk stays in place. Reopen the source to return directly to the neutral, unposed master.
5. Use Material Preview for transparent brows and lashes. Solid viewport shading may display the opaque outlines of their cards. These files have no scene lighting or camera.

## Interchange files

The two profiles use equal blends of the three adult MakeHuman hm08 young macro targets for their respective profile. Each source has 13,380 skin vertices in original body order, 26,756 body triangles and a single UV atlas. Both rigs have 163 bones in the same hierarchy with distinct rest transforms. Neutral body heights are approximately 173.04 cm and 158.98 cm. One Blender unit represents one centimeter. The source faces negative Y, with Z up.

| Per-profile file | Contents | Triangles | Material slots |
|---|---|---:|---:|
| SK_&lt;profile&gt;.fbx | Joined skin, eyes, brows, lashes, teeth, tongue and preview suit | 45,448 | 9 |
| SK_&lt;profile&gt;_OutfitSport.fbx | Biker shorts and fitted top | 9,010 female / 10,487 male | 4 |
| SK_&lt;profile&gt;_OutfitA.fbx | Everyday outfit | 18,120 female / 18,264 male | 4 |
| SK_&lt;profile&gt;_OutfitB.fbx | Trail outfit | 22,080 | 4 |
| SK_&lt;profile&gt;_Hair.fbx | Short crop | 9,616 | 2 |
| A_&lt;profile&gt;_Idle.fbx | Rig and idle animation | — | — |
| A_&lt;profile&gt;_Walk.fbx | Rig and walk animation | — | — |

Use separate skeleton assets for the profiles. Import the main FBX first. Import each clothing mesh, hairstyle and animation against the matching skeleton. Check dimensions, section names, weighting and morph names after import. The Blender exporter produces binary FBX 7.4. Unreal importer compatibility still requires a test in the target engine.

Body weights are normalized and capped at eight influences. Garments and hair use up to four. The root is at the pelvis. It is unsuitable for direct floor-based root-motion extraction without conversion. Original skeleton punctuation in bone names was changed to underscores. Bone roll comes from the supplied planes and a local orientation convention. The hierarchy has no declared Manny or Quinn equivalence. Reauthor retarget mappings and resolve limb axes before sharing animation.

The main FBX uses **Skin**, **SkinCovered**, **Eyes**, **Brows**, **Lashes**, **Teeth**, **Tongue**, **BaseKnit** and **BaseBinding**. Skin and SkinCovered share the profile's 2K diffuse texture. The eyes use the textured inner globe and a specular highlight. The fully transparent outer shell was removed because opaque importers obscured the globe. Connect the alpha channel for brows and lashes. The source uses Principled BSDF with scalar roughness. Dedicated normal, roughness, ORM, subsurface and pore maps remain unbuilt.

## Rebuild and check

Run from the CharacterLab project directory. The first command regenerates and overwrites the authored source masters, animation clips, mesh exports and build records. Preserve any manual edits separately. The second regenerates the validation records. The third runs the independent static garment screen.

```sh
blender -b -t 4 --factory-startup --python-exit-code 1 -P Tools/Art/build.py
blender -b -t 4 --factory-startup --python-exit-code 1 -P Tools/Art/validate.py
blender -b -t 4 --factory-startup --python-exit-code 1 -P Tools/Art/wardrobe.py
```

The Blender scripts use the bundled NumPy package. They parse only the pinned CC0 geometry, targets, rig, weights and texture data. No MakeHuman program or Blender extension is required. Each profile's **Build.json** records its exact neutral recipe, per-key source coefficients, parent hierarchy, material names, dimensions, component counts and skeletal mesh FBX hashes. **Validation.json** adds displacement measurements, animation hashes, numerical round-trip errors and per-frame contact counts. Fresh FBX exports may differ at the byte level between runs.

## Results and limitations

Blender 4.3.2 reopened both editable masters and reimported eight mesh files and four animation files. It recovered the expected hierarchy, materials, skinning, sizes and morph sets. Six tracked joint positions matched the source across every animation frame to within 0.0011 cm per coordinate. Those joints were root, head, both wrists and both feet. Both masters kept all 137 nonzero shape keys.

Both bodies passed all 137 isolated target checks. Of 9,458 raw stress configurations per profile, 185 on Male and 216 on Female had triangles turned past their original plane. These occurred only in combinations. The Blender screen includes each key, every pair, the raw sum and four signed stress combinations. The raw screen can combine mutually exclusive targets. Both the web editor and C++ use paired controls and apply the interaction rules in the catalog. A projected triangle test cannot exclude nonlocal self-intersections.

All 672 isolated size and clothing tests passed in the rest pose. With native weights applied, 404 of 18,480 tests of two simultaneous endpoints and 15 of 24 all-control stress tests had contact. See [the garment screen](Garments.md) and [body measurements](SizingTests.md).

### Animation samples

The motion screen took nine frames per clip with three clothing choices, two actions and two profiles. 438 of 756 sampled motion cases had some body and garment contact outside the hidden skin section.

| Shape set | Contact before masking | Contact outside SkinCovered | Tests |
|---|---:|---:|---:|
| Neutral | 29 | 8 | 108 |
| Slim reference | 54 | 52 | 108 |
| Heavy reference | 54 | 0 | 108 |
| Body mass at −100 | 108 | 108 | 108 |
| Body mass at +100 | 108 | 108 | 108 |
| Lean stress | 89 | 54 | 108 |
| Heavy stress | 108 | 108 | 108 |

The last two rows deliberately stack raw keys at 1. The lean test combines BuildLean, UpperArmSize, CalfSize, EarSize, NoseLength and BrowRaise. The heavy test combines BuildHeavy, Muscle, WaistSize, HipSize, ChestSize and Smile. These rows do not represent the supplied Slim and Heavy references. Triangle counts include seams and repeated loop endpoints. A contact is a warning, and may be inside the outfit.

The length controls change the fitted surface in the rest pose. They do not rebuild the skeleton, animation or ground contacts. Extreme length combinations can shift a bend away from an elbow or knee. Review arm and sleeve weights, footwear, jaw and eye contact, the hairline, ground clearance and pose correctives before approving animation. Only LOD0 is present. The source contains no dynamic cloth, automatic skeletal refitting, production retargeter or engine performance measurements.
