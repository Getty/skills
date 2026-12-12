# Web runtime selection and asset delivery

Read this when selecting a browser integration, planning deployment, or diagnosing missing assets. Verification baseline: **2026-12-11**, Spine TypeScript packages **4.3.13**. Treat recommendations below as engineering choices, not vendor performance promises.

## Contents

- [Select the owner of the canvas](#select-the-owner-of-the-canvas)
- [Lock the complete compatibility tuple](#lock-the-complete-compatibility-tuple)
- [Deliver an asset set atomically](#deliver-an-asset-set-atomically)
- [Separate cache lifetime from actor lifetime](#separate-cache-lifetime-from-actor-lifetime)
- [Run an integration acceptance pass](#run-an-integration-acceptance-pass)
- [Sources](#sources)

## Select the owner of the canvas

The official `spine-ts` tree separates a renderer-independent core from rendering adapters. Use the existing application's rendering system as the starting point. [W1]

| Application need | Candidate | Read next | Decision reason |
|---|---|---|---|
| Animation showcase with playback controls | `@esotericsoftware/spine-player` | [Player and components](web-player-components.md) | Packaged viewer; little renderer plumbing |
| Several animated DOM cards without player controls | `@esotericsoftware/spine-webcomponents` | [Player and components](web-player-components.md) | Shared WebGL overlay, HTML configuration |
| Interactive 2D game, UI, dialogue actors | `@esotericsoftware/spine-pixi-v8` | [Pixi and React](web-pixi-react.md) | Reuse Pixi's scene, assets, events, and ticker |
| Existing Phaser game | `@esotericsoftware/spine-phaser-v3` or `-v4` | [Phaser](web-phaser.md) | Use the plugin for the host's major version |
| Spine character inside a Three.js scene | `@esotericsoftware/spine-threejs` | [WebGL, Three, and Canvas](web-webgl-three-canvas.md) | Skeleton becomes a scene object |
| Bespoke graphics/application loop | `@esotericsoftware/spine-webgl` | [WebGL, Three, and Canvas](web-webgl-three-canvas.md) | Explicit ownership of camera, update, and render |
| Restricted Canvas 2D target | `@esotericsoftware/spine-canvas` | [WebGL, Three, and Canvas](web-webgl-three-canvas.md) | Inspect unsupported features before choosing |
| Headless image generation, Node rendering, Skia application | `@esotericsoftware/spine-canvaskit` | [WebGL, Three, and Canvas](web-webgl-three-canvas.md) | CanvasKit/WASM renderer; distinct from Canvas 2D |
| Non-rendering animation/data processing | `@esotericsoftware/spine-core` | Runtime/core reference from `SKILL.md` | No renderer supplied |

For a React, Vue, Svelte, or Angular application, select the underlying renderer first, then integrate its lifecycle. These UI frameworks do not make a Pixi object, WebGL canvas, and Three object interchangeable. For Construct, use the dedicated engine reference linked from `SKILL.md`.

## Lock the complete compatibility tuple

Record **editor export major.minor + exact Spine runtime patch + host package version + renderer backend + asset revision**. A host version number has no relationship to Spine's version number. For example, Phaser 4.2.1 can host Spine 4.3.13 exports.

| Inspected Spine package, 4.3.13 | Declared host relationship |
|---|---|
| `spine-pixi-v8` | Peer `pixi.js: ^8.16.0` [W2] |
| `spine-phaser-v4` | Peer `phaser: ^4.2.1` [W3] |
| `spine-phaser-v3` | Peer `phaser: ^3.60.0` [W4] |
| `spine-threejs` | Peer `three: >=0.162.0 <0.185.0` [W5] |
| `spine-canvaskit` | Dependency `canvaskit-wasm: 0.39.1` [W6] |

Inspect the package actually installed rather than treating this table as a permanent compatibility guarantee. The npm registry published the listed Spine packages at 4.3.13 when checked. Use exact versions and a committed lockfile for reproducible applications; choose an update deliberately after a representative asset passes. [W7]

Example initial dependency set, not a requirement to migrate an existing project:

```sh
npm install --save-exact pixi.js@8.16.0 @esotericsoftware/spine-pixi-v8@4.3.13
```

Import core symbols from the adapter when it re-exports them. If a separate `spine-core` dependency is needed, keep it aligned with that adapter. Investigate duplicate core copies before relying on `instanceof`, attachment classes, or data shared between independently bundled modules. Do not mix a legacy community Pixi adapter and the official adapter in the same migration by renaming imports alone.

## Deliver an asset set atomically

Treat the skeleton, atlas description, and every atlas page as one versioned unit. An atlas can reference multiple pages; copying only the first PNG produces a partial success that fails when a different attachment appears. The adapter resolves atlas image names relative to the atlas URL unless an explicit remapping facility is used. [W8]

Recommended deployment layout:

```text
/assets/actors/shopkeeper/rev-27/shopkeeper.skel
/assets/actors/shopkeeper/rev-27/shopkeeper.atlas
/assets/actors/shopkeeper/rev-27/shopkeeper.png
/assets/actors/shopkeeper/rev-27/shopkeeper2.png
```

Keep the atlas's page names intact. Either copy the export directory without filename rewriting or provide the adapter's documented mapping from atlas page names to bundler-generated image URLs. Importing an `.atlas` file as a URL does not itself tell a bundler to copy its referenced PNGs.

Use a project-owned manifest to connect semantic actor IDs to immutable URLs. This is an application convention, not a Spine file format:

```json
{
  "shopkeeper": {
    "spineVersion": "4.3",
    "revision": "rev-27",
    "skeleton": "/assets/actors/shopkeeper/rev-27/shopkeeper.skel",
    "atlas": "/assets/actors/shopkeeper/rev-27/shopkeeper.atlas",
    "requiredAnimations": ["idle", "talk", "wave"]
  }
}
```

Use the JSON export when inspecting data is useful; benchmark binary for shipped assets. Serve `.skel`/`.atlas` as binary/text data, `.json` as JSON, and page images with their actual image MIME types. Reject HTML fallback responses masquerading as successful asset requests. Inspect the response body and content type when the parser reports nonsense. For cross-origin hosting, test the actual deployment origins and their CORS configuration. [W8]

Do not silently enable `allowMissingRegions` to hide a broken release. It can be intentional for a documented per-skin streaming design; then define which skins may be activated before each atlas becomes available. Otherwise, missing attachments should fail visibly during development.

## Separate cache lifetime from actor lifetime

Recommended ownership model:

| Resource | Owner | Release point |
|---|---|---|
| Downloaded skeleton, atlas, page textures | Asset cache or scene bundle | Last consumer releases the asset set |
| Skeleton instance, animation state, actor listeners | Actor/view instance | Actor leaves the scene |
| Renderer, canvas, ticker/RAF | Application or view host | Host unmounts/shuts down |
| Dialogue state, outfit ID, selected action | Game/application state | Independent of visual recreation |

Two shopkeepers may share loaded data and textures while retaining independent poses and animation tracks. Do not unload a shared atlas from one character's cleanup. Pixi's asset APIs cache repeated loads; implement an application ownership count when loading and unloading can overlap across routes or scenes. [W9]

Guard asynchronous mounting with an invalidation flag or generation number. If loading finishes after the component unmounts, discard that visual instance without touching a newer one. Keep namespaced aliases such as `shopkeeper/rev-27/atlas`; a global alias `atlas` is easy to collide with.

## Run an integration acceptance pass

Use one representative export that actually contains the project's hard features: weighted mesh, clipping, skin change, event, secondary motion, and any non-normal blend mode. Test the chosen backend, not merely a different adapter's demo.

1. Load from the production asset path and verify every page request.
2. Switch animations and skins; verify semantic names before calling APIs.
3. Resize the container, change device-pixel ratio, and test camera zoom/input alignment.
4. Hide and resume the page; define whether elapsed time pauses, catches up, or resets physics.
5. Mount and unmount repeatedly, including while loading; inspect canvas, listener, and texture ownership.
6. Measure several characters with shared assets; record update and rendering costs separately.

Do not infer a maximum character count from a demo FPS. Asset geometry, clipping, atlas switches, screen coverage, DPR, and update frequency change the workload.

## Sources

[W1]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/README.md "TypeScript runtime module inventory"
[W2]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-pixi-v8/package.json "Pixi package"
[W3]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-phaser-v4/package.json "Phaser 4 package"
[W4]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-phaser-v3/package.json "Phaser 3 package"
[W5]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-threejs/package.json "Three package"
[W6]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-canvaskit/package.json "CanvasKit package"
[W7]: https://registry.npmjs.org/@esotericsoftware%2Fspine-pixi-v8/4.3.13 "Published Pixi adapter metadata; inspect the equivalent endpoint for each selected package"
[W8]: https://github.com/EsotericSoftware/spine-runtimes/blob/31e9160ac2ba53b109f6eb6b9b73e9b66c06c712/spine-ts/spine-core/src/AssetManagerBase.ts "AssetManagerBase.loadTextureAtlas"
[W9]: https://pixijs.com/8.x/guides/components/assets "Pixi Assets"

For delivery details also inspect [Pixi asset export/delivery](https://esotericsoftware.com/spine-pixi#Asset-Management).
