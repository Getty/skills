# Mesh topology, weights, deformation, and linked meshes

Verified on **2026-12-11**. Meshes and weighted deformation require the appropriate editor edition. Use this reference for authoring choices; measure actual runtime cost in the target application.

## Contents

- [Choose the smallest useful representation](#choose-the-smallest-useful-representation)
- [Build topology for the intended deformation](#build-topology-for-the-intended-deformation)
- [Weight and test systematically](#weight-and-test-systematically)
- [Use deforms and linked meshes deliberately](#use-deforms-and-linked-meshes-deliberately)
- [Diagnose failures](#diagnose-failures)
- [Primary references](#primary-references)

## Choose the smallest useful representation

Use a region for a rigid image. Use a mesh when its contour or internal deformation provides a visible benefit. Spine meshes may be concave but do not contain geometric holes; transparent image areas or separate meshes can represent openings. Keep hulls from accidentally cutting opaque art. [Mesh attachments][meshes]

The official [mesh taxonomy][taxonomy] distinguishes simple, bending, and more complex depth-oriented structures. Turn that into an explicit authoring decision:

| Requirement | Proposed starting design | Add complexity only when |
|---|---|---|
| Rigid sign or weapon | Region | A tight contour materially reduces overdraw |
| Eye moving with face perspective | Simple mesh with consistent vertex weights | The eye must also deform |
| Elbow or knee | Bending mesh with joint-oriented edges | Extreme poses lose their silhouette |
| Hair strand | Small chain of cross-sections | An extra bend is visually necessary |
| Face turn | Isolated feature regions and controlled internal topology | A tested expression needs independent movement |

Do not choose a vertex count from a generic “high-quality” preset. Choose a required silhouette and control behavior, then add the geometry needed to achieve them.

## Build topology for the intended deformation

Place important image features at deliberate vertices and edges. A few edges that isolate an eyelid or elbow can matter more than a dense grid. Start minimally, exercise the mesh, and refine where deformation actually fails. This follows the official [vertex-placement guidance][placement].

**Proposed elbow exercise:**

1. Prepare straight-arm artwork with enough joint coverage.
2. Mark the shoulder, elbow, wrist, and expected inner elbow crease.
3. Create a coarse contour and one or two cross-sections around the elbow.
4. Bend to the maximum supported angle before adding detail.
5. If the upper arm collapses, inspect which triangles cross the joint; change topology before adding many intermediate keys.
6. Compare the result at intended game size, not only while zoomed in.

Inspect automatic triangulation. Manual internal edges control connections. Treat `Trace`, resetting vertices, or rebuilding topology as a structural edit; some operations remove weights and deform animation. Save a checkpoint before experimenting on an animated mesh. Linked meshes share structural changes, so inspect variants too. [Mesh attachments][meshes]

For broad corrective shaping, the [Mesh Tools view][mesh-tools] supplies soft selection and falloff. Excluding hull vertices can preserve the silhouette while adjusting interior geometry. Use this intentionally for a shallow perspective correction; it does not repair unsuitable source art.

## Weight and test systematically

Bind only bones that have a meaningful role for this mesh. Weights normalize across the influencing bones. Initial binding can calculate weights automatically; restrict later edits to selected vertices/bones where useful. Smoothing may introduce small additional influences; prune them after checking appearance. A dedicated range-of-motion animation makes repeated assessment easier. [Weights][weights]

**Proposed two-bone weight seed** — percentages are a starting experiment, not prescribed anatomy:

| Vertex band | Upper arm | Forearm |
|---|---:|---:|
| Shoulder region | 100% | 0% |
| Just above joint | 75% | 25% |
| Joint center | 50% | 50% |
| Just below joint | 25% | 75% |
| Wrist region | 0% | 100% |

Evaluate at neutral, moderate bend, and maximum bend. Pinching may need a corrective bone, changed edges, or replacement art; smoothing every vertex is not a universal fix. Keep a mesh’s purpose narrow enough that its controls remain understandable. The [weight-workflow article][workflow] demonstrates how the same topology can behave differently under different weight assignments and warns that bind pose matters.

Use `Update bindings` only after understanding which rest relationship should change. A mesh moving when rebound is evidence to inspect pose and bindings, not a reason to keep rebinding until it looks right. For an alternative artwork pose bound outside setup mode, document that choice and its intended animation state. [Weights][weights]; [weight workflows][workflow]

Use the [Metrics view][metrics] to compare vertex count, vertex transforms, and triangle count for the selected mesh. A vertex influenced by several bones needs more transform work than one influenced by a single bone. Avoid treating those counts as a device-independent FPS prediction.

## Use deforms and linked meshes deliberately

Prefer reusable bone-driven motion for repeated articulation. Reserve deform keys for corrections or changes that are awkward to describe with bones. Deform interpolation moves vertices between recorded positions; do not expect an apparent rotation of selected vertices to preserve an arc automatically. [Mesh attachments][meshes]

A linked mesh reuses its source's mesh structure and weights while allowing different image content. Its timeline-inheritance option determines whether it follows source deforms. Verify the source is exported. [Mesh attachments][meshes] Treat the guide's same-slot restriction as version-sensitive: the 4.3 loader also accepts a `source` attachment with an optional source `slot`; inspect the installed editor and pinned runtime before moving linked meshes across slots. [4.3 loader, `readAttachment`](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/SkeletonJson.ts)

**Proposed clothing choice:** link a blue shirt to a red shirt when their shape and UV arrangement genuinely match. Give a bulky winter coat its own mesh if it needs a different silhouette. “Both are torso clothing” is insufficient evidence for sharing topology.

When revising image dimensions, inspect UV behavior on a copy. Distinguish added whitespace from a deliberate artwork rescale. Recheck all linked variants and every animation using deforms before accepting the revised image.

## Diagnose failures

| Observation | Likely investigation | Smallest useful experiment |
|---|---|---|
| Joint tears | Topology, influence boundaries, art overlap | Disable unrelated constraints and bend one joint |
| Face feature stretches | Feature vertices share unwanted influences | Give that feature a controlled influence region |
| Variant deforms differently | Link relationship and timeline inheritance | Play the same test clip with each variant |
| All poses shifted after edit | Binding pose or UV/canvas change | Compare neutral geometry before/after |
| Too many transforms | Unneeded weak influences | Prune one mesh and compare visibly |
| Mesh edge jagged | Hull intersects opaque pixels | Expand contour slightly and compare |

## Primary references

[meshes]: https://esotericsoftware.com/spine-meshes
[weights]: https://esotericsoftware.com/spine-weights
[mesh-tools]: https://esotericsoftware.com/spine-mesh-tools
[taxonomy]: https://esotericsoftware.com/blog/A-taxonomy-of-meshes
[placement]: https://esotericsoftware.com/blog/Mesh-creation-tips-vertex-placement
[workflow]: https://esotericsoftware.com/blog/Mesh-weight-workflows
[metrics]: https://esotericsoftware.com/spine-metrics

Consult [Meshes][meshes] for operation semantics, [Weights][weights] for binding/pruning, [Mesh Tools][mesh-tools] for soft selection, and the three linked official articles for worked design reasoning.
