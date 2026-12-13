# Wardrobe and fit checks

For the armor release, see [Dawnwarden](Armor.md). The original Sculpt measurements below refer to the base models and clothing.

Each adult profile has four mutually exclusive clothing meshes and an optional short hairstyle. The female Daywear shirt has a lower scoop neckline. The base suit and Trail leather use high necklines on both profiles. Each item has its own shape keys, skin weights and fit for its corresponding skeleton.

| Blender object | Appearance | Material slots in source order | Vertices | Triangles |
|---|---|---|---:|---:|
| Base | Ink short-sleeved, mid-thigh preview suit with blue binding | BaseKnit, BaseBinding | 4,835 | 9,504 |
| OutfitSport | Sports bra or fitted A-shirt with biker shorts | SportShorts, SportTank, SportBand, SportPiping | 4,863 female / 5,422 male | 9,010 female / 10,487 male |
| OutfitA | Spruce shirt with cream trim, belted slate trousers and low brown shoes | DayShirt, DayTrousers, DayTrim, DayShoes | 9,154 female / 9,202 male | 18,120 female / 18,264 male |
| OutfitB | Leather tunic with a diagonal strap and brass fastenings, dark sleeves, trousers and high boots | TrailLeather, TrailTwill, TrailBrass, TrailBoots | 11,217 | 22,080 |
| Hair | Short swept crop with a fitted opaque cap and 132 tapered locks | HairRoot, HairTip | 6,433 | 9,616 |

## Preview and interchange

Open the matching master in `SourceArt/Male` or `SourceArt/Female`. In Blender, show the chosen outfit in the Outliner and disable the other clothing objects. Match both viewport and render visibility. Keep one complete layer visible. Adjust the shape keys on Body to drive the corresponding keys on each fitted piece.

The main FBX contains the preview suit as separate material sections. The editable Blender master keeps it as a separate mesh. The three outfits and hair have separate FBX files alongside the main FBX. Keep the matching profile and skeleton together. Resolve section names after import because section indices can change.

| Visible layer | Main FBX sections | Separate mesh |
|---|---|---|
| Base | Keep BaseKnit and BaseBinding visible | None required |
| OutfitSport | Hide BaseKnit and BaseBinding, keep SkinCovered visible | SK_&lt;profile&gt;_OutfitSport |
| OutfitA | Hide BaseKnit and BaseBinding once the outfit is ready | SK_&lt;profile&gt;_OutfitA |
| OutfitB | Hide BaseKnit and BaseBinding once the outfit is ready | SK_&lt;profile&gt;_OutfitB |

SkinCovered duplicates the skin material on interior regions of the torso, pelvis and underarms. Hide it only with Base, OutfitA and OutfitB. The cutouts in the sportswear need this skin visible. Keep Skin visible. Restoring the preview suit and its two sections gives a covered fallback if an outfit fails to load. The crop is optional in all four configurations. Its root rim deliberately enters the scalp. HairTip is a lighter lock color, without a root-to-tip texture mask.

## Geometry and rights

The cut patterns use the helper-tights group and its UVs from the CC0 MakeHuman hm08 base OBJ at revision `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`. The source file includes its CC0 notice. The garment cuts, turned hems, belt clasps, strap, material recipes and swept crop are authored in `Tools/Art/wardrobe.py`. The builder projects points onto the profile's own neutral body triangles, interpolates up to four normalized bone influences, samples the shared sizing fields on the garment vertices and transfers facial detail deltas. The surface solver corrects individual targets near tight folds. The base layer adds 4% front clearance to belly projection. In the female profile the center of the chest remains visible through the Daywear neckline. The garment edge follows a smoothed loop with a turned hem. All four garment layers use the paired shapes defined in chest.py and contours.py. The source uses centimeter coordinates.

## Reproduce the fit check

From the project root, run the following with Blender 4.3.2 and both matching masters present.

```sh
blender -b -t 4 --python-exit-code 1 -P Tools/Art/wardrobe.py
```

The screen opens both masters without saving. It tests all skin, including SkinCovered, against each garment using triangle intersections. Per profile there are 6,277 states. These include one neutral pose, all 112 shape endpoints, four directions for each of 1,540 pairs of distinct controls and four combinations that set all 56 shape sliders to their endpoints. Uniform size changes all layers together and adds no relative displacement.

All 672 isolated size and clothing tests passed in the rest pose. With native weights applied, 404 of 18,480 tests of two simultaneous endpoints and 15 of 24 all-control stress tests had contact. Direct raw keys without the runtime interaction rules had 746 pair contacts and 17 all-control contacts. The full direct check exits with a failure when overlaps are found. The logs preserve those failures. [Summary](Tests/StaticFit.txt) · [Raw key cases](Tests/RawFit.json) · [Native projection cases](Tests/ProjectedFit.json)

To independently test the C++ projection, run these commands from the project root on Linux. Omit the optional final RawFit.json argument if you want to recalculate all intersections, including states where the projection leaves every weight unchanged.

```sh
g++ -std=c++20 -O2 -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public Tests/ProjectedFit.cpp -o /tmp/projected
/tmp/projected > /tmp/weights.txt
blender -b -t 2 --factory-startup --python-exit-code 1 -P Tests/ProjectedFit.py -- /tmp/weights.txt /tmp/projected.json Docs/Tests/RawFit.json
```

Hair is excluded because of its inset root rim. No finite screen can test every value or guarantee freedom from self-intersection. The outfits swap as complete layers, with one UV channel and scalar material properties. Independent equipment parts, dedicated fabric maps, simulation and authored lower LODs remain outstanding.
