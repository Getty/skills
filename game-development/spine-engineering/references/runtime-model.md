# Runtime ownership, loading, and the update pipeline

Verified 2026-12-11. Concrete names here target **spine-ts 4.3.13**; use the integration reference for wrapper-managed behavior.


Example verification: the original functions were strict-typechecked and executed against a synthetic spine-ts 4.3.13 rig. This exercises core behavior, not rendered output or an engine wrapper.

## Contents

- [Allocate by lifetime](#allocate-by-lifetime)
- [Load an asset bundle](#load-an-asset-bundle)
- [Own one update pipeline](#own-one-update-pipeline)
- [Work with the 4.3 pose model](#work-with-the-43-pose-model)
- [Pool and dispose](#pool-and-dispose)
- [Sources](#sources)

## Allocate by lifetime

The runtime separates reusable setup data from mutable instances. `SkeletonData`, animations, skins, and attachments can be shared; individual actors usually have their own `Skeleton` and `AnimationState`. Sharing data does **not** make its objects safe to mutate for one actor. [M1]

| Lifetime | Objects/resources | Ownership rule for an application |
|---|---|---|
| Asset cache | Parsed skeleton data, atlas metadata, textures, animation definitions | Acquire once per asset/version/configuration; release after the last user. |
| Actor | Skeleton, animation state, chosen composite skin, local procedural state | Allocate or reset independently. |
| Renderer | Buffers, materials, texture objects, engine container | Follow the chosen wrapper's ownership/disposal contract. |
| Frame | Delta time, event messages, reusable temporary vectors | Avoid parsing data or allocating skins here. |

`AnimationStateData` can share transition settings. If one actor needs different transitions, create or configure separate state data rather than mutating a shared table unexpectedly. [M2]

## Load an asset bundle

Treat a logical character bundle as exported JSON **or** binary, its atlas, and every atlas page. Resolve page URLs relative to the atlas as supported by the loader. `.spine` is the authoring project, not the normal runtime input. A generic core needs a texture/attachment loader and a renderer; an engine wrapper usually provides those. [M3]

Use this conceptual loading sequence, not a universal constructor signature:

```text
load atlas text + all its pages through the target renderer's loader
construct the version-matched attachment loader
read JSON or binary into SkeletonData at the agreed load scale
create Skeleton + AnimationStateData + AnimationState
choose skin and initial animation
apply a first pose and world transforms
attach renderer/container to the scene
```

For JSON, inspect `skeleton.spine` before integration. Distinguish filename, atlas region path, slot name, skin placeholder, and skin name; these are different contracts. Do not rename exported files or regions independently without updating their consumers.

Choose binary when compact shipping data matters, JSON when inspection/tooling matters; do not expect changing the extension to change the format. Keep the `.spine` project and source artwork as the editable source of truth. [M3][M4]

## Own one update pipeline

For a **manually managed core** actor, this original TypeScript fragment expresses the normal order:

```ts
import { AnimationState, Physics, Skeleton } from '@esotericsoftware/spine-core';

export function stepActor(
  skeleton: Skeleton,
  state: AnimationState,
  seconds: number,
  pose: (s: Skeleton) => void = () => {},
) {
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Invalid delta');
  state.update(seconds);
  skeleton.update(seconds);
  state.apply(skeleton);
  pose(skeleton); // Application-owned overrides, after animation, before constraints.
  skeleton.updateWorldTransform(Physics.update);
  // Render after this function returns.
}
```

`AnimationState.update` advances playback; `apply` writes the unconstrained pose. `Skeleton.update` advances skeleton time used by physics, and `updateWorldTransform` applies constraints and computes world transforms. These calls serve different purposes. [M2][M5]

If Pixi, Phaser, Unity, or another wrapper already performs the update, use its documented hooks. Calling this core loop as well causes double advancement, duplicate events, or incorrect physics. Convert milliseconds to seconds only at the boundary that requires it; Phaser's host tick and core update do not use the same units.

Define the pause/hidden-tab policy explicitly. A cosmetic UI can pause and discard elapsed wall time; an authoritative simulation must preserve its own clock. A large one-shot delta is not automatically equivalent to many small physics steps. Use bounded substeps only when the application requires catch-up and has a cost budget.

## Work with the 4.3 pose model

| State | Read/write policy |
|---|---|
| `bone.data.setupPose` | Authored baseline; treat shared data as immutable. |
| `bone.pose` | Unconstrained local input from animations/application code. |
| `bone.appliedPose` | Local/world result used after constraints; read for sockets and rendering. |
| Slot/constraint poses | Use the same input-versus-applied distinction; never translate old direct fields blindly. |

The two pose references may alias when unconstrained. Do not depend on that alias: a later constraint can make it false. Do not cache a pose object across rig/cache changes when fetching the bone's current pose is cheap. [M6][M7]

For a persistent offset on an unkeyed bone, derive it from a known baseline each frame. `rotation += offset` can accumulate if no animation rewrites that bone. For an animated bone, add the current frame's offset after the state has applied. Document which subsystem owns each procedural property.

Do not reset the entire skeleton every frame as a default remedy. It can erase intentionally persistent state and interfere with mixing. Use a setup reset at deliberate boundaries, then reapply the relevant animations and custom overrides.

## Pool and dispose

Use this original reset checklist when reusing an actor:

1. Stop callbacks/tickers from the previous owner; detach external followers and input handlers.
2. Clear queued actions and old listeners; release references to disposed track entries.
3. Clear tracks, restore setup pose, set the intended skin/attachments, reset tint, scale, and application flags.
4. Reset physics at the new location and apply the initial pose once.
5. Reattach exactly one update owner and the new instance's event handlers.

Do not dispose an atlas or texture while other instances still reference it. Engine resource caches may manage ownership independently of a skeleton container; read that wrapper's disposal contract. JS garbage collection alone does not establish that GPU resources were released.

## Sources

[M1]: https://esotericsoftware.com/spine-runtime-architecture
[M2]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/AnimationState.ts
[M3]: https://esotericsoftware.com/spine-loading-skeleton-data
[M4]: https://esotericsoftware.com/spine-export
[M5]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Skeleton.ts
[M6]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Bone.ts
[M7]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Posed.ts
