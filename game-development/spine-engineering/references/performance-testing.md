# Performance budgets and meaningful validation

Verified 2026-12-11. Use this file for crowds, many UI elements, mobile targets, regressions, and performance claims. Numbers below are illustrative planning arithmetic, not Spine benchmarks.

## Contents

- [Measure the right work](#measure-the-right-work)
- [Design a representative benchmark](#design-a-representative-benchmark)
- [Apply optimizations in evidence order](#apply-optimizations-in-evidence-order)
- [Manage visibility and quality levels](#manage-visibility-and-quality-levels)
- [Validate behavior as well as speed](#validate-behavior-as-well-as-speed)
- [Report evidence precisely](#report-evidence-precisely)
- [Sources](#sources)

## Measure the right work

Spine's Metrics view distinguishes bones, constraints, visible vertices, vertex transforms, clipping, timelines, fill area, and drawing costs. Its historical device examples are not current capacity limits. Use it to understand rig composition, then profile the actual runtime on the target hardware. [F1]

Use this cost inventory:

| Cost | Measure | Common pressure |
|---|---|---|
| Load | Transfer, decoding, parse, upload, first visible frame | Many pages, large data, cold caches. |
| Pose | State update/apply, bones, constraints, physics | Many actors, tracks, dense keys, complicated rigs. |
| Geometry | Skinning, deforms, clipping, buffer upload | Mesh vertices × influences, clipped triangles. |
| Submission | Batches, material/page changes | Interleaved atlases/blend modes. |
| GPU | Pixel fill/overdraw and shading | Large translucent quads and high display resolution. |
| Memory | JS/native heap, decoded images, GPU resources | Per-instance copies, duplicate cache entries, leaked textures. |

An illustrative work estimate for 600 actors with 50 active bones at 60 updates/s is 1.8 million bone updates/s before constraints and vertex work. This multiplication is useful for comparisons; it does not predict milliseconds. Likewise, a large exported skin library does not mean every attachment is drawn simultaneously.

## Design a representative benchmark

Choose scenarios from the product, such as a close-up conversation, a town crowd, and an inventory grid. For each, record:

```text
Device / OS / browser or engine / renderer backend / resolution / DPR
Editor + runtime + engine exact versions
Visible actors / animated actors / poses updated per second
Rig bones, mesh vertices, weights, constraints, clipping, active tracks
Atlas page count, dimensions, format, material/blend combinations
Cold-load latency, warm p50/p95/p99 frame time, peak memory
Capture duration, warmup, sample count, competing system load
```

Test both repeated instances of one rig and the expected diversity of rigs/skins. Test transitions and equipment changes during the capture, not just idle playback. Include the intended camera scale: fill-rate costs differ greatly between 100 small characters and 100 fullscreen portraits.

Separate CPU frame time from GPU time where the platform supports it. An average FPS alone hides stalls. Run a small reproducible set of loads that brackets the product's target, then stop once the decision is supported.

## Apply optimizations in evidence order

1. Remove duplicate ticking, parsing, texture loading, and per-frame skin construction.
2. Share setup data and loaded textures while keeping actor state independent. [F2]
3. Reduce unnecessary mesh vertices/influences and clipping work while preserving the visible shape. [F1][F3]
4. Reduce page/material switches where draw order allows it.
5. Cache frequently used bone/slot/animation lookups and reuse temporary buffers. [F4]
6. Introduce distance/visibility quality policies with explicit event and physics semantics.
7. Consider engine-specific threading, baking, or crowd representations only after profiling the actual bottleneck.

Do not assume GPU rendering means bone/mesh evaluation is GPU skinning. Inspect the selected runtime's renderer and profile. Do not promise worker-thread safety for engine/GPU objects or mutable skeleton instances. Unity 4.3 threading support is a specific integration feature with its own setup, not evidence that every Spine runtime can be moved to a worker unchanged.

## Manage visibility and quality levels

Use this example policy as a design choice:

| State | Example treatment | Required decision |
|---|---|---|
| Focused character | Full visual update and physics | Highest visual fidelity. |
| Small visible character | Lower pose cadence; interpolate container motion if useful | Which actions/cues must remain timely? |
| Offscreen but simulated | Run gameplay; skip some visual work | Advance visual time or restart on return? |
| Inactive pooled actor | No ticker or callbacks | Full reset when reused. |

A skipped draw and a skipped animation update are different optimizations. If animation events play audio, account for time skipped/caught up. If physics uses accumulated time, decide whether to substep or reset on reappearance. Prevent an offscreen event backlog from causing an audio burst.

For thousands of citizens, keep logical citizens independent of fully rendered Spine actors. Assign detailed rigs to the visible/important subset and measure a cheaper far representation. Do not advertise a fixed 10,000-character capacity without a measured device/rig/frame-time envelope.

## Validate behavior as well as speed

Use a small acceptance fixture, not a test suite that merely repeats implementation details:

| Test | What it can reveal |
|---|---|
| Known example in matching Skeleton Viewer and target runtime | Data/runtime/app boundary. [F5] |
| Idle→walk→action interruption | Mixing, track ownership, queue mistakes. |
| Two actors sharing data, different outfits/tints | Shared-mutation bugs. |
| Resize, camera motion, mirror, pointer target | Coordinate/DPR mistakes. |
| Repeated mount/unmount or scene changes | Duplicate tickers and ownership leaks. |
| Pause, hidden tab, resume, teleport | Delta and physics policy errors. |
| Every required blend mode on light/dark backgrounds | PMA/import/material mismatch. |
| Shipping platform build | Importer, shader stripping, file paths, target backend. |

For screenshots, freeze the pose and camera; record skin, animation time, resolution, alpha convention, and physics warmup. Pixel diffs across different GPUs can require tolerance, but tolerate no unexplained missing attachments or wrong states.

## Report evidence precisely

Distinguish source inspection, static typechecking, headless core execution, editor export, and visual engine testing. A snippet that typechecks has not demonstrated alpha correctness. A successful JSON preflight has not exercised a renderer. Preserve a minimal repro if a problem remains and state the exact untested boundary.

Do not use the bundled inspector's counts as a performance prediction. It inventories serialized data, including attachments that may never be visible at the same time.

## Sources

[F1]: https://esotericsoftware.com/spine-metrics
[F2]: https://esotericsoftware.com/spine-runtime-architecture
[F3]: https://esotericsoftware.com/spine-clipping
[F4]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Skeleton.ts
[F5]: https://esotericsoftware.com/spine-skeleton-viewer
