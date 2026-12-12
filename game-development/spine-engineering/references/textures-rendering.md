# Atlases, alpha, materials, and rendering correctness

Verified 2026-12-11. Use this file for visual artifacts, packing decisions, and renderer feature selection. Read the chosen integration reference for exact settings.

## Contents

- [Keep the atlas contract intact](#keep-the-atlas-contract-intact)
- [Match alpha through the pipeline](#match-alpha-through-the-pipeline)
- [Debug sampling and color](#debug-sampling-and-color)
- [Budget textures and draw calls](#budget-textures-and-draw-calls)
- [Verify feature support](#verify-feature-support)
- [Sources](#sources)

## Keep the atlas contract intact

An atlas contains page entries, each naming an image and describing its loading properties, followed by region entries. Region metadata can include packed bounds, original dimensions/trim offsets, rotation, and sequence index. The atlas is a text description, not the texture itself. A stock loader handles these details; avoid rebuilding UVs from a filename alone. [T1]

Use the official packer preset for the selected runtime and maintain these invariants:

- Upload every referenced page with matching case and path.
- Preserve region paths used by attachments; flattening directories can change them.
- Publish regenerated data, atlas, and page images together.
- Keep packing rotation/trim settings compatible with the renderer.
- Choose shared versus separate atlases by which images coexist in memory.

Packing during export can use attachment discovery or image folders. Folder-based packing can use `pack.json`; do not assume those per-folder settings are honored by every packing mode. Review the saved preset and the resulting atlas. [T2]

## Match alpha through the pipeline

Straight-alpha RGB stores the original color. Premultiplied-alpha RGB stores color multiplied by alpha. In the conventional premultiplied blend, the color contribution is already weighted; multiplying it again causes dark edges. Treat **pixel content, atlas metadata, texture upload, shader, and blend state** as one contract.

Use this diagnostic table, then verify the hypothesis with a small opaque/translucent test texture:

| Symptom | First hypotheses |
|---|---|
| Dark outline | PMA treated as straight; dark transparent-edge colors; unsuitable bleed/filtering. |
| Bright outline or glow | Straight texture treated as PMA; incorrect blending or texture upload conversion. |
| Correct opaque parts but wrong fades | Alpha premultiplication or shader/color-space mismatch. |
| Additive attachment wrong on transparent background | Blend mode, framebuffer alpha, or compositing semantics. |
| Correct in editor, wrong in engine | Import transformation, compression, shader/material, alpha convention. |

Do not “fix” the same mismatch by independently toggling both exporter and shader until the image looks acceptable on one background. Test black, white, and saturated backgrounds, translucent overlap, and fractional opacity.

4.3 web backends have added automatic handling based on atlas alpha metadata; older player options and generic advice may no longer apply. Unity's current import recommendations and Unreal's straight-alpha requirement are integration-specific. Use `web-selection-loading.md`, `integration-unity.md`, or `integration-unreal.md`, then verify the selected package's actual code. Do not prescribe PMA universally. [T3]

## Debug sampling and color

Choose filter policy by art style. For pixel art, test nearest filtering and integer placement/scale; for smooth art, test linear filtering and padding at the actual display size. Atlas padding/extrusion/bleed settings serve different purposes; avoid removing them only to reduce a few pixels. Mipmaps increase the sampling footprint and may expose neighboring regions. [T2]

Check atlas page dimensions against the target device's texture limit. Texture compression can alter edge quality and color; a correct PNG before import does not prove a compressed mobile texture is correct. Keep texture color-space and project color-space decisions coherent with the material. Change one variable at a time and preserve screenshots/parameters of the comparison.

For Canvas/browser output, distinguish CSS canvas size from drawing-buffer size. A canvas stretched by CSS can look blurry even with a correct atlas. Cap device-pixel-ratio according to the product's performance target; do not assume rendering at the maximum physical resolution is always necessary.

## Budget textures and draw calls

For an uncompressed RGBA8 page, a planning estimate is:

```text
base texture bytes = width × height × 4
2048 × 2048 = 16 MiB
4096 × 4096 = 64 MiB
full 2D mip chain ≈ base × 4/3, before driver overhead
```

These are arithmetic estimates for that format, not a measured runtime allocation. GPU compression, duplicate uploads, retained decoded images, padding, and render targets change the actual memory footprint. A small downloaded WebP/PNG does not imply small GPU memory.

An atlas is an opportunity to batch, not a guarantee of one draw call. Page switches, materials/blend modes, clipping, render order, and wrapper batching limits can split work. Do not reorder translucent slots arbitrarily to improve batching: it changes the image. [T4]

For a wardrobe, compare a shared atlas, category atlases, and runtime repacking only after measuring the visible combination and load lifetime. Repacking every outfit change has CPU/upload cost and adds texture ownership complexity. Keep the initial implementation simple enough to profile.

## Verify feature support

Test the actual backend with a capability fixture containing a region, weighted mesh, deform, clipping, tint-black if used, and all required blend modes. **Canvas** is not one uniform renderer: raw spine-canvas, Phaser Canvas, Pixi Canvas, and CanvasKit have different implementations and limitations. Use their references instead of a blanket statement that Canvas cannot render meshes.

Clipping can affect CPU geometry work. 4.3 adds inverse/convex-related improvements, but that does not make arbitrary clipping complexity free. Source implementations and target-device captures are the evidence for a particular workload. [T5]

For a custom renderer, inspect `SkeletonRendererCore` and its render-command consumers before inventing a draw loop. Respect applied draw order/slot poses, clipping boundaries, page textures, blend modes, and sequence-derived UVs. Rendering only region quads is not equivalent to supporting the exported rig. [T6]

## Sources

[T1]: https://esotericsoftware.com/spine-atlas-format
[T2]: https://esotericsoftware.com/spine-texture-packer
[T3]: https://esotericsoftware.com/blog/Spine-4.3-released
[T4]: https://esotericsoftware.com/spine-metrics
[T5]: https://esotericsoftware.com/spine-clipping
[T6]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/SkeletonRendererCore.ts
