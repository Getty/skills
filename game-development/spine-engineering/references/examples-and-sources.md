# Official examples and source navigation

Verified 2026-12-11. Use this file when choosing a small reference project, resolving an API conflict, or extending the skill to another integration. Do not load every linked page.

## Contents

- [Select an example by the question](#select-an-example-by-the-question)
- [Find the implementation](#find-the-implementation)
- [Apply evidence and freshness rules](#apply-evidence-and-freshness-rules)

## Select an example by the question

Start at the [official example gallery](https://esotericsoftware.com/spine-examples), which links explanations and project files, or the [matching runtime branch's examples](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/examples). Confirm actual filenames/animation names in the selected export before adapting an example.

| Question | Useful starting place | What to inspect |
|---|---|---|
| First load, locomotion, events | [Spineboy example](https://esotericsoftware.com/spine-examples-spineboy) | Bones, animations, event keys, pro versus essential export. |
| Modular character customization | [Mix-and-match example](https://esotericsoftware.com/spine-examples-mix-and-match) | Skin categories, shared placeholders, dependencies. |
| Replacement frames with smooth motion | [Alien](https://esotericsoftware.com/spine-examples-alien) | Slot attachment keys, a second layer and mesh deformation. |
| Shallow turns and layered expressions | [Owl](https://esotericsoftware.com/spine-examples-owl) | Opposing head controls, eye layers and additive poses. |
| Full direction changes | [Turnaround workflow](https://esotericsoftware.com/forum/d/12904-best-way-to-do-quotbackquot-and-quotfrontquot-on-the-same-character) | Pose storage, alignment and reuse of the same bones. |
| Hand and prop interaction | [Holding Items](https://hi.esotericsoftware.com/blog/Holding-Items-Spine-Tips-10) | Ways to drive one hand or two hands from the item, or the item from the hand. |
| Low-level rendering behavior | [Runtime demos](https://esotericsoftware.com/spine-demos) | Skeleton versus renderer versus interaction logic. |
| Data versus application defect | [Skeleton Viewer](https://esotericsoftware.com/spine-skeleton-viewer) | Same export, same runtime family, isolated playback. |
| Web implementation | [spine-ts packages/examples](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-ts) | Pick one backend, not every package. |
| Unity feature implementation | [spine-unity](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-unity) | Installed sample scenes and matching component architecture. |
| Unreal feature implementation | [spine-ue](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-ue) | Plugin source and the actual sample engine association. |
| Godot feature implementation | [spine-godot](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-godot) | Example project, native bindings, 2D/3D distinction. |
| Build automation | [spine-scripts export tools](https://github.com/EsotericSoftware/spine-scripts/tree/master/export) | CLI argument composition and project iteration. |
| Art-tool import/export | [spine-scripts repository](https://github.com/EsotericSoftware/spine-scripts) | Supported art-tool script and current Photoshop/PSD workflow. |

These are inspection routes, not bundled assets or promises that every example matches every backend. Copy only the smallest relevant pattern. Keep original application code and asset licensing separate from upstream examples.

## Find the implementation

Use the [4.3 API reference](https://esotericsoftware.com/spine-api-reference) for discovery; use the installed source/type declarations for the executable signature. Language-agnostic API pseudocode is not necessarily valid TypeScript, C#, or GDScript.

| Topic | Source symbols/files to search in the chosen branch |
|---|---|
| Data reading/version metadata | `SkeletonJson`, `SkeletonBinary`, `SkeletonData`. |
| Pose/update order | `Skeleton.update`, `updateWorldTransform`, `Posed`, `BonePose`. |
| Tracks/events/mixing | `AnimationState`, `TrackEntry`, `AnimationStateData`, event queue. |
| Runtime customization | `Skin.addSkin`, `Skeleton.setSkin`, `Slot.setupPose`, `AtlasAttachmentLoader`. |
| Constraints and sliders | `Constraint`, `Slider`, `SliderData`, `PhysicsConstraint`, `Physics`. |
| Texture/geometry | `TextureAtlas`, `Sequence`, `RegionAttachment`, `MeshAttachment`, `SkeletonRendererCore`. |
| Hit shapes/sockets | `SkeletonBounds`, `BoundingBoxAttachment`, `PointAttachment`. |
| Engine wrapper lifecycle | Integration component update/destroy methods and official sample. |

Example focused searches in a local runtime checkout:

```bash
rg -n 'beforeUpdateWorldTransforms|updateAndApplyState' spine-ts/spine-pixi-v8
rg -n 'class TrackEntry|reverse|additive|setMixDuration' spine-ts/spine-core/src/AnimationState.ts
rg -n 'SetupPoseSlots|UpdateLocal|UpdateComplete' spine-unity spine-csharp
rg -n 'set_animation|set_to_setup_pose' spine-godot
```

Run only the search relevant to the task. Do not paste the whole repository or API reference into context. Read the symbol implementation plus its callers when units, ownership, or timing are unclear.

## Apply evidence and freshness rules

This skill's inspected upstream commit is [`31e9160ac2ba53b109f6eb6b9b73e9b66c06c712`](https://github.com/EsotericSoftware/spine-runtimes/tree/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712). The npm examples use published **4.3.13**. Moving branch links are convenient navigation; substitute the recorded commit or installed package when reproducing a precise result.

Use the [runtime changelog](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/CHANGELOG.md), [editor changelog](https://esotericsoftware.com/spine-changelog), [integration catalog](https://esotericsoftware.com/spine-runtimes), and package manifests for version changes. Runtime-package patch numbers, engine versions, and editor patch numbers are separate identifiers.

Check licensing at the live [runtime agreement](https://esotericsoftware.com/spine-runtimes-license) and [editor agreement](https://esotericsoftware.com/spine-editor-license). Current agreements and older source headers can carry different dates; retain the notices shipped with the actual distribution and investigate discrepancies instead of rewriting third-party notices.

If the documentation disagrees with source, state both observations, implement against the installed source, and verify behavior. If target execution is unavailable, label the result source-checked or typechecked. Do not upgrade that label to rendered, engine-tested, or production-ready without the corresponding evidence.
