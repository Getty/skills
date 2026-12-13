---
name: spine-engineering
description: "Author, integrate, debug, and optimize Esoteric Software Spine 2D skeletal animation. Use for .spine projects, rigging, PSD/art imports, character part lists, multi-pose turnarounds, frame-by-frame inserts, attachment swaps, layered gestures and prop handoffs, meshes and weights, IK/transform/path/physics constraints, 4.3 sliders, animation tracks and events, skins and equipment, JSON/binary/atlas exports, CLI pipelines, licensing/evaluation, and Spine runtimes in JavaScript/TypeScript, PixiJS, Phaser, React, Three.js, Canvas/WebGL, Player/Web Components, Unity, Unreal, Godot, native and mobile applications. Includes version-specific examples and asset preflight tooling."
---

# Spine Engineering

Build an explicit contract between artwork, exported data, runtime, renderer, and application behavior. Keep the editor workflow and runtime integration coherent without loading the entire reference collection.

## Start with the actual project

1. Identify the exporting editor version, installed runtime package/commit, engine version, target renderer/platform, and available asset files. Inspect existing files before asking questions. Ask only for a blocking missing constraint.
2. Preserve an existing compatible setup. For new work, choose the runtime/integration first, then its supported editor family. **4.3 was verified stable on 2026-12-11; some downstream integrations still require 4.2.** Recheck current support when selecting/upgrading. See [versions](references/versions.md).
3. Select **one primary reference and at most two supporting references initially** from the router below. Read another only when the task crosses that boundary. Each reference has contents navigation; use targeted headings/search for a narrow question.
4. Build the smallest useful result: one representative rig or export, one instance, one behavior, and the actual target renderer. Then add the requested features.

## Load by task

| Task | Reference |
|---|---|
| Versions, pins, 4.2→4.3 migration, stale docs | [Version contracts](references/versions.md) |
| Trial, local evaluation, authoring editions, distribution | [Licensing and evaluation](references/licensing-evaluation.md) |
| Cutout art, PSD tags/origin, imports/reimports | [Art preparation](references/editor-art-import.md) |
| Bones, slots, control architecture, props, 2.5D | [Rigging](references/editor-rigging.md) |
| What to draw, multi-view characters, hybrid animation, sharing a rig | [Character parts and turnarounds](references/character-turnarounds.md) |
| Grip, sip, handoff, emotional variants, conflicting tracks | [Character interactions](references/character-interactions.md) |
| Mesh topology, binding, weights, deform, linked meshes | [Meshes and weights](references/editor-meshes-weights.md) |
| IK, transform, path, physics, sliders, constraint order | [Constraints](references/editor-constraints.md) |
| Clip design, curves, timing, loops, authoring events | [Animation authoring](references/editor-animation.md) |
| Modular skins, attachment types, sequences, clipping | [Skins and attachments in the editor](references/editor-skins-attachments.md) |
| Load data, share resources, poses, update ownership | [Runtime model](references/runtime-model.md) |
| Playback, queues, layers, mixing, callbacks, reverse | [Runtime animation](references/runtime-animation.md) |
| Equipment composition, attachment replacement | [Runtime skins](references/runtime-skins.md) |
| Look/IK targets, coordinates, physics, sockets, hit shapes | [Procedural interaction](references/runtime-procedural.md) |
| Export presets, filenames, CLI, build handoff | [Export and builds](references/export-build.md) |
| Atlas packing, PMA, edges, materials, texture memory | [Textures and rendering](references/textures-rendering.md) |
| Choose a web runtime, load/bundle/cache assets | [Web selection and loading](references/web-selection-loading.md) |
| Embedded animation, Player, Web Components | [Player and components](references/web-player-components.md) |
| PixiJS, React/Next lifecycle, input and slots | [PixiJS and React](references/web-pixi-react.md) |
| Phaser 3/4, plugin registration, host update units | [Phaser](references/web-phaser.md) |
| Low-level WebGL/Canvas, CanvasKit, Three.js/R3F | [Web renderers and Three.js](references/web-webgl-three-canvas.md) |
| Unity world/UI animation and 4.3 component changes | [Unity](references/integration-unity.md) |
| Unreal C++/Blueprint/UMG, plugin builds/materials | [Unreal](references/integration-unreal.md) |
| Godot GDExtension/module, GDScript, 2D/3D | [Godot](references/integration-godot.md) |
| C/C++, SDL/SFML/GLFW, libGDX, Haxe, MonoGame, mobile, third parties | [Native and other integrations](references/integration-native-and-other.md) |
| Profiling, crowds, LOD, regression/acceptance checks | [Performance and validation](references/performance-testing.md) |
| Loading, pose, animation, texture, lifecycle failures | [Troubleshooting](references/troubleshooting.md) |
| NPCs, dialogue, visemes, equipment, animated UI | [Application recipes](references/recipes-npc-ui.md) |
| Official example selection, source files, deeper research | [Examples and sources](references/examples-and-sources.md) |

## Apply these invariants

- Match editor export **major.minor** to runtime; pin exact builds/packages for reproducibility. Keep `.spine` projects and source art. Never repair a format mismatch by editing its version string. [Version rules](references/versions.md)
- Verify executable API names against the installed version. Several official guides retain older examples. 4.3 uses explicit poses and changed runtime/engine interfaces; do not combine signatures across generations. Treat language-agnostic guide code as pseudocode.
- Share setup data/textures intentionally; keep each actor's state independent. Do not mutate shared attachments to customize one character. [Ownership](references/runtime-model.md)
- Give time/update ownership to one system. Apply animations, then procedural inputs, then constraints/world transforms, then render. Use wrapper hooks when the wrapper owns this sequence. Check milliseconds versus seconds. [Update pipeline](references/runtime-model.md)
- Write 4.3 unconstrained inputs through `pose`; read final results through `appliedPose`. Preserve the exact binding's naming conventions. [Procedural behavior](references/runtime-procedural.md)
- Request animations on state changes. Define which properties each track owns; a higher track is not an automatic body mask. Respect pooled track-entry lifetimes. [Playback](references/runtime-animation.md)
- Treat data, atlas, page images, alpha metadata, texture upload, and material as one versioned rendering contract. Do not prescribe one PMA setting for every engine. [Rendering](references/textures-rendering.md)
- Keep gameplay, dialogue, relationships, collision, and authoritative events in application state. Spine expresses their visual result. [Recipes](references/recipes-npc-ui.md)
- Answer evaluation/licensing questions from the dated official terms; distinguish testing from distribution. Do not impose a purchase prerequisite on every local runtime experiment. [Licensing](references/licensing-evaluation.md)

## Inspect an export without loading a renderer

Run the bundled read-only standard-library helper from this skill directory; replace example names:

```bash
python3 scripts/inspect_assets.py /path/hero.json \
  --atlas /path/hero.atlas --expect-version 4.3 \
  --require-animation idle --require-skin default
```

Use repeated `--atlas` for multi-atlas bundles and `--json` for machine-readable output. Run `--help` for the precise contract. This is a strict-JSON dependency/name preflight, **not** a binary parser, complete schema validator, image decoder, renderer, or performance benchmark. Use the actual runtime for the remaining checks.

## Finish with evidence

Deliver the requested rig plan, code, preset, fix, or integration. State the version assumptions, what was exercised, and the remaining concrete boundary. Separate source-checked, typechecked, core-executed, editor-exported, and visually tested results. Do not claim engine support or crowd capacity from an unexecuted example.

Use official documentation/source links near non-obvious claims. Reuse the smallest relevant example, preserve upstream notices when incorporating upstream code/assets, and avoid copying whole manuals. Every concrete snippet in the references declares its version or is explicitly a design/pseudocode recipe. For a rendering fix, verify the target render; for a build fix, verify the relevant target build.
