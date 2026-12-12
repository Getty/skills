# Procedural poses, coordinates, physics, and interaction

Verified 2026-12-11. Use spine-ts **4.3.13** names only where code is explicitly TypeScript. Coordinate recipes require the target wrapper's transform conversions.


Example verification: the original functions were strict-typechecked and executed against a synthetic spine-ts 4.3.13 rig. This exercises core behavior, not rendered output or an engine wrapper.

## Contents

- [Write inputs and read results](#write-inputs-and-read-results)
- [Convert coordinates explicitly](#convert-coordinates-explicitly)
- [Drive a slider](#drive-a-slider)
- [Control secondary motion](#control-secondary-motion)
- [Follow bones and test hits](#follow-bones-and-test-hits)
- [Sources](#sources)

## Write inputs and read results

Apply the current animation, write procedural input to `bone.pose` or the appropriate constraint pose, then solve world transforms. Read `bone.appliedPose` afterward. The 4.3 runtime can copy an unconstrained pose into a separate constrained pose during the solve, so writing an already-constrained result before that solve can be overwritten. [P1][P2]

Give every procedural value an owner and a baseline. For example, an unkeyed look-control bone can use `bone.data.setupPose.rotation + lookOffset`; adding `lookOffset` to last frame's value causes drift. An animation-owned torso can receive a delta after each fresh animation apply. A target that an IK/transform constraint itself also moves needs an explicit constraint-order design.

## Convert coordinates explicitly

Use this pipeline for a pointer target:

```text
pointer client position
→ canvas/viewport coordinates (CSS size and device pixels distinguished)
→ camera/scene coordinates
→ Spine container coordinates
→ target bone parent's local coordinates
→ target.pose.x/y
→ world-transform/constraint solve
```

Use engine/container transforms, not ad hoc subtracting of `character.x`. Test with a scaled parent, translated camera, mirrored actor, and non-unit display resolution. A `worldX` inside Spine is not automatically a DOM pixel or Unreal world coordinate.

The core's `BonePose.worldToLocal` and `localToWorld` operate with the pose's computed matrix. They mutate the supplied vector. For an animated parent, use current-frame world transforms before converting, not the previous frame's result. [P3]

For a minimal mouse-follow rig, place the IK target under a stable root. For a moving parent, choose a wrapper hook that has current parent transforms, or use a deliberate two-solve procedure: compute current transforms without advancing physics, convert/write the target, then perform the intended physics solve once. Measure the extra work; do not casually perform a second full state update.

For 2.5D interaction, first intersect the camera ray with the character's animation plane or use the engine's hit position, then perform the local conversion. Do not feed a 3D world position directly into a 2D rig.

## Drive a slider

4.3 sliders apply a sampled animation and may be controlled either manually or by a bone. [P4] This original fragment drives a **manual**, nonlooping slider with a normalized application value:

```ts
import { Skeleton, Slider } from '@esotericsoftware/spine-core';

export function setManualSlider(skeleton: Skeleton, name: string, value: number) {
  const slider = skeleton.findConstraint(name, Slider);
  if (!slider) throw new Error(`Unknown slider: ${name}`);
  if (slider.bone) throw new Error('This slider is driven by a bone');
  if (!Number.isFinite(value)) throw new Error('Invalid slider value');
  slider.pose.time = Math.max(0, Math.min(1, value)) * slider.data.animation.duration;
}
```

Invoke after animation application and before constraint solving. An authored slider timeline can otherwise overwrite the application input. Time is sampled in seconds in the runtime; an editor frame number is not already seconds. Match the slider animation's authored range rather than assuming every slider expresses 0–1 internally. [P4][P5]

Example design: let a dialogue controller output a bounded `tension` value, then map it to a facial slider. Keep that mapping outside Spine so visual interpolation does not become the source of the character's psychological/game state. For bone-driven sliders, modify the control bone instead of fighting the slider's calculated time.

## Control secondary motion

| Core physics mode | Meaning in 4.3 | Use case |
|---|---|---|
| `Physics.update` | Advance/apply physics using the skeleton clock. | Ordinary simulation step. |
| `Physics.pose` | Apply existing physics without advancing it. | Additional pose solve in the same step. |
| `Physics.reset` | Reset physics state. | Spawn, teleport, pool reuse, explicit preview reset. |
| `Physics.none` | Neither update nor apply physics. | Deliberately omit secondary motion. |

Source: [P6]. A mode alone does not choose the application's time policy. Advance `skeleton.update(seconds)` consistently with the intended playback/physics clock. Engine wrappers may already do this.

Use a teleport test: move the actor far away, then compare retaining inertia versus resetting it. Decide which effect fits the game. Wrapper physics-position/rotation inheritance features can account for container movement that core bone coordinates do not see; do not apply the same movement compensation twice. Core `physicsTranslate`/`physicsRotate` exist for explicit compensation. [P2][P7]

For pause, resume, seek, rollback, and save/load, record whether secondary motion is cosmetic. If it is cosmetic, resetting may be preferable to serializing internal constraint state. For authoritative physics use a separate game simulation; the editor's deterministic preview option is not a cross-platform lockstep guarantee.

## Follow bones and test hits

Read a socket after the final solve, then transform it through the wrapper/container into the destination space. Point attachments can supply a designed position/rotation offset; use them when a named bone origin is not the desired grip point. Core `PointAttachment` computes world position/rotation from the bone. [P8]

For interaction, choose the correct shape:

| Requirement | Shape/data |
|---|---|
| Coarse UI hover | Explicit rectangular hit area or bounds. |
| Authored body/interaction regions | Bounding-box attachments with `SkeletonBounds`. |
| Accurate visual selection | Target renderer hit testing or mesh-specific calculation. |
| Physical movement/collision | Game-engine collision body owned by simulation. |

`SkeletonBounds` can update bounding polygons and test points/segments; bounding-box attachments do not create an engine collider automatically. A visible clipping region also does not automatically clip an authored collision shape. [P9]

Recompute hit data after the pose changes, use the same coordinate system as the polygons, and give the scratch buffers an instance owner. Test attachments removed by skins or animation. For pooled actors, ensure followers/hit handlers stop referring to the previous actor's bone objects.

## Sources

[P1]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Posed.ts
[P2]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Skeleton.ts
[P3]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/BonePose.ts
[P4]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Slider.ts
[P5]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/SliderPose.ts
[P6]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Physics.ts
[P7]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/PhysicsConstraint.ts
[P8]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/attachments/PointAttachment.ts
[P9]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/SkeletonBounds.ts
