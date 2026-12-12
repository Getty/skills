# Runtime skins, equipment, and attachment ownership

Verified 2026-12-11. Examples target spine-ts **4.3.13**. Read editor-skins-attachments.md for the authoring side.


Example verification: the original functions were strict-typechecked and executed against a synthetic spine-ts 4.3.13 rig. This exercises core behavior, not rendered output or an engine wrapper.

## Contents

- [Keep the names separate](#keep-the-names-separate)
- [Compose a wardrobe](#compose-a-wardrobe)
- [Change a slot deliberately](#change-a-slot-deliberately)
- [Create or replace attachment images](#create-or-replace-attachment-images)
- [Package skins without loading everything](#package-skins-without-loading-everything)
- [Sources](#sources)

## Keep the names separate

A skin resolves a `(slot index, placeholder name)` to an attachment. The placeholder can remain stable while each skin supplies a differently named/image-backed attachment. Lookup checks the active skin and then the default skin. One runtime skeleton has one active skin; combine item skins into a composite when several items must be active. [S1]

Use this example asset contract:

| Meaning | Example |
|---|---|
| Slot | `hand-front` |
| Skin placeholder | `held-item` |
| Item skin | `equipment/lantern` |
| Concrete attachment | `lantern-brass` |
| Atlas region path | `props/lantern-brass` |
| Application item ID | `item:lantern:brass` |

Persist the application item ID in saves and map it to the asset contract. Do not persist a runtime pointer or assume the display filename is the placeholder. Define a fallback for removed DLC/equipment entries.

## Compose a wardrobe

```ts
import { Skeleton, Skin } from '@esotericsoftware/spine-core';

export function equipSkins(skeleton: Skeleton, names: readonly string[]) {
  const combined = new Skin('actor-outfit');
  for (const name of names) {
    const part = skeleton.data.findSkin(name);
    if (!part) throw new Error(`Unknown skin: ${name}`);
    combined.addSkin(part);
  }
  skeleton.setSkin(combined);
  skeleton.setupPoseSlots();
  return combined;
}

// Invoke on an equipment change, before the next ordinary animation apply:
// equipSkins(skeleton, ['body/base', 'clothes/coat-blue', 'equipment/lantern']);
```

`addSkin` also incorporates skin-required bones/constraints; merging only visible attachments can miss those dependencies. Later parts can replace a colliding slot/placeholder entry, so make composition order deliberate. The composite usually references existing attachments; it does not independently clone every texture or mesh. [S2]

Set the skin, reset slots when the desired result is the new setup attachments, then allow the next animation apply to restore authored attachment keys. Apply application overrides after that. `setupPoseSlots()` also resets slot-related state/draw order, so restore per-actor tint or manual attachment choices afterward. Do not use this reset every frame. [S3][S4]

Avoid rebuilding identical composites every update. Cache by an ordered outfit key when useful. If a cached `Skin` is subsequently mutated in place, existing skeleton update caches may need rebuilding; prefer immutable cached composites and a new selection object.

## Change a slot deliberately

```ts
export function showHeldItem(skeleton: Skeleton, visible: boolean) {
  const slot = skeleton.findSlot('hand-front');
  if (!slot) throw new Error('Rig lacks hand-front');
  if (visible && !skeleton.getAttachment('hand-front', 'held-item')) {
    throw new Error('Current/default skin lacks held-item');
  }
  skeleton.setAttachment('hand-front', visible ? 'held-item' : null);
}
```

This changes the input pose. An attachment timeline or a slider can overwrite it later. Decide whether the animator, equipment controller, or a procedural effect owns that slot. For a constrained slot, inspect the applied pose after constraints to see what the renderer actually receives. [S3][S4]

For actor-specific color, prefer `slot.pose.color` or `skeleton.color` at the correct update point. Editing a shared attachment's color or UVs can affect other actors. If a change must alter attachment geometry or its texture assignment, copy the attachment using that version's facilities and put the copy in an actor-owned skin.

## Create or replace attachment images

Do not paste a 4.2 `attachment.region = ...; updateRegion()` recipe into 4.3. In 4.3 the region/mesh attachment rendering data uses `Sequence`, including one-image cases; sequences maintain region, UV, and offset data. After changing regions or relevant attachment properties, the sequence's update path must rebuild that derived data. [S5]

Use this original implementation procedure:

1. Establish the new image's pixel dimensions, trim offsets, rotation, UVs, and atlas-page ownership.
2. Select a region or mesh attachment template with suitable geometry/pivot.
3. Use the matching engine helper or matching core attachment/sequence constructors; clone shared objects first.
4. Recompute the required UV/offset data through the versioned API.
5. Add it under the intended slot/placeholder in an actor-owned skin and select it.
6. Exercise flipping, scale, deform, and cleanup before adding runtime atlas repacking.

For mesh substitution, a rectangular image with the same filename is insufficient if the UV topology or trimmed bounds differ. For linked meshes, check source slot/skin and deform/sequence inheritance explicitly. Prefer engine-supported remapping/repacking helpers when available; their texture ownership still needs to be defined.

## Package skins without loading everything

4.3 `AtlasAttachmentLoader` can allow missing atlas regions for workflows where only selected skin atlases are loaded. This option does not download the missing pages or guarantee that a newly selected skin can render. Track which regions are available and load the complete chosen outfit before exposing it. [S6]

Use a transactional equipment change: acquire pages, prepare the composite, validate attachments, apply it, then release the old pages once no other user needs them. On failure retain the previous outfit. For an inventory screen, measure whether many small item atlases or a shared inventory atlas better matches the actual simultaneous visible set.

## Sources

[S1]: https://esotericsoftware.com/spine-runtime-skins
[S2]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Skin.ts
[S3]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Skeleton.ts
[S4]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/Slot.ts
[S5]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/attachments/Sequence.ts
[S6]: https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ts/spine-core/src/AtlasAttachmentLoader.ts
