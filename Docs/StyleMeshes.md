# Character Lab  /  Wearable meshes

The collection contains 60 hairstyles, 60 capes and 60 pairs of wings modeled from 18 supplied turnaround sheets. The filenames use the printed codes. The models are stylized interpretations, with details built into the geometry. Refer to Styles.json for names and groups. The contact sheets show actual renders on the Character Lab bodies.

## Open a complete example in Blender

**Regalia.blend** uses the female rig, FHB-03 high topknot, CP-03 royal cape and FTH-08 tiered wings. **Drake.blend** uses the male rig, MHS-04 quiff, CP-60 dragon-scale cape and DRC-03 black dragon wings folded 15 degrees. Open either file in Blender. Textures are packed. Use Material Preview to see the colors. The attachment parents are named by code in the Outliner. Use the eye icon beside the armature to reveal the bones. Click an attachment parent and use the Item panel to adjust its transform. The body and sportswear have shape keys, while the accessory objects follow bones rigidly. If you edit the head or body proportions, adjust the mounts to match.

## Work with a single mesh

Use **File → Import → glTF 2.0** to bring in one GLB. Each file contains a local attachment, with glTF units in metres, Y up and +Z toward the face. A wing set has Mount, Left and Right children. The names describe the side of the mesh along the horizontal axis. Rotate the children around local Y by equal and opposite angles for a fold. Keep Mount fixed. Each hair mesh uses Chestnut as its base material. Color attributes carry the shading variation. Preserve COLOR_0 and double-sided materials when transferring assets.

Suggested neutral mounting coordinates are in the source Blender rigs’ centimetre space, X across, Y toward the back and Z up. These coordinates are in armature space before bone parenting. In a default metre-scale scene multiply locations by 0.01. The Blender glTF importer handles mesh unit conversion. Parent with transforms preserved in the rest pose.

| Slot | Bone | Female XYZ | Male XYZ | Male scale XYZ |
|---|---|---|---|---|
| Hair | head | 0, −4.10, 148.56 | 0, −4.75, 162.12 | 1.068, 1.059, 1.055 |
| Cape | spine01 | 0, −4, 132 | 0, −3.65, 143.70 | 1.15, 1.17, 1.086 |
| Wings | spine01 | 0, 7, 125 | 0, 9, 136 | 1.09, 1.09, 1.09 |

Increase the wing mount's Y coordinate by about 8 cm for cape clearance. Individual GLBs contain geometry and materials. They have no character skeleton, groom, cloth setup, effects simulation, baked animation or lower mesh detail levels. Coats use front panels and collars with free arms. Long hair, hoods, horns, layered armor and unusually large proportions may intersect. The two Blender examples use the neutral master faces. The browser's portrait projection and fitted fantasy attachments are separate.

The example bodies derive from the MakeHuman CC0 graphical data identified in Provenance.md. The 180 wearable models were constructed for this project using the user's reference designs.
