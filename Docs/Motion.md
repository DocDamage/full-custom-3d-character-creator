# Animating wings and tails

Open **Wings** and choose a pair. Set **Motion** to **Flap** and leave the body at **Rest** to watch the shoulders lead and the tips follow. Open **Tails**, choose a design and set **Motion** to **Wag**. Both actions keep playing when you change panels. Turn the character to **Back** or **Side** to inspect the silhouette. Scroll to zoom out for a larger stroke.

| Motion | Wings | Tail |
|---|---|---|
| Auto | Gentle glide in Idle, reduced flap in Walk | Gentle sway in Idle, reduced wag in Walk |
| Still | Hold the selected size and fold | Hold the original curve |
| Slow | Glide | Sway |
| Broad | Flap | Wag |
| Traveling wave | Flutter gives the tips a short, rapid stroke | Swim sends a longer wave down the tail |

**Auto** stops when the body returns to **Rest**. A named action plays independently in Rest, Idle and Walk. **Still** stops the accessory action while the mount continues to follow the body.

Expand **Speed** and **Amount** below either motion selector. Speed ranges from 0.25× to 2×. Amount ranges from 0% to 150% and controls bend and stroke size. Zero returns to the fitted shape. The two panels remember their own settings while the editor stays open. The HCC preset stores the selected designs, wing size and fold. Playback settings stay outside presets, undo and redo.

## Phoenix example

Open [Phoenix.hcc](../Examples/Motion/Phoenix.hcc) for a plated character with fire wings and a feathered tail. In Wings choose **Flap** with speed 1.10× and amount 110%. In Tails choose **Wag** with speed 1.10× and amount 140%. Select **Back** and orbit slightly to see the individual feathers.

## Animation and export

All 60 wing pairs use separate seven-joint chains. The central mount stays rigid. Mechanical wings flex less than feathers, and deep folds reduce the stroke. The 30 tail designs follow their original curved paths, including the coils. TL-24 has nine separately phased chains. TL-30 uses 21 shorter chains for its layers of feathers. Each vertex blends between two neighboring joints.

For animated output, use **Export 3D** with a rigged GLB destination and enable **Include Idle and Walk**. The exporter samples the current accessory settings into the two body clips. It rounds the playback frequency to a whole number of cycles per clip for a seamless loop. A moving accessory extends Walk to three gait cycles so slow actions have room to play. Still or a zero amount suppresses the extra tracks. The single accessory GLBs under Content retain their original static meshes. OBJ carries no animation.

The actions are authored motion curves. They do not detect contact with the body, ground, hair, capes, props or other equipment. Inspect the whole stroke, especially with a long tail or a tightly folded pair of wings. Reduce Amount, open the wings or adjust the outfit if parts intersect.

## Native source

The Slate **Wings** panel and **Vault gear** tail filter provide the same modes and sliders. The avatar caches its mesh bindings and updates local positions, normals and tangents during playback. Joint paths come from the browser generator. The supplied controller sends Rest, Idle and Walk to the avatar. A custom controller can use these Blueprint-callable functions on UHccAvatarComponent.

- Call `SetAccessoryBodyMotion` with Rest, Idle or Walk to drive Auto.
- Call `SetAccessoryPlayback` with the wing flag, mode name, speed multiplier and amount multiplier. For a tail, set the flag to false. A multiplier of 1 is 100%. The return value reports whether the settings were accepted.

The portable C++ math and asset reader can be tested without Unreal. The engine integration still needs compilation and in-editor verification in the target Unreal installation.

## Reproducible checks

Run these commands from the project directory. The browser check needs Python Playwright, a WebGL 2 browser and a built HTML file. The final argument can be an explicit Chromium executable path.

```sh
npm ci --prefix Tools/Preview
node Tests/Motion.mjs
node Tools/Preview/export_motion.mjs --check
g++ -std=c++20 -O2 -IPlugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public Tests/Motion.cpp -o Motion
./Motion
python Tests/MotionPreview.py CharacterLab.html Results
```

After changing tail paths or joint counts, run `node Tools/Preview/export_motion.mjs` to regenerate HccMotionPaths.inl before rebuilding native source.
