# Spine Player and Web Components

Read this for website embeds, interactive showcases, and animated DOM elements. Baseline: **Spine 4.3.13**, inspected 2026-12-11. The TypeScript player example below was typechecked against that package; browser rendering and asset-specific output were not exercised.

## Contents

- [Choose the embed model](#choose-the-embed-model)
- [Mount and dispose a player](#mount-and-dispose-a-player)
- [Use callbacks at the correct phase](#use-callbacks-at-the-correct-phase)
- [Use declarative web components](#use-declarative-web-components)
- [Handle bounds, alpha, and delivery](#handle-bounds-alpha-and-delivery)
- [Sources](#sources)

## Choose the embed model

Use `spine-player` when a viewer benefits from playback, scrubbing, animation/skin selection, or debug controls. Use `spine-webcomponents` for DOM placement and declarative configuration without a built-in control panel. Web Components share a WebGL overlay across elements; the Player creates its own rendering resources. Do not equate adding one HTML tag with creating one GPU context. [P1][P2][P3]

Keep a rendered game world in one Pixi, Phaser, Three, or custom scene. Choose HTML embeds for page content rather than placing an independent Player on every game entity.

## Mount and dispose a player

Install the selected exact package and give the host a real layout size. For an ES-module application:

```ts
import { SpinePlayer } from '@esotericsoftware/spine-player';

export function mountPortrait(host: HTMLElement): () => void {
  const player = new SpinePlayer(host, {
    skeleton: '/actors/scholar/rev-3/scholar.skel',
    atlas: '/actors/scholar/rev-3/scholar.atlas',
    animation: 'idle',
    showControls: false,
    alpha: true,
    backgroundColor: '#00000000',
    preserveDrawingBuffer: false,
    error: (_player, message) => console.error(message),
  });
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    player.dispose();
  };
}
```

Provide the exported `idle` animation or change its name. In a product, send loading failures to an adjacent fallback/status element; do not replace the Player's owned children with `host.textContent` and then call `dispose()` on the damaged DOM structure. The cleanup wrapper above is deliberately idempotent; the inspected Player implementation removes its owned element during disposal. [P2]

If controls are enabled, include the matching version's `dist/spine-player.css`; with `showControls: false`, 4.3 does not require that UI stylesheet. For a plain HTML deployment, use matching pinned assets:

```html
<script src="https://unpkg.com/@esotericsoftware/spine-player@4.3.13/dist/iife/spine-player.js"></script>
<link rel="stylesheet"
  href="https://unpkg.com/@esotericsoftware/spine-player@4.3.13/dist/spine-player.css">
<div id="preview" style="width:640px;height:420px"></div>
```

Then call the IIFE namespace's `new spine.SpinePlayer(...)`. A production policy may favor self-hosting these exact files. Load the runtime once; do not append another script tag on each component render. See [React lifecycle](web-pixi-react.md#react-next-and-other-ui-frameworks) for an asynchronous mount/cleanup recipe.

### Avoid mixing Player generations

The inspected **4.3** `SpinePlayerConfig` uses `skeleton` for JSON or binary and `atlas` for the atlas URL. `atlasUrl` remains a deprecated alias. Older code examples may use `jsonUrl`/`binaryUrl`; do not assume those keys remain accepted. The 4.3 type currently declares `preserveDrawingBuffer` as required, so include it explicitly in TypeScript examples. [P2]

The public guide includes older alpha configuration text. The inspected 4.3 config has **no `premultipliedAlpha` property**. Resolve alpha handling against the installed package and atlas metadata instead of adding an ignored legacy option. Keep canvas transparency (`alpha`, background alpha) distinct from texture alpha representation. [P2][P4]

## Use callbacks at the correct phase

Use the source's frame sequence to place custom work. [P2]

| Hook | Useful work | Avoid |
|---|---|---|
| `success(player)` | Access loaded skeleton/state; install event listeners; validate named animations | Accessing these objects immediately after construction |
| `error(player, message)` | Display fallback and collect asset/version context | Hiding a parser error by swapping unrelated runtimes |
| `frame(player, delta)` | Read application input before posing | Expecting animation-keyed bone changes to survive the later apply step |
| `updateWorldTransform(player, delta)` | Perform pose adjustments and explicitly calculate world transforms | Omitting `skeleton.updateWorldTransform(Physics.update)` after replacing the default hook |
| `update(player, delta)` | Read final pose before drawing | Re-advancing animation time |
| `draw(player, delta)` | Post-render inspection/overlay coordination | Starting a second animation loop |

Use the Player's loop and `pause()`/`play()` methods. When paused or changing playback speed, the normal frame callbacks receive the scaled playback delta; loading has its own phase. Do not build gameplay authority on whether a viewer happened to render a frame. For precise gameplay events, use the dedicated runtime event reference.

For dynamic animation commands, preserve the Player instance and change its `animationState` after load. Recreating the complete viewer for every dialogue line discards its pose, downloads/cache context, and transition state unnecessarily.

## Use declarative web components

Source-checked HTML pattern; not browser-executed here:

```html
<script src="https://unpkg.com/@esotericsoftware/spine-webcomponents@4.3.13/dist/iife/spine-webcomponents.js"></script>
<div style="width:320px;height:360px" aria-hidden="true">
  <spine-skeleton
    skeleton="/actors/scholar/rev-3/scholar.skel"
    atlas="/actors/scholar/rev-3/scholar.atlas"
    animation="idle"
    fit="contain"
    offscreen="pause"
  ></spine-skeleton>
</div>
```

The `offscreen` modes are `pause`, `update`, and `pose`; select behavior deliberately when animation time must continue beyond the viewport. Fit modes and bounds affect skeleton scaling: use `fit="none"` or `fit="origin"` when owning scale directly. For interactive widgets, expose an ordinary accessible button or other DOM control rather than making an essential action available only on an animated hit region. [P3][P5]

When using the programmatic element API, await `whenReady` before consuming `skeleton`/`state`. Keep configuration changes and frame changes distinct: some attribute/property setters reinitialize data. Do not change `animation`, `skin`, or asset URLs every frame. [P5]

Treat the element's `dispose()` as final teardown; the inspected implementation disposes resources, removes it from the overlay/DOM, and forbids reconnecting that disposed widget. Ordinary DOM removal is not the same complete teardown contract. In an asynchronous framework mount, handle the pending connection/load state before disposal, and create a fresh element on the next mount. Do not destroy the shared overlay while other widgets still use it. [P5][P6]

## Handle bounds, alpha, and delivery

Use a fixed viewport when the composition should stay stable while switching between `idle`, `talk`, and `wave`. A computed animation bound can change across animations; a portrait that appears to zoom or jump may be a viewport transition rather than wrong animation data. Decide whether accessories and physics excursions must fit inside the bound. [P1][P2]

For page layouts, verify transparent background behavior against light and dark surfaces. Inspect CSS stacking, clipping, scroll containers, and overlay placement for Web Components; a shared overlay is not an ordinary independent canvas nested inside each card. Treat unusual CSS transforms as an integration test case. [P6]

Serve the atlas and all its pages together. For a CDN or bundler that renames images, use an explicit supported remapping strategy; an `atlas` URL alone cannot guess hashed page filenames. See [asset delivery](web-selection-loading.md#deliver-an-asset-set-atomically).

## Sources

[P1]: https://esotericsoftware.com/spine-player "Spine Web Player guide"
[P2]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-player/src/Player.ts "Player.ts — SpinePlayerConfig, constructor, drawFrame, dispose"
[P3]: https://esotericsoftware.com/spine-webcomponents "Spine Web Components guide"
[P4]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-webgl/src/GLTexture.ts "GLTexture.ts — texture handling"
[P5]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-webcomponents/src/SpineWebComponentSkeleton.ts "SpineWebComponentSkeleton.ts — attributesDescription, whenReady, dispose, callbacks"
[P6]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-webcomponents/src/SpineWebComponentOverlay.ts "SpineWebComponentOverlay.ts — shared rendering and ownership"
