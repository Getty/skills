# Skins, attachment contracts, variants, and interaction geometry

Verified on **2026-12-11**. Use for editor authoring and asset contracts. Refer to the selected runtime’s skin/attachment API before implementing dynamic composition.

## Contents

- [Separate appearance from topology](#separate-appearance-from-topology)
- [Design a modular character](#design-a-modular-character)
- [Choose attachment types deliberately](#choose-attachment-types-deliberately)
- [Avoid variant and clipping traps](#avoid-variant-and-clipping-traps)
- [Build a useful compatibility matrix](#build-a-useful-compatibility-matrix)
- [Primary references](#primary-references)

## Separate appearance from topology

A skin resolves logical skin placeholders to attachments and can include skin-specific bones/constraints. Animation keys can address the placeholder rather than one outfit’s image. Name placeholders for their role, such as `torso`, rather than the current variant’s color. A skin is not the same concept as vertex weighting. [Skins][skins]

Treat the following as separate identifiers in the asset contract:

| Identifier | Proposed example | Responsibility |
|---|---|---|
| Slot | `hand-front` | Display position in the skeleton’s draw order |
| Placeholder | `hand/grip` | Logical attachment selected by animation |
| Skin | `gloves/leather` | Variant contributing appropriate attachment |
| Image path | `gloves/leather/grip` | Artwork/atlas lookup |
| Bone | `hand-front-control` | Transform relationship |

Do not assume those strings must be equal. Deliberate separation allows image reorganizations without silently redefining animation semantics.

## Design a modular character

The official [Mix-and-match example][mix] uses individual skins for equipment/body options and demonstrates skin-specific controls. Use the example as a study of dependencies, not as a requirement to reproduce its full rig.

**Proposed townsperson recipe:**

1. Establish neutral placeholders for torso, head, hair, hands, shoes, and optional prop.
2. Finish one base character and one locomotion/gesture test set.
3. Add a second torso appearance that preserves the existing proportions.
4. Add an accessory requiring extra bones, such as a hanging bag.
5. Add a proportion-changing variant only after the simple replacements work.

Keep categories meaningful to runtime selection: `body/slim`, `hair/short-brown`, `coat/rain`, `bag/satchel`. These are illustrative names. Decide category conflicts in application data; do not rely on accidental editor selection order to define equipment rules.

In the Skins view, only one skin is active for editing, while pinned skins can be visible together. Ordering matters when several skins provide the same placeholder. Record the intended precedence and reproduce it in runtime composition. [Skins view][skins-view]

Skin dependencies need validation: active attachments must have the bones they require, and constraints must be present in suitable skins. Resolve editor warnings before export. A skin’s editor display color is organizational metadata, not a runtime tint. [Skins][skins]

**Proposed dependency check:** equip the satchel alone with the minimum base skin, rotate the torso, remove the satchel, then re-equip it. Test each operation from both idle and walk. This catches assumptions that the asset only works after another preview combination has activated helper controls.

## Choose attachment types deliberately

| Type | Appropriate use | Avoid assuming |
|---|---|---|
| Region | Rigid image or frame sequence | It deforms like a weighted mesh |
| Mesh | Textured deformable shape | Every variant can share its topology |
| Bounding box | Authored polygon for application queries | A collider automatically exists in the engine |
| Clipping | Restrict rendering over a slot range | It changes gameplay hit geometry |
| Path | Bézier geometry for bone placement | It is a navigation or transport system |
| Point | Position/orientation marker | Its own transform can be animated independently |

Type definitions: [Attachments][attachments], [Regions][regions], [Bounding boxes][bounds], [Clipping][clipping], [Paths][paths], [Points][points].

A region's own transform is not keyed; animate its bone. For frame-by-frame inserts, a region sequence uses equally sized, numerically named images and a path prefix. **Proposed sparkle insert:** prepare `fx/spark01.png` through `fx/spark04.png`, use `fx/spark` as the image path, configure matching numbering, and key sequence playback. Check the first/last frame and whether an empty frame or explicit attachment hide should end the effect. Do not mix differently trimmed frame dimensions and assume the image will stay registered. [Regions][regions]

A Spine bounding box can be an arbitrary polygon rather than an axis-aligned rectangle. It can be weighted or deformed. Define whether a named polygon means selection area, hurt area, interaction reach, or a proposed physics shape; the consumer decides how to use it. [Bounding boxes][bounds]

Point attachments work well for skin-dependent effect positions, for example different muzzle locations on different weapons. Animate the containing bone when the point should move; point position/rotation themselves are not keyed. [Points][points]

**Proposed conversation interaction:** author `interaction/face` as a selection polygon, `speech-origin` as a point, and `prop-grip` as another marker. The application can choose which to consume. Keep speech-bubble placement independent of the visible mouth shape so facial animation does not unintentionally shake the UI.

## Avoid variant and clipping traps

Use linked meshes only when variants share the required geometry/UV organization. Review variants after modifying the source mesh. If a wide coat needs a different silhouette, prefer its own mesh over forcing it into a shirt’s topology. See [Meshes][meshes] for exact linkage rules.

Clipping starts at its attachment’s slot and extends through the configured end slot, inclusive. Confirm the resulting range whenever draw order changes. Keep the polygon simple and clip only necessary attachments; complex or extensive clipping can be expensive. [Clipping][clipping]

Keep clip polygons free of self-intersection. Multiple active clipping attachments must not cover overlapping slot ranges; do not model nested arbitrary masks by overlapping Spine clips. [Clipping][clipping]

**Proposed eye-window recipe:** place a small mask before the eye contents in draw order, set an explicit final eye slot, then play blink and head-turn clips. Check that the hair, eyebrows, or opposite eye do not unexpectedly enter the clipping span. Test the extreme face pose where the polygon is most distorted.

Use attachment visibility changes when an image should disappear. Fading a slot to zero alpha is useful for a transition but need not remove its rendering work. Slot color is keyable; attachment color is a separate setup property. [Slots][slots]

## Build a useful compatibility matrix

Avoid claiming the entire combinatorial character space is tested. Cover representative conflicts:

| Case | Example | Verify |
|---|---|---|
| Overlapping category | Two coats | Defined winner or rejected combination |
| Extra controls | Bag plus long coat | Required bones/constraints and art overlap |
| Extreme proportion | Short torso plus long arms | Reach and joint behavior |
| Missing optional item | No weapon | Correct empty-hand pose and event behavior |
| Switching while animated | Hat removed during gesture | No stale attachment or hidden dependency |
| Large visual variant | Tall hair or large bag | Bounds, selection, clipping, and framing |

Deliver supported combinations, category precedence, known exclusions, and stable placeholder/event names. Measure atlas and runtime costs separately from visual correctness.

## Primary references

[skins]: https://esotericsoftware.com/spine-skins
[skins-view]: https://esotericsoftware.com/spine-skins-view
[mix]: https://esotericsoftware.com/spine-examples-mix-and-match
[attachments]: https://esotericsoftware.com/spine-attachments
[regions]: https://esotericsoftware.com/spine-regions
[bounds]: https://esotericsoftware.com/spine-bounding-boxes
[clipping]: https://esotericsoftware.com/spine-clipping
[paths]: https://esotericsoftware.com/spine-paths
[points]: https://esotericsoftware.com/spine-points
[meshes]: https://esotericsoftware.com/spine-meshes
[slots]: https://esotericsoftware.com/spine-slots

Use [Skins][skins] and [Skins view][skins-view] for composition semantics; open the attachment-specific source for the geometry being authored.
