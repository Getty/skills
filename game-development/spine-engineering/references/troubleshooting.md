# Diagnose a Spine problem by its boundary

Verified 2026-12-11. Use this file when behavior differs from the editor, assets fail to load, or an upgrade breaks code.

## Contents

- [Capture a minimal evidence packet](#capture-a-minimal-evidence-packet)
- [Choose the first experiment](#choose-the-first-experiment)
- [Reduce a visual problem](#reduce-a-visual-problem)
- [Reduce a state problem](#reduce-a-state-problem)
- [Escalate with a useful reproduction](#escalate-with-a-useful-reproduction)
- [Sources](#sources)

## Capture a minimal evidence packet

Collect the exporting editor version, exact runtime package/commit, engine version, renderer backend, platform, one asset bundle, console/error text, and expected versus actual output. Inspect real installed files and network responses; do not guess a package from an application screenshot.

Start with the exact failing asset and one actor in an empty scene. Compare with a known-good official export from the same runtime family. If available, open the asset in the matching Skeleton Viewer: it uses the reference libGDX runtime and helps distinguish asset, integration, and application problems. A correct Viewer result narrows the search but does not prove every engine shader or integration is correct. [D1]

## Choose the first experiment

| Symptom | Inspect first | First controlled experiment |
|---|---|---|
| Export cannot be read | Editor/runtime major.minor, binary versus JSON | Load a known-good export with the installed runtime. [D2] |
| HTML/JSON parse error in web loader | HTTP status, response body, route fallback | Open the fetched body: a successful status may contain the application's HTML shell. |
| Region not found | Attachment path, name, atlas region, selected skin atlases | Run the inspector against the atlas union; compare exact case. [D3] |
| Blank actor with no load error | Setup pose, selected skin, alpha, scale, camera, update owner | Show setup pose at a known position using an official example. |
| Missing one item after skin switch | Placeholder lookup, default fallback, active animation keys | Switch to setup slots, then apply one known animation. [D4] |
| Every actor changes when one changes | Mutation of shared skin/attachment/data | Reproduce with two actors and distinct instance-only tint. [D5] |
| Animation stays near frame zero | Repeated `setAnimation` | Log only state transitions; stop replacing on every tick. [D6] |
| Animation runs twice as fast | Two tickers, milliseconds versus seconds | Count update invocations and log one second of delta sums. |
| Finished action leaves a pose | Nonlooping hold, `clearTrack` behavior | Queue an empty animation to release the overlay. [D6] |
| Walk stops while waving | Overlay keys cover locomotion properties | Inspect/key-filter the action to the intended bones. |
| Event duplicates or recursion | Listener count, tracks, callbacks mutating state | Collect cues, process after update, remove old listeners. [D6] |
| Procedural edits disappear | Edit order, keyed field, constraint/slider ownership | Write pose after state apply; inspect applied pose after solve. [D7] |
| Pointer tracking drifts after scaling | Screen/container/parent coordinates | Use transform APIs and a stable-root IK target. |
| Physics explodes on return | Large elapsed delta, double update, teleport handling | Compare explicit reset and bounded catch-up policies. |
| Dark/bright edges | PMA, shader/importer, edge sampling | Render same texture on black/white at fractional alpha. |
| Clipping hides the rest of actor | Clip end slot, draw order, backend capability | Disable one clip, then restore a minimal valid boundary. |
| Wrong UVs after art replacement | Trim/rotation/sequence cache mismatch | Re-export and repack the complete bundle. |
| Works locally, fails after deploy | Filename case, asset base path, missing pages, stale cache | Inspect production requests and content revision of every file. |
| Leaks on scene/route changes | Ticker/listener/observer, GPU resource ownership | Repeat mount/unmount with one asset and inspect live resource counts. |

The table gives hypotheses and experiments, not guaranteed diagnoses. Change one variable per experiment and keep the result.

## Reduce a visual problem

Use this order:

1. Verify the bundle version and actual data bytes.
2. Show the setup pose with a known visible skin at a predictable scale.
3. Disable application procedural edits and play one animation on track 0.
4. Compare the same pose/time in the matching viewer.
5. Inspect textures/materials/alpha and renderer support.
6. Restore one special feature at a time: mesh/deform, clipping, dark tint, blend modes, physics.

Do not flatten the rig or remove all constraints as the first “fix.” That destroys the evidence and can hide a runtime mismatch. If an engine supports a feature differently, state the limitation and choose an explicit authoring workaround.

For a 4.3 migration, source-check the symbol rather than trusting old tutorials: pose access, setup reset names, constraint lookup, Player configuration, Pixi constructors, and Unity's component architecture changed. Keep existing 4.2 code on a coherent 4.2 reference path until the migration is intentional.

## Reduce a state problem

Log an application actor/action ID, track index, animation name, delta, entry start/end/complete/dispose events, and the place that requests transitions. Avoid logging a pooled `TrackEntry` object for later inspection after it is disposed; record simple values immediately.

For transition bugs, build a three-case reproduction:

```text
A only
A → B
A → B interrupted by C
```

Inspect which properties each clip keys. Test repeated action triggers, replacement before the first apply, zero-duration mixes, and removal of an overlay. If a cue drives authoritative simulation, move that responsibility to the simulation before optimizing visual updates.

For skin bugs, list the ordered item skins and resolve the exact `(slot, placeholder)` entry. Resetting slots, changing a skin, and applying an animation are distinct operations. A setup reset can change colors and attachments that custom code expected to persist. [D4]

## Escalate with a useful reproduction

Prepare a minimal redistributable export and a tiny application using the pinned runtime. Include version pins, required commands, expected/actual screenshots, and a concise symptom. Remove unrelated project code, secrets, and artwork that cannot be shared. If no sharable asset is available, reproduce with an official example or synthetic rig.

Check the matching branch's changelog and current issue tracker for that specific symptom before proposing a workaround. Mark a workaround as application-specific; do not claim a current upstream defect based solely on a historical forum thread. For a compile fix, verify the target engine/platform build; for a visual fix, show the target render, not just a successful compiler log.

## Sources

[D1]: https://esotericsoftware.com/spine-skeleton-viewer
[D2]: https://esotericsoftware.com/spine-versioning
[D3]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/AtlasAttachmentLoader.ts
[D4]: https://esotericsoftware.com/spine-runtime-skins
[D5]: https://esotericsoftware.com/spine-runtime-architecture
[D6]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/AnimationState.ts
[D7]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Posed.ts
