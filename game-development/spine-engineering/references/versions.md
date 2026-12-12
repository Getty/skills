# Version contracts and migrations

Verified 2026-12-11. Use this file when selecting, upgrading, or diagnosing an editor/runtime pair.

## Contents

- [Record the contract](#record-the-contract)
- [Resolve conflicting documentation](#resolve-conflicting-documentation)
- [Recognize the 4.3 boundary](#recognize-the-43-boundary)
- [Migrate without losing the source](#migrate-without-losing-the-source)
- [Sources](#sources)

## Record the contract

Spine **4.3 is stable**: the editor changelog records 4.3.00 on 2026-05-14 and the current API reference identifies 4.3 as the non-beta runtime. Do not select a version by remembering that 4.3 used to be beta. Recheck these pages for new work. [V1][V2]

The exporting editor and runtime must share **major.minor**. Editor and npm patch numbers are separate sequences; they need not be numerically identical. Source runtimes use a version branch plus commit. Keep editable `.spine` projects: a newer editor can open an older project, but saving it can prevent the older editor from reopening it. Re-export assets when crossing a major/minor boundary. Changing a JSON version string does not convert its schema. [V3]

Use this original project record; replace example values with observations:

```yaml
spine:
  editor: 4.3.27                 # Example exact editor pin, not a forever-latest claim.
  exportFamily: '4.3'
  runtimePackage: '@esotericsoftware/spine-pixi-v8'
  runtimeVersion: 4.3.13         # Published snapshot checked 2026-12-11.
  engineVersion: 8.16.0          # Verify the runtime's peer dependency.
  runtimeCommit: null            # Record instead when consuming source.
  preset: art/export/web.export.json
  atlasAlpha: premultiplied
  unitPolicy: '100 authored pixels = 1 world unit'
  target: 'desktop browser, WebGL'
```

Do not silently migrate an established 4.2 application to satisfy a 4.3 example. First inspect its lockfile, plugin files, and `skeleton.spine` in a JSON export. If only binary is available, use the matching runtime or editor's information tooling; do not infer a version from its filename. For a new project, select the supported stable family of the chosen integration.

## Resolve conflicting documentation

Use this evidence order for exact behavior:

1. Installed runtime source/types and its lockfile or recorded commit.
2. The corresponding upstream version branch and integration examples.
3. Versioned API reference and migration notes.
4. General guides for conceptual explanation.
5. Forum answers as dated explanations, never a substitute for checking the implementation.

Several current guide pages retain older examples. Treat a disagreement as a reason to inspect the symbol, not to combine both signatures into invented code. Record a small evidence note: `claim → file/symbol → family/commit → tested or untested`. This skill's source snapshot is `31e9160ac2ba53b109f6eb6b9b73e9b66c06c712` on the `4.3` branch; moving branch links are navigation aids, not immutable guarantees. [V4]

## Recognize the 4.3 boundary

| Area | Older examples to question | 4.3 source contract to inspect |
|---|---|---|
| Bone properties | `bone.x`, `bone.worldX` | Write `bone.pose`; read final `bone.appliedPose`. [V5] |
| Reset methods, TS | `setToSetupPose`, `setSlotsToSetupPose` | `setupPose`, `setupPoseBones`, `setupPoseSlots`. [V6] |
| Constraints | Separate typed lookup methods | TS `findConstraint(name, ConstraintType)`; do not mechanically rename engine bindings. [V6] |
| Animation blending | `holdPrevious`, old `mixBlend` recipes | Inspect `additive`, mix interpolation, and the changed hold implementation. [V7] |
| Reverse playback | Guide prose says unavailable | `TrackEntry.reverse` exists; negative `timeScale` is not the replacement. [V7] |
| Slots/draw order | Direct slot fields and a plain draw-order array | Pose objects; renderer reads applied state. [V8] |
| Export schema | Old separate top-level constraint arrays | 4.3 loader reads `constraints` entries by type. [V9] |
| PixiJS/Player/Unity | Old constructors, config, component inheritance | Open the specific integration reference before porting. |

For 4.2 maintenance, retrieve the **4.2** source and its examples. This file is a migration warning map, not a claim that every renamed method has identical semantics.

## Migrate without losing the source

Use this engineering procedure:

1. Preserve an independently recoverable copy of projects, source art, presets, exports, and old dependency locks.
2. Pick a representative rig containing the features actually used: meshes, skins, events, physics, clipping, and layered animation.
3. Upgrade editor and runtime together in an isolated branch; export into a new output directory.
4. Compile application adapters against the new runtime. Replace old API assumptions deliberately.
5. Compare setup pose, transitions, custom bone edits, skin changes, and alpha rendering in the target application.
6. Re-export the entire asset inventory and atomically publish matching data, atlases, and pages.
7. Retain the old complete bundle for rollback. Reverting only the runtime creates another mismatch.

Treat export-to-older-JSON as recovery with possible information loss, not an ordinary forward/backward compatibility layer. [V3]

## Sources

[V1]: https://esotericsoftware.com/spine-changelog
[V2]: https://esotericsoftware.com/spine-api-reference
[V3]: https://esotericsoftware.com/spine-versioning
[V4]: https://github.com/EsotericSoftware/spine-runtimes/tree/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712
[V5]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Bone.ts
[V6]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Skeleton.ts
[V7]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/AnimationState.ts
[V8]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Slot.ts
[V9]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/SkeletonJson.ts
