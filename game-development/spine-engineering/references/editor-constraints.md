# Constraints, physics, and Spine 4.3 sliders

Verified on **2026-12-11**. Check availability per constraint type and editor edition. The 4.3 changelog records Essential support for IK and skin bones/constraints; do not repeat older blanket claims that all constraints require Professional. Preserve a clear version boundary: 4.3 redesigned transform constraints and introduced sliders; older tutorials and some guide paragraphs still describe earlier controls. Verify exact fields in the installed editor. [Changelog][changelog]; [4.3 release][release]

## Contents

- [Choose the mechanism](#choose-the-mechanism)
- [Make dependency order explicit](#make-dependency-order-explicit)
- [Build and debug limb and path controls](#build-and-debug-limb-and-path-controls)
- [Use 4.3 transform mappings and sliders](#use-43-transform-mappings-and-sliders)
- [Tune secondary motion](#tune-secondary-motion)
- [Primary references](#primary-references)

## Choose the mechanism

| Need | Mechanism | Authoring boundary |
|---|---|---|
| Point toward a target | One-bone IK | Direction control |
| Place hand/foot with two articulated segments | Two-bone IK | Not an arbitrary long-chain solver |
| Place several bones along a curve | Path constraint | Uses a path attachment through its slot |
| Relate one transform to another | Transform constraint | Check 4.3 mapping/space controls |
| Reuse an authored pose sequence as a control | Slider, 4.3+ | Samples an animation via a selected frame |
| Add reactive hair/clothing motion | Physics constraint | Secondary pose behavior |

Sources: [IK][ik], [Paths][path-constraints], [4.3 changes][release], [Sliders][sliders], [Physics][physics]. Choose only the mechanisms that solve the requested movement.

## Make dependency order explicit

Constraints apply in their listed order. If a target is moved after a follower has already been solved, the follower may use the earlier target position. A later recomputation can also overwrite a previous constraint’s result. Write a short dependency description before adjusting mixes blindly. [Constraint order][constraints]

**Example:** a hand follows a moving belt attachment. Solve the belt path first, then the hand’s IK. Separately test a change that moves the shoulder: this may alter the appropriate order or indicate that the hand and shoulder depend on the same control.

Use a three-step isolation procedure:

1. Set all unrelated constraint mixes to zero in a duplicate test setup.
2. Enable one constraint and exercise its complete expected input range.
3. Re-enable dependents in order and identify the first changed result.

Keep the final control graph acyclic where practical. The editor’s automatic order reset is a starting point, not proof that it matches artistic intent.

## Build and debug limb and path controls

Spine IK supports one or two bones; its target cannot descend from the constrained bones. Inspect bend direction, reach, stretch, and softness. Do not infer that a visually straight rest pose will choose the desired elbow side in every situation. [IK constraints][ik]

**Proposed planted-foot recipe:** create the target outside the leg chain, establish a slight natural knee bend, choose the intended bend direction, and move hips through the crouch range. Test near full extension and on both sides of the target. Then animate the target’s lift and landing. If the engine will move the target for terrain, include those offsets in the authoring test.

A path constraint targets a **slot**, using its currently selected path. Position and spacing modes distinguish fixed distances from proportions. Set constrained-bone order intentionally. Paths are Bézier geometry; weighting a knot and its handles consistently helps preserve their relationship. Constant-speed calculation trades additional work for more accurate path travel. [Path constraints][path-constraints]; [Path attachments][paths]

**Proposed conveyor/chain recipe:** use an explicit closed path, ordered segment bones, and a repeatable spacing convention. Test the seam with an asymmetric marker. Decide whether segments should rotate with the tangent or retain orientation. Change path size once to check whether the spacing mode matches the desired behavior. This is a visual rig; it does not implement gameplay transport simulation.

## Use 4.3 transform mappings and sliders

In 4.3, transform constraints can map between different property types, constrain ranges, and choose coordinate space for source and destination independently. The older [transform guide][transform] remains useful for concepts but does not fully describe this redesign. Do not use its legacy panel labels as the current API contract. [4.3 release][release]

**Proposed mechanical mapping:** map a handle’s horizontal travel to a flap’s rotation. Record input endpoints and output endpoints, decide what happens outside the range, and test after rotating/scaling the parent. This reveals whether local or world input was intended. Keep numerical ranges in the rig contract rather than inventing a universal conversion.

Sliders apply an authored animation at a selected frame. That frame may be controlled directly or mapped from a bone property; loop and mixing controls affect application. For exact additive behavior, inspect the pinned runtime and a minimal experiment—the current guide contains wording that resembles the older transform-constraint description. [Sliders][sliders]

**Proposed expression slider:**

1. Make a short pose animation named `poses/concern`, from neutral to an approved concerned expression.
2. Key only the intended face properties.
3. Create a slider using that animation; test its midpoint and extrema.
4. Drive it with a dedicated control instead of duplicating face keys into every dialogue clip.
5. Combine with blinking and horizontal look; inspect conflicts on shared properties.

Use the official [Diamond project][diamond] to study a complete slider-controlled faux-rotation setup. Do not confuse a slider sampling an animation with automatically playing that animation over time.

## Tune secondary motion

Physics constraints add simulated offsets to authored movement. Select affected properties and provide valid bone length where rotation, scale, or shear require it. The simulation rate influences behavior. Inertia, strength, damping, mass, wind, and gravity have distinct roles; change one parameter family at a time. [Physics][physics]

**Proposed scarf experiment:** finish the main body motion, enable only scarf rotation, then compare a gentle turn and abrupt stop. Adjust recovery first, overshoot second, and only then add environmental forces. Record the successful parameter set with its reference scale and test clip. Retest after changing character scale.

The editor’s `Deterministic` option recomputes from the start for consistent scrubbing and can be costly; it does **not** make runtime simulation deterministic across machines. Loop seams, reset behavior, and warm-up require deliberate testing. Reference scale exists to preserve relevant behavior when scaling a skeleton. [Physics][physics]

Keep collisions, gameplay forces, and authoritative simulation in the application unless a specific integration implements them. A convincingly moving cape is not evidence that it collides with the character or world.

## Primary references

[constraints]: https://esotericsoftware.com/spine-constraints
[ik]: https://esotericsoftware.com/spine-ik-constraints
[transform]: https://esotericsoftware.com/spine-transform-constraints
[path-constraints]: https://esotericsoftware.com/spine-path-constraints
[paths]: https://esotericsoftware.com/spine-paths
[physics]: https://esotericsoftware.com/spine-physics-constraints
[sliders]: https://esotericsoftware.com/spine-sliders
[release]: https://esotericsoftware.com/blog/Spine-4.3-released
[diamond]: https://esotericsoftware.com/spine-examples-diamond
[changelog]: https://esotericsoftware.com/spine-changelog

Start with [constraint order][constraints], then open only the mechanism-specific sources needed. Treat [4.3 release details][release] and the pinned implementation as the authority for newly redesigned controls.
