# PixiJS, React, and application lifecycles

Read this for interactive 2D browser scenes, dialogue portraits, avatar customization, and React/Next integration. Baseline: **Spine 4.3.13 + PixiJS 8.16.0**. The full TypeScript examples were typechecked; browser rendering, React mounting, and custom asset output remain to be tested in the consuming project.

## Contents

- [Choose the correct adapter and constructor](#choose-the-correct-adapter-and-constructor)
- [Mount one Pixi application and actor](#mount-one-pixi-application-and-actor)
- [Own the clock, poses, and input](#own-the-clock-poses-and-input)
- [Customize characters and attach objects](#customize-characters-and-attach-objects)
- [React, Next, and other UI frameworks](#react-next-and-other-ui-frameworks)
- [Sources](#sources)

## Choose the correct adapter and constructor

Use the official `@esotericsoftware/spine-pixi-v8` for Pixi 8. The inspected 4.3.13 package declares `pixi.js: ^8.16.0`. Pixi 7 has a separate maintained `spine-pixi-v7`; the unversioned official `spine-pixi` is a legacy package. Community packages named similarly are different implementations. [X1][X2]

| Spine adapter generation | Construct from loaded asset aliases |
|---|---|
| 4.2 | `Spine.from({ skeleton, atlas })` |
| 4.3 | `new Spine({ skeleton, atlas })` |

`Spine.from` is deprecated in 4.3. Inspect the installed declarations instead of combining a 4.2 tutorial with a 4.3 constructor or pose example. [X1][X3]

## Mount one Pixi application and actor

Register/import the Spine adapter before loading its assets. In Pixi 8, construct `Application` and await `init()` before using the canvas/renderer. This example keeps the application clock explicit by passing its ticker to the actor. [X3][X4]

```ts
import { Application, Assets } from 'pixi.js';
import { Spine } from '@esotericsoftware/spine-pixi-v8';

export async function mountActor(host: HTMLElement): Promise<() => void> {
  const app = new Application();
  await app.init({
    resizeTo: host, backgroundAlpha: 0, autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    preference: 'webgl',
  });
  host.appendChild(app.canvas);
  try {
    await Assets.load([
      { alias: 'guard/rev-2/data', src: '/actors/guard/rev-2/guard.skel' },
      { alias: 'guard/rev-2/atlas', src: '/actors/guard/rev-2/guard.atlas' },
    ]);
    const actor = new Spine({
      skeleton: 'guard/rev-2/data', atlas: 'guard/rev-2/atlas',
      ticker: app.ticker,
    });
    actor.position.set(160, 300);
    actor.state.data.defaultMix = 0.15;
    actor.state.setAnimation(0, 'idle', true);
    app.stage.addChild(actor);
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      app.destroy(true, { children: true });
      // Shared Assets stay alive; the asset owner releases them later.
    };
  } catch (error) {
    app.destroy(true, { children: true });
    throw error;
  }
}
```

The host must have nonzero dimensions. The DPR cap of 2 is an example quality/budget policy, not a Spine recommendation or universal optimum. Keep `resizeTo` for renderer size and calculate actor placement/layout separately. If `app.init()` fails, show a fallback; test your host's chosen renderer availability.

When mounting asynchronously in a UI framework, invalidate the request on unmount. If `mountActor()` resolves afterward, invoke its returned cleanup immediately. Do not retain an orphan canvas or overwrite a newer component's cleanup. The global asset cache is outside this helper's ownership; release aliases only after their last consumer is gone. [X5]

## Own the clock, poses, and input

By default, the Spine container advances itself; without `ticker`, its default is `Ticker.shared`. Passing `app.ticker` makes application start/stop behavior easier to reason about. For a simulation-owned clock, create the actor with `autoUpdate: false` and call **only** `actor.update(deltaSeconds)`. Pixi ticker `deltaMS` is milliseconds, so convert it to seconds; `deltaTime` is a frame-scaled value, not seconds. [X3][X6]

The wrapper updates animation state, skeleton time, pose, physics movement, world transforms, and slot objects. Do not additionally call `state.update` or `skeleton.update` each frame unless deliberately replacing the wrapper's update path. [X3]

Use the two pose hooks for procedural animation:

| Hook | Application task |
|---|---|
| `beforeUpdateWorldTransforms` | Apply an IK target or authored-pose adjustment after animation application |
| `afterUpdateWorldTransforms` | Read final hand/head positions for external effects |

For pointer-driven targets, transform Pixi global coordinates through the container and the target bone's parent, using the branch's coordinate helpers. Do not only subtract `actor.x/y`: ancestor scale, rotation, skew, and camera transforms make that incorrect. `pixiWorldCoordinatesToSkeleton` and `pixiWorldCoordinatesToBone` mutate the supplied point; copy reusable input data first. Use the core reference's 4.3 pose model when deciding whether to edit `pose` or inspect `appliedPose`. [X3]

Prefer an IK target under a stable root for a minimal pointer-following rig. If its parent is animated, ensure conversion uses that parent's current evaluated transform; a before-world hook can otherwise see the previous frame. If a second solve is necessary, use the core's pose-only physics mode without advancing elapsed time twice.

Also distinguish the Pixi transform cache from the Spine parent transform. The adapter helper reads `worldTransform`; if the actor or camera moved before rendering, use `actor.toLocal(pointerGlobal, undefined, scratchPoint, false)` to compute current Pixi ancestor transforms, then `target.parent.appliedPose.worldToLocal(scratchPoint)` for a target under an already evaluated stable parent. Write the resulting coordinates to `target.pose.x/y`. Initialize the pose once before using the parent matrix. This pattern does not solve an animated-parent dependency automatically. [X3][X9]

Set an animation when the semantic state changes, not on every render. Repeated `setAnimation(0, 'idle', true)` calls restart or replace entries and destroy the intended transition. Keep the gameplay state machine outside the visual instance.

Dynamic bounds are convenient but may change during playback. Pick a fixed or sampled bounds provider for a stable UI layout or hit area. Test skins and accessories that extend beyond the initial pose. A rectangle hit area is not a precise character silhouette. [X3]

## Customize characters and attach objects

Use a custom `Skin` assembled from compatible component skins for outfits; share immutable skeleton data across actors but keep each skeleton's selected skin and state independent. In 4.3, resetting slots uses `setupPoseSlots()`; avoid copying the 4.2 method name `setSlotsToSetupPose()`. See the dedicated skin reference for the complete ordering.

Use `addSlotObject(slot, container, options)` to insert a Pixi object into a slot's rendering relationship, for example a label, torch particle container, or item preview. The inspected signature supports `followAttachmentTimeline` and `followSlotColor`. Decide explicitly whether hiding a Spine attachment should also hide that Pixi object. Removing a slot object is a separate operation from destroying that object's owned resources. [X3]

WebGL and WebGPU are the full-feature rendering paths described by the adapter. Current Pixi Canvas support has limitations, including slot objects, tint black, and blend modes. Test the actual selected renderer when using fallback rendering. [X1]

For asset refreshes, distinguish three things: destroying the actor, evicting parsed `SkeletonData`, and unloading atlas textures. In 4.3, `actor.unloadFromCache()` evicts the associated parsed data cache entry; it does not destroy existing actors or unload the atlas/textures. Do not use it as a substitute for application resource ownership. [X3]

## React, Next, and other UI frameworks

React effects synchronize an external renderer with component lifetime; the development Strict Mode performs an additional setup/cleanup cycle. Design cleanup to work during partial asynchronous initialization. In Next, a client boundary still does not justify accessing `window` during module evaluation; dynamically import browser-only runtime code within the client effect when needed. [X7][X8]

The following minimal React/Next example uses the **Player** for a single portrait. It avoids introducing a second scene abstraction just to display one animation. For a Pixi game, preserve one application above the actor components instead.

```tsx
'use client';
import { useEffect, useRef, useState } from 'react';
import type { SpinePlayer } from '@esotericsoftware/spine-player';

type Props = { skeleton: string; atlas: string };
export function Portrait({ skeleton, atlas }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    let instance: SpinePlayer | undefined;
    setError('');
    void import('@esotericsoftware/spine-player').then(({ SpinePlayer }) => {
      if (cancelled || !host.current) return;
      instance = new SpinePlayer(host.current, {
        skeleton, atlas, animation: 'idle', showControls: false,
        alpha: true, preserveDrawingBuffer: false,
        error: (_player, message) => {
          if (!cancelled) setError(message);
        },
      });
    }).catch((cause: unknown) => {
      if (!cancelled) setError(String(cause));
    });
    return () => {
      cancelled = true;
      instance?.dispose();
    };
  }, [skeleton, atlas]);
  return <>
    <div ref={host} style={{ width: 320, height: 360 }} />
    {error && <p role="status">Animation unavailable: {error}</p>}
  </>;
}
```

Treat the asset URLs as lifecycle dependencies. For frequently changing action/animation props, keep a ref to the initialized actor and send commands through a separate effect or adapter rather than remounting. Store high-frequency pose data outside React state. Let the runtime own its canvas/children while React owns the containing element and sibling UI.

Apply the same ownership pattern to Vue mount/unmount, Svelte mount cleanup, or Angular destruction hooks; verify those framework APIs in their own current documentation. Do not claim an official `spine-react` package exists merely because a wrapper component can be written. For Three/R3F, use [the Three integration section](web-webgl-three-canvas.md#threejs-and-react-three-fiber).

## Sources

[X1]: https://esotericsoftware.com/spine-pixi "Official Pixi adapter guide"
[X2]: https://registry.npmjs.org/@esotericsoftware%2Fspine-pixi-v8/4.3.13 "4.3.13 package and peer dependencies"
[X3]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-pixi-v8/src/Spine.ts "Spine.ts — constructor, hooks, coordinate helpers, slot objects, bounds, cache, destroy"
[X4]: https://pixijs.com/8.x/guides/components/application "Pixi Application"
[X5]: https://pixijs.com/8.x/guides/components/assets "Pixi Assets"
[X6]: https://github.com/pixijs/pixijs/blob/v8.16.0/src/ticker/Ticker.ts "Pixi Ticker source"
[X7]: https://react.dev/reference/react/useEffect "React useEffect"
[X8]: https://nextjs.org/docs/app/api-reference/directives/use-client "Next client boundaries"
[X9]: https://github.com/pixijs/pixijs/blob/v8.16.0/src/scene/container/container-mixins/toLocalGlobalMixin.ts "Pixi current-transform coordinate conversion"
