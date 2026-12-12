# Phaser integration

Read this when integrating Spine into a Phaser game, migrating an older Spine plugin, or debugging input/rendering/physics interaction. Baseline: **Spine 4.3.13 + Phaser 4.2.1**, inspected 2026-12-11. The main TypeScript example was typechecked; it was not run in a browser with the fictional `vendor` assets.

## Contents

- [Select the versioned plugin](#select-the-versioned-plugin)
- [Load and animate a game object](#load-and-animate-a-game-object)
- [Select the renderer before creating the object](#select-the-renderer-before-creating-the-object)
- [Separate scene time, pose, input, and physics](#separate-scene-time-pose-input-and-physics)
- [Manage transitions and scene lifetime](#manage-transitions-and-scene-lifetime)
- [Sources](#sources)

## Select the versioned plugin

| Runtime package | Host requirement at the inspected release | Status |
|---|---|---|
| `@esotericsoftware/spine-phaser-v4` 4.3.13 | Phaser `^4.2.1` | Official maintained adapter |
| `@esotericsoftware/spine-phaser-v3` 4.3.13 | Phaser `^3.60.0` | Official maintained adapter |
| `@esotericsoftware/spine-phaser` | Legacy unversioned package | Migrate using the current guide |

The v4 adapter's renderer change begins at **Spine runtime 4.3.11**; earlier v4 versions had a different minimum host and rendering path. Do not copy a current slot-object example into an older v3/v4 build just because both expose `this.add.spine`. [F1][F2][F3]

For a reproducible 4.3 integration, one known compatible initial dependency pair is:

```sh
npm install --save-exact phaser@4.2.1 @esotericsoftware/spine-phaser-v4@4.3.13
```

Keep skeleton exports on Spine 4.3. The host's `4.2.1` is a Phaser version, not a Spine data version.

## Load and animate a game object

Install the Spine **scene plugin**, use the added loader methods in `preload`, and create the object after loading. The plugin registers the TypeScript extensions used below. [F4]

```ts
import Phaser from 'phaser';
import { SpinePlugin } from '@esotericsoftware/spine-phaser-v4';

class Market extends Phaser.Scene {
  preload() {
    this.load.spineSkeleton('vendor/data', '/actors/vendor/vendor.skel');
    this.load.spineAtlas('vendor/atlas', '/actors/vendor/vendor.atlas');
  }
  create() {
    const actor = this.add.spine(320, 420, 'vendor/data', 'vendor/atlas');
    actor.animationState.data.defaultMix = 0.15;
    actor.animationState.setAnimation(0, 'idle', true);
    actor.setInteractive();
    actor.on('pointerdown', () => {
      actor.animationState.setAnimation(0, 'wave', false);
      actor.animationState.addAnimation(0, 'idle', true, 0);
    });
  }
}

export function createMarket(parent: HTMLElement) {
  return new Phaser.Game({
    type: Phaser.WEBGL, parent, width: 640, height: 480,
    scene: [Market],
    plugins: {
      scene: [{ key: 'spine.SpinePlugin', plugin: SpinePlugin, mapping: 'spine' }],
    },
  });
}
```

Provide animations `idle` and `wave`, or replace their names after inspecting the export. For repeat clicks, choose whether to restart, ignore, or queue the action; the example intentionally restarts the wave. For Phaser 3, use the v3 package and its version-matched documentation rather than installing two adapters.

## Select the renderer before creating the object

The 4.3.13 v4 adapter selects its rendering backend per object; it cannot switch that backend afterward. [F5]

| Backend | Appropriate use | Limits to remember |
|---|---|---|
| `phaser` | Default in a WebGL game; Phaser `Mesh2D` integration | Only this backend supports the current Phaser slot-object APIs |
| `spine-webgl` | Compare with the adapter's former WebGL rendering path | No Phaser slot-object support |
| `spine-canvas` | Canvas game | No meshes, tint black, blend modes, or slot objects |

Source-checked fragment for the alternative backend:

```ts
const actor = this.add.spine(320, 420, 'vendor/data', 'vendor/atlas', {
  renderer: 'spine-webgl',
});
```

Use the default `phaser` backend first unless a specific requirement or measured regression calls for another. Exercise clipping, mixed blend modes, masks, cameras, render textures, container transforms, and any custom pipeline in the actual game. Do not assume batching across Spine and other objects is identical between backends. The repository includes targeted examples for these interactions. [F6]

For an object attached to a hand slot, use the documented `addSlotObject` API only with the supported backend. Inspect the chosen branch's options and rendering ownership so the object is not drawn once as an ordinary scene object and again as a slot child. Treat attachment visibility and slot color following as explicit choices. [F5]

## Separate scene time, pose, input, and physics

The game object participates in Phaser's update list. `preUpdate` calls `updatePose(delta)`, whose argument is **milliseconds**; internally it converts to seconds for `AnimationState` and `Skeleton`. Do not call `actor.updatePose()` again from the scene's ordinary update callback. Conversely, do not pass Phaser's millisecond delta directly to raw `AnimationState.update`, which expects seconds. [F5]

Use `beforeUpdateWorldTransforms` for procedural targets after animations have been applied. Use `afterUpdateWorldTransforms` to read final attachment/bone positions. Set base pose fields according to the 4.3 core reference, and read the resulting `appliedPose` after world evaluation. [F5]

For pointer-driven aiming:

1. Convert pointer coordinates through the **active camera** to the game world.
2. Use `gameToSkeleton` or `gameToBone` to invert the actor/container transform, including the render-origin offset.
3. Use a copy of the input point; the helpers mutate it.
4. Apply the target in the correct pose phase and test a flipped/scaled actor.

The older helper names `phaserWorldCoordinatesToSkeleton` and `phaserWorldCoordinatesToBone` remain deprecated aliases in this snapshot. Prefer the newer names in new 4.3 code. A simple subtraction of actor position is only correct under restricted transforms. [F5]

For a target whose parent is animated, ensure the coordinate conversion uses that parent's current evaluated transform. A stable root-parent target simplifies this. If an additional pose solve is necessary, use the runtime's pose-only physics mode and avoid advancing elapsed time twice.

### Keep gameplay collision explicit

Spine's visual secondary-motion constraints are different from Phaser Arcade/Matter bodies. The official Arcade example explicitly adds a body to a Spine object and configures its size/offset. Neither mesh triangles nor Spine bounding-box attachments become an Arcade collision shape automatically. [F7]

Design a stable movement collider, such as a capsule/rectangle at the feet, separately from attack/interaction hit shapes. For an attack, evaluate a named bounding-box attachment when the game's attack phase is active, then run the game's collision logic. Do not change the actor's movement collider to follow every waving arm unless that is intentional game behavior.

Use the adapter's `skeletonPhysics` support when movement of the game object should influence Spine secondary motion; verify its options in the installed source. Teleporting, respawning, and scene transitions need a deliberate reset policy rather than inheriting a large visual impulse. [F5]

## Manage transitions and scene lifetime

Use semantic action commands rather than raw animation names throughout gameplay. For example, `greetCustomer` can validate a `wave` animation, set its mix, and enqueue `idle`. Keep cooldowns, inventory changes, and authoritative hit decisions in game state; a rendering callback can be missed when an actor is suspended or culled.

Namespace cache keys by asset revision. When a scene stops, detach project-owned listeners, timers, event-bus subscriptions, and references to its actors. Destroy actor instances without evicting globally shared atlases still used by another scene. When a containing application unmounts the entire game, invoke the game's destruction API once and handle any outstanding asynchronous creation work.

For a migration, first reproduce one character in the new official plugin with the same data/atlas. Then port animation control, skins, input, bounds, and finally special rendering behavior. The former Phaser Spine plugin's object model is not a drop-in API contract for this runtime. [F1]

## Sources

[F1]: https://esotericsoftware.com/spine-phaser "Official Phaser guide and migration section"
[F2]: https://registry.npmjs.org/@esotericsoftware%2Fspine-phaser-v4/4.3.13 "Published v4 adapter metadata"
[F3]: https://registry.npmjs.org/@esotericsoftware%2Fspine-phaser-v3/4.3.13 "Published v3 adapter metadata"
[F4]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-phaser-v4/src/SpinePlugin.ts "SpinePlugin.ts — loaders, factory, lifecycle"
[F5]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-phaser-v4/src/SpineGameObject.ts "SpineGameObject.ts — options, updatePose, transforms, slots, physics"
[F6]: https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-ts/spine-phaser-v4/example "Official v4 examples"
[F7]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-phaser-v4/example/arcade-physics-example.html "Arcade Physics example"
