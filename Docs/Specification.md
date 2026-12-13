# Standalone Unreal Engine 5.9 Character Creator — Master Development Plan

**Status:** Proposed implementation and acceptance specification, not an implemented application or delivered character asset pack.

## 1. Objective and constraints

Build a Windows PC standalone character-creation application and a reusable Unreal Engine plugin with two production-ready adult human master characters, a substantial starter asset library, artist-facing editor tools, and optional in-game customization. Target realistic isometric RPGs with close-up inspection and dialogue. Reference performance scenario: four equipped heroes and six enemies. No RigSmith integration; no paid third-party plugins required. No external DCC or online service required by the finished application. Free Blender/MPFB may be used offline to author the initial assets. Preserve existing project architecture if integrating into a project; do not overwrite unrelated assets. No placeholder meshes, fake sliders, or claimed working features without tests.

### Toolchain
- UE 5.9, C++, Blueprint, UMG/CommonUI (where suitable), Mutable, IK Rig/Retargeter, Control Rig, Chaos Cloth, Rigid Body/AnimDynamics, Unreal Insights, editor scripting and automation tests.
- Use the exact installed 5.9 headers and plugin examples as the API authority; compile small probes before committing to Mutable node/parameter names. Mutable 5.9 has updated graph operations, scripting and mesh generation; do not blindly port 5.8 examples.
- Editor-only modules contain asset import, construction, baking and validation; packaged runtime must never load editor modules. Verify installed plugins, build tools, content and licenses before implementation.

## 2. Source assets and licensing

Preferred starting point: MakeHuman/MPFB CC0 core base mesh, targets, skins and eligible core rig data. Pin source revisions, store hashes and a per-asset provenance manifest. Core graphics are CC0; MPFB program code is GPL and MakeHuman program code AGPL, so write independent Unreal implementation and do not copy program code into a proprietary plugin. Verify every additional community, Fab, or custom asset license separately; do not redistribute restricted assets. Blender can be used offline for mesh cleanup, rebaking, morph transfer, skinning and FBX export. Do not ship Blender/MPFB as a dependency. Optional MetaHuman references are not required, and editor-only MetaHuman Creator is not the in-game creator.

## 3. Two foundational characters — actual production assets

| Deliverable | Male master | Female master |
|---|---|---|
| Neutral body | Adult, average build, A-pose | Adult, average build, A-pose |
| Face and body | Continuous, anatomically coherent skin | Continuous, anatomically coherent skin |
| Geometry | Clean joint loops, mouth cavity, eyelids, hands/feet | Same standards |
| Source files | Editable master, FBX, PBR textures | Editable master, FBX, PBR textures |
| Skeleton | Compatible bone names/hierarchy and validated rest pose | Same conventions; separate skeleton if rest transforms differ |
| Morphs | Body, face, expressions, correctives | Body, face, expressions, correctives |
| UVs | Stable atlas channels, separate detail UV if needed | Same semantic UV conventions |
| LODs | 0–3 | 0–3 |
| Underwear | Separate modest preview garment | Separate modest preview garment |

Prefer a common-topology source family. Do not force two meshes into the same USkeleton if their reference transforms are incompatible; maintain validated IK retargeting profiles. For each master, freeze neutral vertex order, topology and UVs before generating morph targets; transfer source morphs onto a final proxy if topology changes. A simple decimated AI mesh is not an acceptable master. Build robust skin weighting, clean seams, eyes, teeth, tongue, eyelashes and brows. Use geometry/material boundaries that permit clipping beneath clothing without holes. No baked-in clothing on the body. Maintain immutable source masters and derived, versioned assets.

### Budgets (initial targets, not measured results)
| LOD | Fully equipped hero triangles including hair | Enemy triangles | Hero required/active bones (indicative) |
|---|---:|---:|---:|
| 0 | 65–85k | 25–45k | 110–160 |
| 1 | 30–40k | 12–20k | 75–115 |
| 2 | 12–18k | 6–10k | 50–85 |
| 3 | 4–8k | 2–5k | 35–60 |

Base head+body target 20–30k triangles at LOD0; hair cards 8–20k; equipment consumes remaining budget. Allocate per actual visible combination; no guarantee that upper bounds of each category fit simultaneously. Weapons counted separately. A hero with 3 material slots is a goal, not a draw-call guarantee; allow separate eye, skin, hair or translucent sections where needed. Target 4 skin influences where visually safe, 8 when required. Check per-section bone palette and actual animation RequiredBones separately. Never strip gameplay sockets, essential IK, or collision-driving bones. 2K skin/armor textures initially, optional 4K for inspection; eyes/hair 1–2K. Use texture streaming, channel-packed ORM (linear), correct normal compression, mip padding and texture memory measurements.

## 4. Customization library and morph contracts

Proposed first full release targets: 120–180 authored, validated appearance controls across the two master profiles (shared semantic names, separately validated assets). Count actual working controls; do not pad with duplicates. Presets are parameter combinations, not separately duplicated master meshes.

| Group | Controls |
|---|---|
| Body | Height, overall mass, fat, muscle, torso length, shoulder width, neck size, chest, waist, belly, hips, glutes, arm/thigh/calf thickness, hand/foot size, limb proportions within safe ranges |
| Head | Head height/width/depth, forehead, temples, cheekbones, cheeks, jaw width/angle, chin projection/height, asymmetry |
| Eyes | Size, spacing, depth, angle, eyelid shape, iris color/size; adjust eye transforms and lids together |
| Nose | Bridge, width, length, nostrils, tip, projection |
| Mouth | Width, lip fullness, corners, philtrum, mouth depth; protect tooth/jaw fit |
| Ears | Size, angle, lobe, height |
| Skin | Tone/undertone, freckles, age details, pores, blemishes, scars, tattoos, makeup; material masks rather than geometry where appropriate |
| Hair | Style, color/root-tip tint, brow style and color, facial hair, grayness |
| Expressions | Blink, jaw open, smile, frown, brow raise, squint, lip shapes; target ARKit-compatible naming only for implemented validated channels |

Separate permanent appearance morphs, animation expressions and pose correctives. Morphs cannot change vertex order or topology. For length/height changes, derive skeleton scaling/pose, sockets, collision shapes, root motion/IK and capsule dimensions consistently; if the pipeline fails, use approved discrete stature profiles before enabling continuous limb-length sliders. Body extreme combinations use constrained ranges and corrective morphs, not unlimited sliders. Test both slider extremes and combined corners. Facial morphs must preserve eyelid contact, eye globe placement, lip closure and jaw/teeth alignment. Keep expression targets active after appearance generation and at required LODs.

### Starter library (proposed minimum for full release)
- 24 distinct adult appearance presets: 12 per master family, varied age appearance, face structure, build and skin tone. Include six reference body-fit shapes per family (slim, average, athletic, muscular, heavy, tall/short reference as appropriate); use for garment fitting rather than extra standalone base rigs.
- 24 hair styles across library (short, medium, long, tied, braided, shaved), 8 brows, 10 facial hair variants, 12 eye colors, 12 skin tone presets with continuous adjustment, 12 scars, 12 tattoo designs, 8 makeup looks. Each lists supported body/head profiles; do not assume universal fit.
- 3 complete outfit sets per family: everyday, leather adventurer, heavy plate. Shared designs may have two fitted variants. Additional cloth robe, cloak and hood; two cape types; modular head/chest/legs/hands/feet/shoulder slots; 6 accessories; basic sword/shield/scabbard. Scope counts are proposed content targets, subject to asset availability and quality; no fabricated asset availability.
- Each outfit component supports body region coverage, layer rules, fit profile, materials, tint masks, sockets, LODs, physics profile, and licensed source manifest. Include modest underwear as default preview.
- Preview animations: idle, walk, run, sprint, turn, crouch, jump/land, melee swing, block, draw/sheath and facial expression demo. Use licensed assets or authored clips, retarget and validate rather than fake animation states.

## 5. User interface and UX

Full-screen 3D preview, left category navigation, right searchable controls, bottom preset/undo/save bar. Rotate, pan, zoom, front/side/back views, body/head close-up, orthographic/isometric preview, lighting presets, floor/background choices, wireframe and collision debug (editor). Keyboard/mouse and controller focus traversal, accessible labels, reset per control/category/all, compare before/after, lock selected controls during seeded randomization, undo/redo transactions, named preset thumbnails, export/publish action, explicit build progress/error state. Basic and Advanced tabs prevent overload. Show only compatible items with explanation for blocked combinations. Keep preview responsive during slider drags; use live morph/material updates only where supported, coalesce heavier Mutable rebuilds on release or debounce, and keep previous valid preview until the newest build is ready.

Categories: Presets, Body, Head, Eyes, Nose, Mouth, Ears, Skin, Hair, Details, Clothing, Armor, Accessories, Animation, Export. Runtime UI hides technical debugging. Editor UI adds asset import, metadata, fit testing, batch processing and diagnostics.

## 6. Architecture and data ownership

```
Plugins/HumanCharacterCreator/
  Source/
    CharacterCreatorRuntime/       # models, validation, catalog, save format
    CharacterCreatorMutable/       # UE 5.9-specific generation adapter
    CharacterCreatorAnimation/     # anim state, attachments, physics policies
    CharacterCreatorUI/            # view models, UMG/CommonUI
    CharacterCreatorEditor/        # asset tools, import, bake, reports
    CharacterCreatorTests/         # test-only targets as appropriate
  Content/Characters/{Male,Female,Shared}/
  Content/{Morphs,Materials,Equipment,Physics,UI,Presets,Tests}/
  Docs/{Architecture,AssetContract,LicenseManifest,Validation}/
SourceArt/                       # editable source, separate from cooked assets
```

Modules are proposals; consolidate if dependency overhead is unnecessary but keep clear ownership. Core model must not depend on UI, editor or Mutable API details. Prefer small files (~300–500 lines) with single responsibilities, avoid unnecessary polling.

Data assets: UCharacterBodyProfile (master, skeleton/retarget profile, morph mapping, LOD policy), UCharacterMorphDefinition (stable ID, range, default, group, dependencies, targets), UCharacterEquipmentDefinition (ID, supported profiles, coverage masks, fit assets, item offsets, material/physics settings), UCharacterAppearanceCatalog (soft refs, schema version), UCharacterPresetDefinition (appearance plus thumbnail), UCharacterPhysicsProfile, UCharacterValidationPolicy. Names are project-owned proposals, not existing engine classes.

Game-owned FCharacterAppearance: SchemaVersion, CatalogVersion, BodyProfileId, stable character ID, appearance morph values keyed by stable IDs, material/tint values, equipment IDs by slot, optional seed. Weapon stance is separate gameplay state; no rebuild for draw/sheath unless genuinely changes generated geometry. Store only validated values, not generated UObject pointers, in save files. Stable ordered canonical encoding plus asset/schema version for cache key; verify equality on hash hits. Explicit migration tables for removed/renamed controls/items. Bound collection lengths, reject invalid IDs, NaN, infinity and unauthorized combinations; UI limits are not authoritative security rules.

## 7. Mutable implementation

1. Build a one-master proof: one morph, two skin tones, two outfits, one hair and one hidden body region. Compile and run in packaged Development build before widening scope.
2. Add the second master profile using compatible graph branches or separate Customizable Objects behind the same adapter. Prefer simple graphs and shared subgraphs only after proof.
3. Apply body/face shape, material parameters, equipment option selection, hidden-surface clipping, optional texture layout merging, LOD settings and generated asset validation. Verify geometry and morph behavior with actual UE 5.9 operations; do not assume old node names or that all morphs survive merging.
4. For rigid plates, use bone-driven transforms and authored size variants. For flexible garments, transfer shape deltas or use tested Mutable reshape functionality with offline fitting/correctives. Auto-fit is bounded; reject unverified combinations. Preserve cloth simulation data or use separate cloth components if merged cloth behavior is unsupported. Face/eye/hair components may remain separate where fidelity requires it.
5. Implement async request adapter: immutable requested appearance, per-character monotonic token, one in-flight build, newest pending request, discard stale completion, always clear/advance queue on success/failure, keep prior valid appearance, game-thread commit, weak lifetime guards, no direct in-flight instance mutation. Check completion API from installed engine.
6. Cache bounded by memory and entry count; key by appearance + asset version + target quality. Prewarm frequently used presets during load; evict least-used inactive entries, let GC release resources. Avoid hardcoded CVars or assumptions about zero callback cost. Measure cold/warm build time and render-state recreation.

## 8. Rigging, animation and collision

Shared naming contract: root, pelvis, spine, neck, head, clavicles, arm/leg, fingers, optional twists and IK; preserve weapon sockets and necessary helper bones. Canonical skeleton definition with semantic bone mapping to Manny/Quinn; don't claim identical topology. Author and test IK retargeters and control rigs for each master; track contact, reach, root motion and foot placement. Use corrective shapes for shoulder/elbow/hip/knee and large combined morphs.

Rigid armor weighted to a validated structural/armor bone, not distributed across twist joints unless intentionally flexible. Shoulder correction via bone-driven controller or pose-driver poses; item data defines local offsets/clearance. Kinematic body collision proxies, dedicated secondary-motion profiles, collision pair filtering, separate gameplay/ragdoll physics responsibilities where necessary. Chaos Cloth for fabric and suitable RBAN/AnimDynamics for rigid accessories or simple bone chains. Validate capes against body, pauldrons and scabbards; no guarantee of mathematically zero clipping. Do not assume bone scaling changes collision proxy size at runtime. Use supported collision configuration or tested alternative profile/proxy approach. Reset dynamics on spawn/teleport/mesh replacement where supported. Use static/baked rest and motion pose at distant LODs, smooth pre-transition blend and hysteresis. Test before pruning helper bones. Prefer supported animation blending; experimental Dead Blending is optional only after measured proof. Use safe game-thread snapshots/Property Access, and verify parallel behavior using Insights rather than claiming zero cost.

## 9. Materials and texture pipeline

Skin shader: physically based color, normal, roughness, subsurface profile and detail masks; age/scar/tattoo/freckle layers. Eyes: iris/sclera/cornea appropriate shader; hair cards: masked material with consistent coverage and antialiasing, optional dynamic bones; fabrics/leather/metal: shared material families and tint masks. Bake high-poly detail onto low-poly where appropriate. Consistent texel density, padding and correct color spaces. Mutable atlas merging only for compatible sections and parameters. Separate incompatible blend modes. Generate cheaper shader permutations for gameplay LODs where supported; distance fade alone does not eliminate samples. Validate mips, seams, streaming and material section counts at actual camera distances.

## 10. Outputs and integration

- Standalone packaged Windows character creator executable and native project/plugin source.
- Male/female editable source masters, FBX and texture sets; imported Unreal skeletons, morphs, LODs and compatible starter content.
- Character preset file (versioned, portable within compatible catalog builds), thumbnail, optional readable JSON export with validated data.
- Runtime generation interface for host games and NPC factories; ability to apply same appearance without launching creator UI.
- Editor bake/export of generated skeletal mesh/materials/texture assets where 5.9 APIs permit; validate retained morphs, skeleton and cloth. FBX export of supported editor assets optional, with documented limits (Unreal-specific graphs and cloth settings will not round-trip). Packaged runtime does not promise FBX or .uasset authoring.
- Preserve authored source assets and no destructive reimports. Asset transfer uses Unreal migration or documented plugin content migration, with license checks.

## 11. Development milestones and gates

| Stage | Actual deliverable | Exit gate |
|---|---|---|
| 0 | Engine/API audit, dependency/license report, repository structure, test map | Compile plugin and package empty shell without editor dependencies |
| 1 | Male + female neutral meshes, source, textures, skeletons | Import both, inspect anatomy, idle/walk and joint stress poses |
| 2 | Starter body/face morphs and expressions | 20+ working controls per master, tested extremes, no broken eyes/mouth |
| 3 | Mutable vertical slice + basic creator UI | Both masters select presets, sliders, hair and two fitted outfits; packaged runtime works |
| 4 | Full morph and skin/hair content | Planned controls and appearance presets audited; undo/reset/randomization work |
| 5 | Full modular outfit library and fitting | Verified body/gear combinations, clipping checks and coverage masks |
| 6 | Rig correctives, animation, cloth, weapons | Stress poses, sprint, draw/sheath, teleport, transitions validated |
| 7 | LODs, optimized materials, async cache | Actual per-LOD metrics, stable generation and responsive UI |
| 8 | Preset persistence, export and editor tools | Round-trip, migration, import/bake pipeline and second-project integration |
| 9 | QA and packaging | Windows build, report, actual asset manifest, repeatable tests |
| 10 (optional) | Multiplayer adapter | Server-authoritative loadouts, late join, travel, disconnect, stale request tests |

Build and test one meaningful vertical slice before expanding content. No phase marked complete merely because code files or UI controls exist. Complete release requires actual content, not just scripts that would make content. If a dependency or asset is missing, record blocker and continue independent tasks without silent placeholders.

## 12. QA and performance acceptance

Use a dedicated CharacterLab map and automated harness with both body profiles, six fit-reference shapes each, all equipment variants, extreme individual sliders and representative pairwise combination tests. Sample animations at regular intervals and inspect body/armor intersection with debug views; automated geometry tests are screening, not a substitute for visual QA. Check skin seams, facial expression ranges, normal maps, UV mips, pose deformation, cloth stability, socket validity, LOD switches and gameplay collisions. Test missing/invalid catalog entries, corrupted saves, schema upgrades, rapid slider changes, rapid swaps, closing UI mid-build, map unload, cache eviction and repeated character generation. Include packaged Development/Test as supported, then Shipping smoke test.

Performance target proposal: 1080p/60 fps at an agreed PC quality preset, total frame ~16.67 ms; profile normal gameplay with 4 heroes and 6 enemies on actual target hardware. Do not infer frame time from triangle counts. Max theoretical fully equipped characters alone: LOD0 610k, LOD1 280k, LOD2 132k, LOD3 62k triangles before separate weapons/rendering passes. Track median/p95/p99 frame times, game/render/GPU, animation/RBAN, texture and mesh memory, build latency, swap hitches and UI responsiveness. Measure baseline versus configured scene. Inspect actual generated mesh triangles, sections, skin palettes and required bones per LOD. Stress 50 sequential swaps and 10 level transitions; verify bounded cache memory after warm-up and GC, not exact flat memory or guaranteed 0 ms. Record hardware, engine version, scene, settings and traces. Set final subsystem time/memory thresholds after baseline.

## 13. Inputs and deliverables checklist

Required from project environment: installed UE 5.9, C++ toolchain, storage, permission to acquire free CC0 core assets, a repository/project destination (new standalone if no existing project), and target hardware for verification. Optional user-provided Fab assets, hairstyles, clothing, animation clips and preferred visual references can improve quality but are not necessary to begin with the licensed foundation. No paid purchases assumed. If a starter asset cannot be sourced with suitable rights, create it or mark the missing deliverable explicitly. Do not claim studio-quality anatomy or final performance without reviewing actual meshes and running Unreal.

Deliver source project, plugin, packaged executable, source-art package, catalog/asset manifest, starter preset and equipment library, user guide, developer integration guide, build instructions, known limitations and reproducible test report.

## 14. IDE implementation directive

Implement this as a standalone UE 5.9 character creator with a reusable runtime plugin and separate editor module. First audit the actual engine and source-asset licenses, then create two real neutral adult master characters from the CC0 foundation and validate their import, compatible rigs, face/body morphs and animation. Build a complete packaged Mutable vertical slice before extending the asset catalog. Implement real data-backed controls, modular fitting and hidden body clipping, supported cloth/secondary motion, LODs, asynchronous latest-wins generation, versioned appearance presets, and editor asset baking. Preserve source masters; use native features before writing replacements; keep external authoring tools out of runtime; no RigSmith, paid dependencies, placeholders, fake UI or undocumented engine calls. Test each milestone, report actual results, and identify blockers explicitly. Multiplayer is optional and not on the critical path. Do not restart an existing project or replace its architecture without approval.

## 15. Primary references
- Epic UE 5.9 release notes: https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-9-release-notes
- Epic Mutable overview: https://dev.epicgames.com/documentation/en-us/unreal-engine/mutable-skeletal-mesh-generation-in-unreal-engine
- Epic FBX morph targets: https://dev.epicgames.com/documentation/en-us/unreal-engine/fbx-morph-target-pipeline-in-unreal-engine
- MakeHuman/MPFB licensing: https://www.makehumancommunity.org/about/license.html
- Permission to build independent generators: https://www.makehumancommunity.org/mpfb/faq/build_other_chargen.html
- MPFB source and bundled asset license: https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md
- MPFB export preparation (adapt to preserve morphs): https://www.makehumancommunity.org/mpfb/docs/exporting/index.html

The plan is a design proposal. Asset quality, exact engine API signatures, automatic garment fit, morph/cloth coexistence, LOD budgets and build performance remain to be validated against actual assets and the installed engine.
