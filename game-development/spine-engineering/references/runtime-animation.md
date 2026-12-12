# Playback, tracks, mixing, and events

Verified 2026-12-11. Original TypeScript fragments target `@esotericsoftware/spine-core` **4.3.13**. A wrapper may expose the state under a different property.


Example verification: the original functions were strict-typechecked and executed against a synthetic spine-ts 4.3.13 rig. This exercises core behavior, not rendered output or an engine wrapper.

## Contents

- [Give tracks clear ownership](#give-tracks-clear-ownership)
- [Transition only on changes](#transition-only-on-changes)
- [Queue and release actions](#queue-and-release-actions)
- [Control mixing deliberately](#control-mixing-deliberately)
- [Handle events without reentrancy](#handle-events-without-reentrancy)
- [Seek, pause, and reverse](#seek-pause-and-reverse)
- [Sources](#sources)

## Give tracks clear ownership

Tracks apply in increasing index order. A higher animation changes only the properties it keys, so author the animation with the intended coverage. A track number alone does not create an upper-body mask. `AnimationState` handles playback/queues/mixes; the application owns the gameplay state machine. [A1]

Use this example contract, adjusting it to the rig:

| Track | Owner | Allowed keys | Exit |
|---|---|---|---|
| 0 | Locomotion | Body movement and baseline pose | Replace when movement state changes. |
| 1 | Action controller | Arms/prop, optional torso | Mix to empty after action. |
| 2 | Expression controller | Face only | Replace expression or mix to empty. |
| 3 | Speech controller | Mouth only | Release at speech end. |

Inspect imported animations for accidental full-body, attachment, or draw-order keys. If two tracks both key the mouth or weapon attachment, decide who wins; increasing track count does not resolve conflicting ownership.

## Transition only on changes

```ts
import { AnimationState } from '@esotericsoftware/spine-core';

export function setLocomotion(state: AnimationState, moving: boolean) {
  const name = moving ? 'walk' : 'idle';
  if (state.getTrack(0)?.animation?.name === name) return;
  state.setAnimation(0, name, true);
}
```

Validate the required animation names once after loading. Do not call `setAnimation` every render tick: repeated replacement restarts entries and prevents normal progress. Track entries are playback instances, not long-lived animation assets. Do not keep a reference after its `dispose` notification. [A2]

Define the transitions before use:

```ts
state.data.defaultMix = 0.12;
state.data.setMix('idle', 'walk', 0.18);
state.data.setMix('walk', 'idle', 0.10);
```

These are illustrative timings, not recommendations for every character. Configure them once on intentionally shared or actor-specific state data. [A3]

## Queue and release actions

```ts
export function wave(state: AnimationState) {
  if (state.getTrack(1)) {
    state.setAnimation(1, 'wave', false).mixDuration = 0.10;
  } else {
    state.setEmptyAnimation(1, 0);
    state.addAnimation(1, 'wave', false, 0).setMixDuration(0.10, 0);
  }
  state.addEmptyAnimation(1, 0.15, 0);
}
```

For `addAnimation`/`addEmptyAnimation`, a nonpositive delay uses completion and mix information; zero is not simply “start immediately.” An empty animation provides a transition back to lower tracks/setup. Clearing a track immediately leaves the last pose; it is not a reset. A nonlooping animation can hold its final pose beyond its duration. [A2]

For a previously unused track, seed an empty animation and **queue** the action to fade in from the underlying pose. Setting `mixDuration` alone on the first direct `setAnimation` does not create an outgoing entry to mix from. The example keeps existing-track interruption separate from this first-use case. [A2]

For a jump sequence on one track, queue `jump-start`, then `jump-loop`, but let the gameplay landing condition replace the loop with `jump-land`. Do not guess landing from a visual loop ending. For interruptible attacks, store an application action ID and ignore obsolete visual callbacks after an interruption.

## Control mixing deliberately

Use `entry.alpha` for a track's contribution. For an additive overlay in 4.3, set `entry.additive = true` **before the next apply**; author/test the clip around a suitable baseline. Some timelines represent discrete choices and cannot behave like an interpolated rotation. Inspect the specific timeline rather than expecting attachment or draw-order changes to interpolate. [A2][A4]

4.3 also supports `mixInterpolation`; use the installed `Interpolation` API if a nonlinear crossfade is required. Do not transplant `holdPrevious` or old `mixBlend` fixes into 4.3. For an unexpected dip, first isolate which property is keyed by which animation, reproduce with two tracks, and inspect the matching branch's hold behavior. [A2][A5]

Distinguish these controls:

| Control | Intended decision |
|---|---|
| Mix duration | How long to change from the prior animation. |
| Track alpha | How strongly this track contributes. |
| Entry time scale | How quickly this animation advances. |
| State time scale | Playback speed for this state. |
| Skeleton update time | Physics clock; coordinate it explicitly with slow motion. |
| Event/attachment/draw-order thresholds | Whether outgoing/discrete timelines still contribute during a mix. |

Do not expose a generic “blend” slider that writes all of these. They solve different problems. Test interrupted A→B→C transitions, not only A→B.

## Handle events without reentrancy

Use authored event keys for cues such as footsteps, prop visibility, particles, and audio. Keep authoritative game outcomes in the simulation. A culled/pause-skipped visual actor should not prevent a server damage event or a quest transition.

```ts
import type { AnimationStateListener } from '@esotericsoftware/spine-core';

export function captureCues(state: AnimationState) {
  const pending: Array<{ name: string; track: number }> = [];
  const listener: AnimationStateListener = {
    event(entry, event) {
      pending.push({ name: event.data.name, track: entry.trackIndex });
    },
  };
  state.addListener(listener);
  return {
    drain: () => pending.splice(0), // Consume after the runtime finishes updating.
    dispose: () => state.removeListener(listener),
  };
}
```

`complete`, `end`, `interrupt`, and `dispose` are different lifecycle notifications. Completion may occur each loop; disposal can occur for an entry that never became current. Avoid unconditional `setAnimation` inside a global `end` handler, which can trigger another end recursively. Attaching an entry listener after `setAnimation` is too late for that entry's already-delivered start event. [A2]

Test a cue near the start, near the end, during mixing out, after seeking, and after reuse from a pool. Set the outgoing `eventThreshold` deliberately if outgoing cues should survive a mix; do not casually enable events on both competing layers.

## Seek, pause, and reverse

For 4.3 reverse playback, set `entry.reverse = true`; do not use negative `timeScale`. Verify event ordering in the actual clip. A zero time scale pauses that entry's playback; it does not automatically pause independently advanced physics or every engine subsystem. [A2]

When scrubbing, distinguish track time from the animation's start/end/loop time. To suppress historical event ranges, update the corresponding last-animation-time state using the version's API, then pose without advancing time. For a full timeline scrubber, use an isolated preview actor so its event policy cannot affect gameplay.

For screenshot or deterministic regression samples, use a fresh actor, explicit skin, known initial pose, fixed elapsed-step sequence, and explicit physics policy. Do not promise bitwise deterministic physics across runtimes just because the animation sample time is identical.

## Sources

[A1]: https://esotericsoftware.com/spine-applying-animations
[A2]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/AnimationState.ts
[A3]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/AnimationStateData.ts
[A4]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Animation.ts
[A5]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/CHANGELOG.md
