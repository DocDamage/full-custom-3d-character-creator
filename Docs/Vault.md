# Character Lab equipment guide

## Dress a character

Open **CharacterLab.html** from disk in a desktop browser. The **Heads** panel opens first. Select **Outfits** to see the full body. Selecting a set replaces the current outfit over a sportswear base. The editor keeps your proportions and face.

1. Choose **Female** or **Male**, then select **Outfits**. Try **ARM-01** for plate armor, **DRES-02** for an evening gown, or **MENS-04** for ceremonial dress.
2. To change one part, switch **Equip entire set** to a numbered layer. The cards now name that part for each design. Click a card to replace only the selected layer. Switch the menu back to **Equip entire set** for a full outfit.
3. Expand **equipped · edit pieces** to remove individual layers with the × button. Click a piece name to open its source sheet. **Sheet** shows the currently selected design. Click the image to enlarge it.
4. Try **Horns**, **Tails** or **Gear**. Search by code or name. Gear has six independent slots. A new card replaces the item in its own slot. **Clear all** removes the active category. The earlier **Armor** and **Wardrobe** panels remain available.
5. Save your look as an HCC preset. **Examples/Vault** contains 39 complete looks, 20 mixed sets, and the Celestial and Artificer examples. **Open preset** also accepts previous saves. Older editors cannot read the new item identifiers.

Selecting a closed helm or a top hat hides the chosen hair. Remove it to restore the cut. Selecting horns clears a closed helm or raised hood. Horns replace the built-in horn geometry on fantasy heads. Open circlets can be worn with hair. Switching profiles clears incompatible formalwear and keeps compatible equipment.

## Inventory

| Collection | Designs | Fitted GLBs | Availability |
|---|---:|---:|---|
| Armor | 15 | 30 | Both profiles |
| Evening gowns | 3 | 3 | Female |
| Formalwear | 6 | 6 | Male |
| Horns | 30 | 30 | Both profiles |
| Tails | 30 | 30 | Both profiles |
| Cosmetic props and travel gear | 162 | 162 | Both profiles |
| Total | 246 | 261 | 48 reference sheets |

The nine interchangeable clothing layers use consistent slot numbers. For dresswear they cover accessories and panels as well as clothing. For example, Layer 8 selects shin armor, a gown lining or a shirt and vest. Some mixed combinations will overlap. Use the per-piece list to remove conflicting layers. The browser cards show the supplied artwork. The viewport shows new procedural geometry. The silhouettes, materials and decoration approximate the reference sheets.

## Blender and GLB

The full project stores the models in **Content/Vault**. **Index.csv** lists each file, source, profile, triangle count and attachment bone. **SourceArt/Vault** contains WebP copies of the supplied JPEG references. The designs and layer names are in **SourceArt/Forge.json**, **Formal.json**, **Beasts.json** and **Props.json**.

Each outfit file contains nine mesh nodes and the neutral 163-bone armature, with up to four weights per vertex. Clothing GLBs omit the body and animations. The separate accessory GLBs use local pivots. They are static meshes. Dimensions in standard glTF are metres, with Y up and +Z toward the character's front. Use material preview with vertex colors enabled. The editor supplies runtime body displacement, bone attachment and accessory motion.

The separate mesh download includes **Celestial.blend** and **Artificer.blend** on the two neutral masters. To assemble other selections from the full project, run the following in the folder containing CharacterLab.uproject. Use a fresh output path.

```sh
blender -b --factory-startup --python-exit-code 1 -P Tools/Art/vault_fitting.py -- Examples/Vault/Mixed-Female-1.hcc MixedFit.blend
```

The script reads the profile, layers and accessories. It leaves the master untouched and creates a neutral sportswear character with the requested Vault pieces on one rig. The optional flag `--outfits-only` omits attachments. Face settings, body edits, legacy items and hairstyle, cape and wing selections remain in the HCC file for the editor.

## Technical notes and limits

The offline renderer fits each new clothing vertex using four nearby body samples, then applies skinning. A damped cape preview and wing motion remain available from the earlier build. Tails use curved joint chains. Auto follows Idle and Walk. Choose Sway, Wag or Swim to play independently. See [Motion](Motion.md). The garments use skeletal weighting. Skirts and ribbons have no cloth collision solver. Inspect the back, underarms, hems and footwear at extreme sizes and in motion. The body guard checks the existing body surfaces. It does not guarantee a valid fit for every layered outfit. Long hair, horns, tails, capes, wings and props can cross other surfaces. Handheld props use a wrist mount without a matching grip pose. This update adds cosmetic equipment only.

The native source includes **Vault suits** and **Vault gear** in Slate. The native runtime reads packed mesh data from the GLBs and uses a sampled deformation field for each body. Preserve the original GLBs and both .fit files for native use. Other importers can ignore the extra data. Re-exporting from a general mesh editor can discard it. The desktop editor and the native path can differ in fitting, lighting and motion. Full Unreal Engine 5.9 compilation, Windows packaging, in-engine clothing motion, Mutable, Chaos and reduced-detail meshes for these new items remain unverified or unfinished.

## Rebuild and test

See **Docs/Armory.md** for the base packed data. Run from the project folder with the packed .gz files in PreviewBuild. The offline HTML already includes all display assets. Node and Blender are for rebuilding.

```sh
npm ci --prefix Tools/Preview
python Tools/vault.py
python Tools/catalog.py --check
node Tools/Preview/export_vault.mjs PreviewBuild
node Tools/Preview/forgefit.mjs PreviewBuild
python Tools/Preview/make.py PreviewBuild CharacterLab.html
node Tests/VaultCases.mjs
blender -b --factory-startup --python-exit-code 1 -P Tests/VaultImport.py
python Tests/VaultStudio.py CharacterLab.html Results
g++ -std=c++20 -O2 -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public Tests/VaultCheck.cpp -o VaultCheck
node Tests/VaultCases.mjs --emit | ./VaultCheck
g++ -std=c++20 -O2 Tests/SuitRead.cpp -o SuitRead
./SuitRead
```

The browser test uses Python Playwright and a Chromium build with WebGL 2. The C++ checks run independently of Unreal. Validation of the delivered files is available in **Docs/Tests/VaultChecks.txt**.
