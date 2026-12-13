# Studio fitting and native import checks

December 13, 2026

## Clothing clearance

The stress test combines nine alternating ARM-01 and ARM-02 pieces over sportswear. It sets body mass, hand size, hip size, thigh size, upper arm size and waist size to their low or high extremes together with the shape guard active. The audit compares garment vertices to the nearest shaped skin point within 1.5 cm. It flags a vertex if it is more than 0.05 cm inside that point's tangent plane.

| Profile | Without fitting | Previous fitting | Current fitting |
| --- | ---: | ---: | ---: |
| Female, low | 382 | 80 | 0 |
| Female, high | 64 | 32 | 0 |
| Male, low | 478 | 76 | 0 |
| Male, high | 122 | 32 | 0 |
| Total | 1,046 | 220 | 0 |

The previous 1.25 cm displacement limit left parts of the armor embedded. The revised fit iterates against the shaped skin, allows up to 3.8 cm of travel, then limits any triangle correction that would move a vertex back inside. The test asserts zero flagged vertices, bounded displacement during Walk, repeatable fits and exact restoration on removal.

The independent triangle tests cover edge crossings without an enclosed vertex, shared seams, coincident sheets, a moving sheet crossing an obstacle, timeline reset and degenerate triangles. The full-detail contact pass uses a refitted bounding volume hierarchy and checks non-adjacent faces. Simulated capes join the active garments during motion. The body acts as a fixed obstacle. The live browser check covered ARM-01 with the Knightly cape while walking and paused.

These measurements count near-surface vertices in four rest poses. They do not measure every possible intersection. The solver uses bounded corrections, and a background result may arrive after the frame that generated it. Accessories outside the fitted clothing and cape system are not simulated. Temporary cloth motion stays in Studio.

## Textured export

The same two test GLBs were converted in Blender 5.3.1, reimported in Blender and loaded into new projects in Unity 6000.7.0f1 and Unreal Engine 5.9. The tests exercised one merged skeletal mesh per character, 187 bones, 22 material slots and the Idle and Walk clips. The GLB tests compare the original PNG payloads against the exported images.

| Material slot | Resolution | Unity | Unreal |
| --- | ---: | --- | --- |
| Skin | 2048 × 2048 | Both profiles passed | Both profiles passed |
| SkinCovered | 2048 × 2048 | Both profiles passed | Both profiles passed |
| Eyes | 1024 × 1024 | Both profiles passed | Both profiles passed |
| Teeth | 2048 × 2048 | Both profiles passed | Both profiles passed |
| Tongue | 1024 × 1024 | Both profiles passed | Both profiles passed |

The engine tests inspect textures bound to the imported materials. They also sample each animation at 16 times. Relative wrist rotation in Unity and wrist separation in Unreal stayed constant to the measured precision.

Unreal reported no bind-matrix conflict and no fallback to the time-zero pose. The largest differences in distances between joints and five reference landmarks were 0.000111 cm on the female rig and 0.000062 cm on the male rig. These are headless import checks. They do not establish visual parity between engine shaders or test portrait baking and custom lighting.

See [Studio checks](Studio.md#rebuild-and-check) and [Native editor checks](Exports.md#native-editor-checks) to reproduce the tests.
