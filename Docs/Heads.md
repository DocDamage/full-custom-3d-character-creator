# Heads and Armory

[Open the offline studio](../CharacterLab.html) · [Female gallery](Tests/Female-Heads.png) · [Male gallery](Tests/Male-Heads.png) · [Twelve sample renders](Tests/CharacterLab-Heads.png)

## Start with a face

Use the **Heads** panel. Pick a body profile, filter by group or type a code such as **TIE-03** or **AM-01**. Each tile shows one of the supplied references. The 3D view shows the resulting preset. It starts with W-01 on Female and hair off. Select the same tile again to reapply its original settings.

- **Face details**, **Nose**, **Mouth** and **Ears** adjust the selected face. **Advanced** reveals the additional face and nose controls.
- **+ Hair** shows the chosen cut or the original swept crop. **Shave** hides it. [Hairstyles](Styles.md) contains the 60 additional cuts. A helmet hides the hairstyle and conflicting horns or ears. **Hide helm** removes the helmet from the look and can be undone.
- **Reset** in Heads returns the original base head and keeps the tint, outfit, armor, hairstyle, head size and body proportions. Reset the tint separately under **Skin**. **Reset all** restores the original sportswear look with the swept crop.
- **Save preset** writes the selected ID and your edited values. **Open preset** restores them. A sample save for each head is under [Examples/Heads](../Examples/Heads).
- Switching profiles keeps the slider values and clears the selected head. Choose a tile in the new profile to load that head's shape and skin. Locked controls apply to seeded randomization. They do not prevent an explicit head choice.
- The former Beauty control has been removed. Catalog 3 files are validated before the obsolete field is discarded. Catalogs 1 and 2 retain their existing migration rules. Old saves load with the base head until you choose a new one.

## Inventory

| Sheet | Codes on the reference | Female | Male |
|---|---|---:|---:|
| [1](../SourceArt/Heads/Sheet1.webp) | W, B | 20 | 20 |
| [2](../SourceArt/Heads/Sheet2.webp) | AF, MEF, MXF, AM, MEM, MXM | 30 | 30 |
| [3](../SourceArt/Heads/Sheet3.webp) | ELF, ORC, GOB, TIE, VAM, UND | 30 | 30 |
| [4](../SourceArt/Heads/Sheet4.webp) | DRG, DWR, BST, AQU, ELE, SCI | 30 | 30 |
| [5](../SourceArt/Heads/Sheet5.webp) | CEL, GIA, GNM, SYL, ELD, CLK | 30 | 30 |
| **Total** | **23 groups** | **140** | **140** |

The first sheet repeats the W and B codes. Saved IDs prefix every code with F or M and omit the hyphen. For example, FW01 and MW01 correspond to different references. On sheets 3–5, columns 01–05 use Female and 06–10 use Male. This follows the image arrangement where a printed row caption is ambiguous.

## What drives the result

[Landmarks.json](../SourceArt/Heads/Landmarks.json) records eye centers, face width, scalp, mouth, chin and sample color in original sheet space. For a mask or skull, eye sockets or lenses stand in for eyes. [Tools/heads.py](../Tools/heads.py) turns those measurements and feature-specific adjustments into [Heads.json](../SourceArt/Heads.json). Each record supplies 20 detail values, four feature scales and a skin color. The Face ID is separate from the Head armor slot.

The offline renderer fits portrait coordinates to the original skin vertices. Edits, pose animation and detail levels share the same coordinates. Additional deformation fields shape skulls, jaws, muzzles and ears. The eyeballs use their own procedural irises. Seventy-eight presets also use attached geometry such as horns, teeth, animal ears, fins, plates or optical lenses.

The source sheets show front views at limited resolution. Expect softened details at close range, particularly on small portraits. All selections use the two existing rigs. Profiles, skull depth, unseen surfaces, eye colors and stylized features are approximations. Mouth details can stretch with expressions. Hair, headgear and extra parts can intersect on unusual combinations. The guard checks triangle orientation before skinning. It cannot rule out intersections, including between separate meshes.

In Unreal 5.9, the **Head library** applies 280 presets to the two base rigs. Each selection combines facial morphs, skin tint and a projected portrait when the portrait materials are installed. The projection fades around the eyebrows so the rig supplies a single pair. Both realistic and stylized skin parents need morph target support, including the covered skin under clothing. See [Checking a rebuilt wardrobe](GameReady.md#checking-a-rebuilt-wardrobe) for the editor audit and Play mode tests. The checks cover live material bindings and selected morph weights. Review the finished look in the viewport, especially on fantasy faces and during expressions. Packaged rendering needs separate verification.

## Rebuild and validation

Run commands from the project root. The browser source is under Tools/Preview. The build uses the existing packed profile geometry and matching topology buffers produced by pack.py and lod.py. See [Source art](SourceArt.md) for the authoring route. Keep the five reference sheets and their landmark file together. The generator verifies that all 280 recipes are distinct.

```bash
python Tools/heads.py --check
python Tools/catalog.py --check
node Tools/Preview/export_heads.mjs
node Tests/Catalog.mjs
npm ci --prefix Tools/Preview
python Tools/Preview/make.py path/to/packed CharacterLab.html
node Tests/Heads.mjs path/to/packed
python Tests/HeadsPreview.py CharacterLab.html output path/to/chromium
python Tests/Verify.py
```

Omit the two `--check` flags to regenerate metadata and C++ headers after editing landmarks or recipes. The browser test requires Python Playwright. It selects every tile, reads the actual viewport and checks save, reopen, edits and reset. Run Verify.py on the clean archive before rebuilding, since generating different files changes their recorded hashes.

[Run results](Tests/Heads.txt) include 280 distinct rendered frames, 280 distinct shaped skin meshes and matching C++ and browser saves for every ID. None of the 280 neutral looks required guard intervention. Of 560 deliberately extreme combinations, 252 required reduced deformation to prevent triangle reversal. The checks cover rest-space geometry. They do not establish perfect animation or armor fit.
