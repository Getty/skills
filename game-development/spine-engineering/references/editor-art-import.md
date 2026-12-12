# Art preparation, PSD import, and safe revisions

Verified against official documentation on **2026-12-11**. Use this for source artwork and editor import. Treat the recipes as proposed production conventions; inspect the installed editor before applying options to an existing project.

## Contents

- [Choose the deliverable](#choose-the-deliverable)
- [Design the artwork contract](#design-the-artwork-contract)
- [Import a small representative PSD](#import-a-small-representative-psd)
- [Revise artwork without losing rigging](#revise-artwork-without-losing-rigging)
- [Handoff and diagnosis](#handoff-and-diagnosis)
- [Primary references](#primary-references)

## Choose the deliverable

Distinguish editable source artwork, the `.spine` project, runtime exports, and rendered images/video. Keep the layered artwork and project as authoring sources. Importing runtime JSON/binary is supported, but do not assume that a runtime export reconstructs every authoring detail: inspect its nonessential-data settings and retain the original project. [Import][import]

Spine uses individual image files during authoring. Its Images path may be relative to the project; the editor watches this folder for changes. Art exported by PSD import can preserve placement, whereas manually dragging disconnected images requires positioning them. [Images][images]

**Recommended decision:** for a game character, establish one reproducible source-to-project route before making the complete animation set. For a one-off sticker, concentrate on the final crop and loop seam first; runtime metadata need not drive the art design.

## Design the artwork contract

Use this proposed planning table before cutting a painted character apart:

| Part | Authoring choice | Acceptance check |
|---|---|---|
| Shoulder and elbow | Draw overlap beneath adjacent parts | No exposed hole at the largest intended bend |
| Hair behind the body | Separate from foreground hair | Can cross the torso without changing all hair together |
| Hand poses | Separate neutral, grip, and gesture images | Wrist pivot stays visually consistent |
| Face | Separate features only where independent motion is needed | Eyes and mouth remain readable at game size |
| Clothing variant | Agree on shared silhouette or separate mesh needs | Variant survives the same test poses |
| Prop | Reserve grip, origin, and effect positions | The engine can attach and detach it predictably |

Choose a standing reference pose, ground contact, expected facing direction, intended screen height, and maximum camera zoom. Agree whether locomotion is in-place or contains authored displacement. Record these choices; there is no universal Spine pixel-to-world conversion appropriate to every engine.

Keep pivot locations deliberate. A trimmed image boundary is an image-storage detail; it is not a suitable joint-design rule. Prefer a small three-pose sheet over “make everything flexible”: for example, neutral, arm raised, and seated. Ask the artist to supply missing surfaces revealed by those poses.

## Import a small representative PSD

The built-in importer accepts PSDs produced by Photoshop and other PSD-writing applications. It extracts images and can create structure from layer/group tags. Origins can be specified by the first horizontal/vertical guides or an `[origin]` layer. Options include scale, padding, trimming, and hidden-layer handling. Read the importer’s limitations for the actual source application and effects. [Import PSD][psd]

Use these supported tags as a small starting vocabulary; validate their result in the tree rather than extrapolating from a complex PSD hierarchy:

| Example name | Purpose |
|---|---|
| `head [bone]` on a group | Create a grouping bone |
| `mouth [slot]` on a group | Put alternative mouth images in one slot |
| `winter [skin]` on a group | Create skin-associated attachments |
| `shading [merge]` on a group | Output the group as one image |
| `reference [ignore]` | Exclude authoring-only content |
| `ground [origin]` on a layer | Set the import origin without outputting that layer |

Tag grammar and scope: [official tag reference][psd]. Do not combine many automatic naming rules in the first import.

**Example verification exercise:** import a torso, two arms, and three mouth poses. Confirm the face’s position against the torso, select each mouth, save, reopen, and check relative image paths. Only then add outfits or linked meshes. This exposes origin, cropping, and naming errors before they spread to dozens of assets.

## Revise artwork without losing rigging

Treat three changes differently:

1. **Pixels changed; dimensions and placement unchanged.** Refresh the existing art and inspect the same test poses.
2. **Canvas size, trim, or origin changed.** Work in a duplicate project; compare attachment placement and mesh UVs explicitly.
3. **Skeleton/slot/attachment structure changed.** Inspect import matching and warnings before adopting the change; never use repeated import as an unexplained “repair” button.

Animation import matches names for keyed objects. Deform animation additionally requires matching mesh vertex counts. Missing keyed targets can cause keys to be omitted with warnings. Use this as a concrete revision boundary: freeze public names before dividing animation work across people. [Import][import]

For collaboration, assign ownership of rig structure separately from animation clips. Proposed review record:

```text
source revision: townsperson-art-07
project revision: townsperson-rig-03
changed: coat pixels; no dimensions, origins, or names changed
reviewed poses: idle, reach, seated, left/right turn limits
remaining issue: cuff overlap at maximum reach
```

Keep this record in the project’s existing asset process, not in every exported filename.

## Handoff and diagnosis

| Symptom | Inspect first | Useful evidence |
|---|---|---|
| All art shifted together | Origin and import scale | Two matching source landmarks |
| Only one piece shifted | Its trim/canvas and attachment transform | Old/new pixel dimensions |
| Newly edited images absent | Images path and exact filename case | Relative path from project |
| Alternative images simultaneously visible | Slot structure | Slots containing the alternatives |
| Reimport changes the rig | Import mode and matching names | Import warnings and a project diff record |
| PSD looks different after import | Unsupported effects/compositing assumptions | A flattened reference render |

Deliver the source, project, images, and a short naming/pose contract. Leave final atlas generation and runtime import to the export/integration workflow.

## Primary references

- [Images and image lookup][images]
- [Built-in PSD importer, tags, and limitations][psd]
- [Project, animation, and data import][import]
- [Official image-editor scripts](https://github.com/EsotericSoftware/spine-scripts) — alternative pipeline; verify its tool-specific requirements before choosing it.

[images]: https://esotericsoftware.com/spine-images
[psd]: https://esotericsoftware.com/spine-import-psd
[import]: https://esotericsoftware.com/spine-import
