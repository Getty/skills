# Low-level WebGL, Three.js, Canvas 2D, and CanvasKit

Read this when owning the renderer/loop, placing Spine in a Three scene, or generating images headlessly. Baseline: **Spine 4.3.13**, inspected 2026-12-11. The complete TypeScript examples were typechecked against their named adapters. The CanvasKit still-render function also passed the headless check described below; WebGL/Three browser rendering was not exercised.

## Contents

- [Own a low-level WebGL actor](#own-a-low-level-webgl-actor)
- [Three.js and React Three Fiber](#threejs-and-react-three-fiber)
- [Distinguish Canvas 2D from CanvasKit](#distinguish-canvas-2d-from-canvaskit)
- [Render a still with CanvasKit](#render-a-still-with-canvaskit)
- [Coordinate, alpha, and lifecycle checks](#coordinate-alpha-and-lifecycle-checks)
- [Sources](#sources)

## Own a low-level WebGL actor

Use the adapter's own `AssetManager` so atlas pages receive the correct texture implementation. Keep raw skeleton/state evaluation in one place. `SceneRenderer` batches drawing and owns its rendering helpers; it does not advance your animation state for you. [G1][G2]

This example deliberately exposes `frame(deltaSeconds)` rather than starting an extra RAF loop. It assumes the caller owns the canvas and supplies a finite, nonnegative time step.

```ts
import {
  ManagedWebGLRenderingContext, SceneRenderer, AssetManager, ResizeMode,
  AtlasAttachmentLoader, SkeletonBinary, Skeleton, AnimationState,
  AnimationStateData, Physics, type TextureAtlas,
} from '@esotericsoftware/spine-webgl';

export async function loadWebGLActor(canvas: HTMLCanvasElement) {
  const context = new ManagedWebGLRenderingContext(canvas, { alpha: true });
  const renderer = new SceneRenderer(canvas, context);
  const assets = new AssetManager(context, '/actors/guard/rev-2/');
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    renderer.dispose();
    assets.dispose();
    context.dispose();
  };
  try {
    assets.loadBinary('guard.skel');
    assets.loadTextureAtlas('guard.atlas');
    await assets.loadAll();
    const atlas = assets.require('guard.atlas') as TextureAtlas;
    const reader = new SkeletonBinary(new AtlasAttachmentLoader(atlas));
    const data = reader.readSkeletonData(assets.require('guard.skel') as Uint8Array);
    const skeleton = new Skeleton(data);
    const state = new AnimationState(new AnimationStateData(data));
    state.setAnimation(0, 'idle', true);
    renderer.camera.position.y = 200;
    return {
      skeleton, state, dispose,
      frame(deltaSeconds: number) {
        if (disposed) return;
        state.update(deltaSeconds);
        state.apply(skeleton);
        skeleton.update(deltaSeconds);
        skeleton.updateWorldTransform(Physics.update);
        renderer.camera.setViewport(640, 480);
        renderer.resize(ResizeMode.Fit);
        const gl = context.gl;
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        renderer.begin();
        renderer.drawSkeleton(skeleton);
        renderer.end();
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
```

Adapt the camera and semantic animation name to the real export. `loadAll()` settles after outstanding loads complete and rejects reported failures; it uses browser RAF internally in this snapshot. Prefer the CanvasKit loading functions for Node rather than transplanting browser loader assumptions into a headless process. [G2]

For JSON, load JSON/text and use `SkeletonJson` with the same atlas attachment loader; do not feed a JSON string into `SkeletonBinary`. Apply reader scale while parsing, and record the scale as part of the parsed-data cache identity.

For the caller's loop, convert RAF timestamp differences from milliseconds to seconds. Choose a pause/resume policy: freeze, fixed-step catch-up, or cap visual delta and reset secondary motion. A hard delta cap intentionally discards elapsed visual time; it is not a deterministic simulation clock. Stop scheduling frames before disposal, and handle a load resolving after its view has been invalidated.

The inspected `SceneRenderer.resize` already accounts for device-pixel ratio and renderbuffer limits. Do not separately multiply its canvas size by DPR every frame. Keep CSS layout size, drawing-buffer size, world camera size, and pointer coordinates distinct. [G1]

## Three.js and React Three Fiber

The 4.3.13 `spine-threejs` package declares `three >=0.162.0 <0.185.0`. Use its **own** `AssetManager` and texture adapter when producing `SkeletonData`. A skeleton parsed using WebGL texture objects is not automatically suitable for a Three renderer. [G3][G4]

Typechecked against Three **0.162.0**; this helper receives already loaded data from the Three adapter:

```ts
import { Scene } from 'three';
import { SkeletonMesh, type SkeletonData } from '@esotericsoftware/spine-threejs';

export function attachSpine(scene: Scene, data: SkeletonData) {
  const actor = new SkeletonMesh({ skeletonData: data });
  actor.state.setAnimation(0, 'idle', true);
  scene.add(actor);
  return {
    actor,
    update: (deltaSeconds: number) => actor.update(deltaSeconds),
    dispose() {
      scene.remove(actor);
      actor.state.clearListeners();
      actor.dispose();
      // The shared data/texture owner remains responsible for its resources.
    },
  };
}
```

`SkeletonMesh.update(seconds)` already advances state, applies animation, updates skeleton time/world transforms, and rebuilds geometry. Do not also run the raw WebGL update sequence for the same actor. Its `dispose()` releases its mesh batches; shared atlas/texture ownership remains a separate concern. [G5]

Use `new SkeletonMesh({ skeletonData, ... })`, not a deprecated positional constructor copied from older examples. Inspect `materialFactory`, `twoColorTint`, and current material hooks before changing lighting or shaders. Test transparent ordering, negative scale, depth, camera projection, and shadows against the official examples. Spine remains a planar skeletal asset placed in a 3D scene; the adapter does not generate a volumetric 3D character from cutout artwork. [G5][G6]

For React Three Fiber, reuse the scene's renderer and one `useFrame` callback to call `actor.update(delta)`; R3F's delta is seconds. Mount the actor as a retained object and release its owned resources on unmount. Avoid a second RAF loop and React state updates for every bone/frame. Use the official Spine R3F example as a version-specific implementation reference, not as evidence of a separate official `spine-react` runtime. [G6][G7]

For demand rendering, arrange invalidation while animation is active; a nonzero animation state alone does not force the host to render. Check the R3F disposal rules for retained primitives and explicitly manage atlas resources shared by multiple actors.

## Distinguish Canvas 2D from CanvasKit

| Path | Actual rendering mechanism | Integration consequence |
|---|---|---|
| `spine-canvas` | Browser `CanvasRenderingContext2D` | Inspect region versus triangle path and tint/mesh behavior |
| Pixi Canvas adapter | Pixi's Canvas backend plus its Spine integration | Follow that adapter's own feature restrictions |
| Phaser Canvas backend | Phaser scene plus `spine-canvas` backend policy | Current wrapper documents no meshes/tint black/blend modes/slot objects |
| `spine-canvaskit` | CanvasKit/Skia WASM, browser or Node | Separate WASM initialization, native resources, and alpha behavior |

Do not collapse these into one generic “Canvas supports/doesn't support Spine” claim. The inspected low-level `spine-canvas` renderer defaults `triangleRendering` to `false` and draws region images. Its triangle path uses the core renderer's geometry and clipping, and its source maps normal/additive/multiply/screen to Canvas compositing operations. This is different from promising that every wrapper exposes those features. Evaluate RGB tint, tint black, clipping edges, seams, blend results, and weighted geometry against a representative asset. [G8]

CanvasKit supports the Spine feature set described by its guide except two-color tinting. Export **straight-alpha** atlas images for CanvasKit: it applies premultiplication while loading, so a PMA export can be multiplied again. The package pins `canvaskit-wasm` 0.39.1 at this baseline. [G9][G10]

## Render a still with CanvasKit

Initialize CanvasKit in the host, including the correct WASM URL resolution for the bundler. Inject a file reader so the same loader can use browser fetch or Node filesystem reads. The example uses an existing `idle` animation and a fixed composition; adapt size, position, and scale to the asset. [G10]

```ts
import type { CanvasKit } from 'canvaskit-wasm';
import {
  loadTextureAtlas, loadSkeletonData, SkeletonDrawable, SkeletonRenderer,
} from '@esotericsoftware/spine-canvaskit';

export async function renderStill(
  ck: CanvasKit, skeletonPath: string, atlasPath: string,
  readFile: (path: string) => Promise<ArrayBuffer>,
): Promise<Uint8Array> {
  const atlas = await loadTextureAtlas(ck, atlasPath, readFile);
  try {
    const data = await loadSkeletonData(skeletonPath, atlas, readFile);
    const drawable = new SkeletonDrawable(data);
    drawable.animationState.setAnimation(0, 'idle', true);
    drawable.skeleton.x = 320;
    drawable.skeleton.y = 440;
    drawable.skeleton.scaleX = drawable.skeleton.scaleY = 0.6;
    const surface = ck.MakeSurface(640, 480);
    if (!surface) throw new Error('CanvasKit surface unavailable');
    try {
      surface.getCanvas().clear(ck.TRANSPARENT);
      drawable.update(0);
      new SkeletonRenderer(ck).render(surface.getCanvas(), drawable);
      surface.flush();
      const image = surface.makeImageSnapshot();
      try {
        const png = image.encodeToBytes();
        if (!png) throw new Error('PNG encoding failed');
        return png;
      } finally { image.delete(); }
    } finally { surface.delete(); }
  } finally { atlas.dispose(); }
}
```

Verification: executed this function with Node 24.24.0, CanvasKit 0.39.1, and the official 4.3 Spineboy binary/straight-alpha atlas at the source snapshot linked below. It produced a 640 × 480 PNG with transparent background and a visible upright character; the image was inspected. This checks one asset and one pose, not every renderer feature or animation path.

Browser reader example: `fetch(path)`, reject non-OK responses, then `response.arrayBuffer()`. For a Node `Buffer`, return a correctly bounded slice of its backing `ArrayBuffer` or use the loader's broader binary-data type; a pooled Buffer's entire `.buffer` can contain unrelated bytes.

For animation frames, reuse the loaded data, drawable, renderer, and surface; advance with a fixed step and encode snapshots. Recreating everything per frame adds avoidable work. Simulate physics sequentially from a defined initial state when sampling later times; jumping only an animation track time does not reproduce physics history. See the official headless example for the APNG pipeline. [G11]

## Coordinate, alpha, and lifecycle checks

- Select one coordinate convention. Some adapters set the shared core's `Skeleton.yDown` static flag at import; CanvasKit and Pixi do so in this snapshot. Avoid importing several adapters into one shared-core experiment and assuming each retains independent axis state. Inspect the active adapter before manually flipping Y. [G10][G12]
- Keep alpha policy tied to the adapter and atlas export, not to the canvas's clear color.
- Keep atlas resources alive until all meshes/drawables using them are finished.
- Exercise context loss, navigation during load, hidden-tab resume, container resizing, and cleanup in the actual browser integration.
- For headless output, dispose CanvasKit objects that allocate native/WASM resources; JavaScript garbage collection alone is not the ownership policy shown above.

## Sources

[G1]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-webgl/src/SceneRenderer.ts "SceneRenderer.ts — camera, resize, batching, disposal"
[G2]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-core/src/AssetManagerBase.ts "AssetManagerBase.ts — loaders, loadAll, cache/disposal"
[G3]: https://registry.npmjs.org/@esotericsoftware%2Fspine-threejs/4.3.13 "Three adapter package"
[G4]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-threejs/src/AssetManager.ts "Three AssetManager.ts"
[G5]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-threejs/src/SkeletonMesh.ts "SkeletonMesh.ts — constructor, update, materials, dispose"
[G6]: https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-ts/spine-threejs/example "Three examples, including react-three-fiber"
[G7]: https://r3f.docs.pmnd.rs/api/hooks "React Three Fiber hooks"
[G8]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-canvas/src/SkeletonRenderer.ts "Canvas SkeletonRenderer.ts — drawImages/drawTriangles"
[G9]: https://esotericsoftware.com/spine-canvaskit "CanvasKit guide"
[G10]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-canvaskit/src/index.ts "CanvasKit source: loaders, textures, drawable, renderer, Y axis"

Inspect the matching [CanvasKit adapter package](https://registry.npmjs.org/@esotericsoftware%2Fspine-canvaskit/4.3.13) for published dependencies.
[G11]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-canvaskit/example/headless.js "Official CanvasKit headless example"
[G12]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-pixi-v8/src/Spine.ts "Pixi Spine.ts"
