# Portable appearance core

Include `Hcc/Core.h` from the runtime module's `Public` directory. This header-only C++20 code has no Unreal, editor, graphics or Mutable dependency. The host supplies definitions and connects validated fields to real assets.

## Build and test

From the CharacterLab directory on Linux, compile and run the synthetic fixture suite.

```sh
g++ -std=c++20 -O2 -Wall -Wextra -Werror -pedantic -fno-exceptions -fno-rtti \
  -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public \
  Tests/CoreTests.cpp -o /tmp/CoreTests
/tmp/CoreTests
```

In an x64 Native Tools Command Prompt on Windows, use the corresponding MSVC invocation.

```bat
cl /nologo /std:c++20 /permissive- /W4 /O2 /GR- /EHsc ^
  /IPlugins\HumanCharacterCreator\Source\CharacterCreatorRuntime\Public ^
  Tests\CoreTests.cpp /Fo"%TEMP%\CoreTests.obj" /Fe"%TEMP%\CoreTests.exe"
"%TEMP%\CoreTests.exe"
```

The suite exercises preset truncation and mutation, applicable-control completeness, migration conflicts, all collection limits for a single profile, editing history, deterministic randomization, coalescing and cache pressure. The queue tests simulate callbacks. They provide no evidence of garment fit, render behavior, frame rate, game-thread safety in a particular adapter or engine memory use.

## State contract

- `validateCatalog`, `validate`, `defaults`, `encode`, `decode`, `key` and fallible edit operations return an empty string on success. Check this before consuming the result. Failed validation and decoding preserve the destination.
- Supply stable, case-sensitive ASCII identifiers matching `[A-Za-z0-9_.-]{1,64}`. They are keys. Never interpolate a preset ID directly into an unchecked file or object path. Resolve it through trusted catalog mappings.
- The catalog requires a nonzero revision and 1–64 profiles. It allows 512 control definitions and 2,048 item definitions. Every control or item declares at least one supported profile. Bump the catalog revision whenever a mapped asset or definition changes.
- A valid appearance contains exactly one value for every applicable control in its declared channel. Values use finite normal IEEE binary32 or zero, with an inclusive authored range and an in-range default. Material controls represent individual scalar parameters or named channels. Animation expression weights and pose correctives stay outside this state.
- Up to 64 equipment slots may be occupied once each. For every pair, one item's `excludes` mask must have zero intersection with the other's `covers` mask, in both directions. Overlapping coverage alone permits layering. `coverage` ORs the accepted masks, returning zero for invalid input. Validate separately to distinguish failure from an uncovered state. Masks describe authored regions and never perform mesh clipping by themselves.
- `defaults(catalog, profile, character, out)` fills control defaults and clears seed and equipment. Application presets can add mandatory preview clothing or other defaults. The host remains responsible for approved combinations, authoring constraints beyond these ranges and masks, and any account permissions.

## Preset protocol

Use binary file I/O. The canonical `.hcc` representation is ASCII with a single LF after each line, including the terminator. No BOM, carriage returns, NUL, blank lines or trailing bytes are accepted. Bound file reads to 65,536 bytes before allocating or decoding. The decoder also checks that limit internally.

| Line or block | Contents |
| --- | --- |
| Header | `HCC 1` |
| Revision | `catalog <uint32>` |
| Profile | `profile <id>` |
| Identity | `character <id>` |
| Optional seed | `seed <uint32>` or `seed -` |
| Morph values | `morphs <count>` then that many lines of `<id> <floatBits>` |
| Material values | `materials <count>` then that many lines of `<id> <floatBits>` |
| Slot choices | `equipment <count>` then that many lines of `<slot> <item>` |
| Terminator | `end` |

Fields use one ASCII space. Decimal integers have no sign or leading zeroes. Each value uses eight lowercase hexadecimal digits for the IEEE bit pattern, most significant digit first. For example, 0.5 is `3f000000`. Both signs of zero encode as `00000000`. Records within each block sort strictly by ASCII ID or slot. This eliminates ambiguous duplicate entries and preserves exact supported float values across locales.

Use `decode(current, bytes, out)` for current presets. For older presets, select an explicit, trusted prior catalog and pass `decode(current, bytes, out, previous, migration)`. The `Migration` structure maps old profile, control and item IDs to new IDs. An empty destination explicitly retires a control or item. Omitted IDs keep their names. Added controls take new defaults and retained items acquire their new slots. Conflicts, implicit removals, invalid source values and incompatible destination ranges reject the entire transaction. Schema 0 is the seedless variant of the format and requires `fromSchema = 0`. Only registered application migrations should be offered to users.

The [armory additions](Armory.md) use existing slot names in catalogs 3 and 4. Each profile has an allowlist in SourceArt/Catalog.json. Dawnwarden finish records affect only pieces from that set.

Catalogs 3 and 4 accept OutfitSport for the training set. Catalogs 1 and 2 reject this ID. The [size charts](SizeCharts.md) write signed control values into the existing fields. Catalog 3 also accepts the optional [Dawnwarden equipment IDs](Armor.md). Omit Finish for Dawn. The other two values are Frost and Ember. Hair stays selected under a helm. The visible mesh list excludes the finish record and any hidden hair. Catalog 3 accepts up to twelve entries. Catalog 4 also accepts Face and the [style slots and settings](Styles.md) defined in SourceArt/Styles.json. Catalogs 1 and 2 accept only the original Hair and Outfit slots.

## Editor and generator integration

1. Call `Session::begin` with a validated initial appearance. The session copies its catalog. For continuous drags, edit a temporary copy of `current()` and call `apply` once on release. An accepted change records one transaction. History is capped at 64 undo steps. A new edit clears redo.
2. Use `setValue`, `equip`, `resetValue`, `resetGroup` and `resetAll` for discrete edits. An empty item removes a slot. Full reset uses bare catalog defaults. Applications with a required preview outfit should apply their own starter look instead.
3. `setLocked` affects seeded randomization only. Locks are session preferences outside history and saved appearances. `randomize` consumes one SplitMix64 draw for every applicable control in ID order including locked ones. Equipment is preserved.
4. Confine one `BuildQueue` to each character owner on the game thread. Submit snapshots and call `start()`. Only one active token and the latest pending snapshot survive. Keep a strong reference to every needed resource until work completes, and weakly reference the owner in callbacks.
5. Call `finish(token, success)` on the game thread for every result, including synchronous failures. Replace the preview only for `Completion::Commit`. Keep the prior valid preview for failed or stale builds. Always try `start()` again. On teardown, invalidate callbacks with `cancel()` and handle any engine cancellation or outstanding resource lifetime separately.
6. `key` appends the target quality to canonical appearance bytes. The optional `Cache<T>` uses exact string comparison. Configure entry and byte limits, account for the payload's memory explicitly, and pin active entries. Each insertion charges payload bytes plus key length. Allocator overhead, driver allocations and references held by the host need separate measurement. Duplicate keys and inserts that would evict a pinned item fail without mutation. Inactive entries are evicted by lowest access count, then oldest access. Reacquire or pin objects before relying on a pointer across a cache mutation.

## Signed sizing and existing saves

Include `HccStarter.h` for the starter catalog, projection and migration functions. Run `python Tools/catalog.py` with NumPy installed to check the physical shape names and regenerate `HccStarterCatalog.h` and `SourceArt/Catalog.json`. The JSON lists logical controls in display order. Preset records and random draws still use ASCII order.

The current file header is `HCC 1` followed by `catalog 4`. Each profile has 76 saved morph values and one material value. The 56 signed sizing controls go from −1 to +1 with zero at the center. The 20 facial detail controls and Skin Tone remain in [0, 1]. Five live expression channels are independent of saved appearance.

### Native controls

Open **Breasts** on the female profile or **Pectorals** on the male profile to edit the chest. **Rear** opens the matching rear controls. Each panel has 13 signed sliders. The main size sliders use the existing `BreastSize` and `Glutes` values. The torso's **Chest width** slider (`ChestSize`) is independent of these regional controls. Switching profiles preserves the values and updates the labels.

| Panel group | Controls | Direction of positive adjustment |
| --- | --- | --- |
| Shape | Size, Cleavage or Center definition or Crease, Spacing, Width, Height | Larger, deeper, farther apart, wider, taller |
| Profile | Projection, Lift, Upper fullness, Lower fullness, Roundness, Angle | Farther forward for the chest or back for the rear, higher, fuller at the top, fuller at the bottom, rounder, turned outward |
| Balance | Size balance, Height balance | The character’s left side becomes fuller or higher. Negative values favor the character’s right side. |

Use the reset button in either panel to return that region to neutral in one undo step. The browser shares the regional size sliders with **Body → Torso**. The native panel also lists the regional details under Torso. Editing a shared slider updates the same saved value in both places. Region names refer to the character’s anatomy, so the left side appears on the viewer’s right in a front view.

**Head library** selects a profile-compatible head preset. Use `hcc::applyHead(session, id)` to set a head with undo support. The Face slot records the stable ID separately from the armor Head slot. Applying an empty ID restores the base face. Reopening a save retains local edits.

### Mapping sliders to the mesh

After validating a look, call `hcc::starterPose(look)` to obtain 130 appearance weights, the uniform scale, the expression multiplier and estimated camera landmarks. The 55 signed shape controls use 110 nonnegative keys. Both halves of each pair are updated on every edit, including zeroes when returning to neutral. The 20 facial detail weights and five independent expressions bring the active count to 135 keys. Two retired keys remain in the original authoring assets.

For signed value `v`, the strength is `t = (abs(v) + 3 × abs(v)³) / 4`. For example, halfway along either side produces 21.875% of the physical displacement. Moving to the end applies 100%. This leaves room near the center for fine adjustments.

| Logical control | Negative input | Positive input |
| --- | --- | --- |
| Body mass | `BuildLean` | `BuildHeavy` |
| 54 regional and facial size controls | ID plus `Small`, such as `BellySizeSmall` | ID, such as `BellySize` |
| Overall size, saved as `Stature` | `1 − 0.65 × t` down to 35% | `1 + t` up to 200% |

Shrinking the head multiplies the four feature sizes, all 20 facial detail weights and live expressions by `1 − 0.70 × t` for the head slider. Shrinking a hand or foot multiplies the matching finger or toe length weight by `1 − 0.72 × t` for that hand or foot slider. These multipliers only affect rendering. Returning the parent size to neutral restores the full original adjustment.

The catalog also records contact between neighboring controls. For each entry, multiply its target weight by `1 − strength × sourceWeight`, always reading the original projected weights after parent adjustment. These rules soften overlapping changes such as shrinking both the entire body and the waist. A single size control retains its full range. This does not guarantee a clean mesh for arbitrary combinations.

Use `hcc::randomizeStarter(session, seed)` to match the editor. It samples unlocked signed body inputs within [−0.5, 0.5] while retaining the full ranges of facial detail and material controls. Locks still consume a draw and preserve the current value, including manually selected extremes. Plain `Session::randomize(seed)` samples the full catalog range.

The preview sets the same absolute scale on the body and all sibling meshes. The native full-body camera keeps a fixed distance up to an estimated height of 190 cm, then gradually pulls back to leave room for larger characters. The camera uses estimated rest-pose landmarks for face, chest and rear views. The chest and rear centers track changes to torso and leg length. The native validator requires the mass pair, all 26 chest keys and all 26 rear keys on all three starter outfits. Other regions use the available garment keys. Extreme shape combinations can overlap or distort skin and clothing. Length edits move mesh vertices while the source skeleton and its joint pivots stay fixed. Inspect extreme shapes at rest and in motion before game use. The host game must handle gameplay collision, root motion and any skeletal adjustments.

### Loading earlier looks

Use `hcc::decodeStarter(bytes, out)` to accept catalog 1, 2, 3 or 4 files. The reader validates the full source against its original catalog before applying any migration. Failed loads leave the destination unchanged.

| Input | Conversion to catalog 4 |
| --- | --- |
| Catalog 1, 30 morph values | Compute `BodyMass = BuildHeavy − BuildLean`. Retain all other source values. The 47 added controls start at zero. |
| Catalog 2, 52 morph values | Preserve every existing input, including signed chest width, chest fullness and rear size. The twelve new chest details and twelve new rear details start at zero. |
| Catalog 3, 77 morph values | Validate the old signed field, discard it and retain every other field. |
| Catalog 4, 76 morph values | Validate all fields and the optional, profile-specific Face ID. |

The profile, character ID, equipment, skin tone and optional seed carry over. Updated shapes and the signed strength curve can change how an earlier save looks. Randomizing again with the same seed uses the current control list. Save with `hcc::encode(hcc::starter(), look, bytes)` to write catalog 4. The generic three-argument `decode` stays strict about the supplied catalog revision.

## Starter catalog and 12 reference shapes

Run the following from the project directory.

```sh
g++ -std=c++20 -O2 -Wall -Wextra -Werror -pedantic -fno-exceptions -fno-rtti \
  -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public \
  Tests/CoreStarter.cpp -o /tmp/CoreStarter
/tmp/CoreStarter
/tmp/CoreStarter --check Presets/*.hcc Tests/Legacy_Travel.hcc Tests/Sizing_Travel.hcc
/tmp/CoreStarter --write "$(mktemp -d)"
g++ -std=c++20 -O2 -Wall -Wextra -Werror -pedantic -fno-exceptions -fno-rtti \
  -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public \
  Tests/CrossCheck.cpp -o /tmp/CrossCheck
/tmp/CrossCheck Tests/Look_Travel.hcc
```

On Windows, substitute `CoreStarter` for `CoreTests` in the MSVC command above. In PowerShell, use `Get-ChildItem .\Presets\*.hcc | ForEach-Object { & "$env:TEMP\CoreStarter.exe" --check $_.FullName }` to expand the filenames.

The smoke test checks signed endpoints, intermediate weights, all 280 head presets, camera landmarks, stature, locks, history, migration, malformed input and equipment on both profiles. The file checker accepts one or more explicit paths, migrates catalogs 1 through 3 in memory and returns a nonzero status for any invalid preset. The writer expects an existing empty directory and refuses to overwrite existing names. Preserve LF line endings if moving the files through a source-control system. CrossCheck compares every byte of the Travel save against the native randomized look with Skin Tone locked at 0.72 and seed 42.

The six fit inputs per profile are Average, Slim, Athletic, Muscular, Heavy and Broad. The revised recipes use moderate portions of the larger ranges. They keep the starter equipment, skin material and stature constant. Broad exercises shoulder, torso, hip and thigh coverage. These are initial test combinations for mesh fitting. The portable tests cannot certify intersections or rig deformation.

## Previous validation record

The results below describe the archived assembly. See [Heads](Heads.md) for catalog 4 checks.

On Linux with GCC 14.2.0 the suite passed 36,757 checks in each of three builds. The first used the command above. The second used `-O3 -ffast-math -DNDEBUG -Wshadow -Wconversion` in place of `-O2`. The third used `-O1 -g -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie` and ran with `ASAN_OPTIONS=detect_leaks=0 UBSAN_OPTIONS=halt_on_error=1`. LeakSanitizer could not inspect threads under the host tracer, so this run provides no leak result.

The signed sizing and migration suite passed under all three configurations. The file checker successfully migrated all 12 reference presets from each previous catalog and both earlier Travel saves. The 12 catalog 3 presets passed separate round trips. The file checker rejected an unrelated project file. The JavaScript and C++ encoders produced identical bytes for the Travel scenario. MSVC and Unreal execution remain pending.
