# Character parts, hybrid animation and turnarounds

Use this to plan what an artist must draw for a set of actions and views. Examples assume a Spine 4.2 or 4.3 project. Names, poses and counts are design examples. Check edition support before relying on meshes or constraints.

## Contents

- [Choose how to change a part](#choose-how-to-change-a-part)
- [Plan the artwork by action](#plan-the-artwork-by-action)
- [Build a reusable turnaround](#build-a-reusable-turnaround)
- [Share motion across characters](#share-motion-across-characters)
- [Review the result](#review-the-result)

## Choose how to change a part

Start with the difficult silhouette at the intended screen size. Mark what moves, what changes shape, what becomes visible and what crosses in depth. Use the cheapest combination that survives those poses.

| What changes | Author in Spine | Draw or supply |
|---|---|---|
| Position or angle, same silhouette | Animate the [bone](https://esotericsoftware.com/spine-bones). Use a target for a planted hand. | One complete piece with overlap at the joint. |
| A sleeve bends around an elbow | Bind a [mesh](https://esotericsoftware.com/spine-meshes) to upper and lower arm bones. Adjust weights before adding local deform keys. | A continuous sleeve with usable pixels through the bend. |
| A palm closes, a shoe turns or a mouth changes shape | Key the visible attachment in one [slot](https://esotericsoftware.com/spine-slots). Key an empty slot to hide it. | Distinct drawings registered at the same wrist, ankle or mouth anchor. |
| A brief shape change needs several drawings | Use individual attachment keys for irregular poses or a [sequence](https://esotericsoftware.com/spine-regions) for a numbered run. Keep the parent moving. | Equal-sized, consistently registered frames for a sequence. |
| Fingers wrap around a cup | Stack separate palm, cup and finger slots. Key draw order only when the relative order changes. | Separate pieces for the surfaces visible at the same time. |
| An outfit changes while the gesture stays the same | Key logical [skin placeholders](https://esotericsoftware.com/spine-skins) such as `grip-back` and supply them per outfit. | Each required hand shape for each visually different glove. |

A slot can show one attachment at a time. An attachment key switches images instantly. A pose mix alone cannot invent the intermediate drawing. If a change pops, align the pivot and outer contour, switch during a short occlusion or add a breakdown drawing. For an intentional crossfade use two slots with opposing alpha keys and check for doubled outlines. See [Keys](https://esotericsoftware.com/spine-keys) and the [Alien hybrid example](https://esotericsoftware.com/spine-examples-alien).

## Plan the artwork by action

1. Block the actual actions on a single reference canvas. For example, sketch idle, seated reach, grip, sip, turn away and return. Mark ground, wrist, handle and lip contacts. Specify which hand is anatomical right even when it becomes the far hand.
2. Keep a flattened reference and the original layered source. Paint areas exposed under hair, sleeves and limbs, round joint overlaps around their pivots and split near/far surfaces. Preserve a shared origin and record trim offsets when delivering loose PNGs. See [Esoteric's cutting guide](https://esotericsoftware.com/blog/How-to-cut-your-assets-for-animation).
3. Assemble the cut pieces at the reference pose before rigging. Overlay the result on the reference, hide each front piece and rotate through the largest bend. Flag missing pixels or inconsistent perspective for redraw. A flattened illustration can require new artwork even after perfect segmentation.
4. Record each needed variant as `action | view | bone | slot | placeholder | skin | image | anchor | drawing status`. Keep source paths separate from runtime names. Count distinct drawings after reuse. Report missing art separately from rig work and rendered frames.

**Example planning sheet.** Assume a seated character facing right. Reuse an existing side-view rig for the rest of the body.

| Piece or slot | Profile | Three-quarter | Back | Registration check |
|---|---|---|---|---|
| Head and face | Profile silhouette, near eye | New silhouette, both eyes | Back of head, facial slots empty | Neck stays connected, far eye appears deliberately |
| Hair | Back mass and near fringe | Reuse mass if it fits, shift fringe | Redraw exposed back if needed | Hairline and nape |
| Torso and sleeve | Seated torso, bent sleeve | Adjust mesh or replace torso | Back seams and collar | Shoulder and waist |
| Arm and hand | Reuse arm, swap hand pose | Test foreshortening, add palm if needed | Reorder near and far limbs | Wrist and anatomical side |
| Shoes and accessories | Side artwork | Reuse only if silhouette holds | Heels, rear straps if visible | Floor contact and asymmetry |

For a speaking portrait, start with a rest mouth, open mouth and closed lips only if visually distinct. Add rounded vowels or a sip shape when needed. Separate brows, eyelids and gaze for independent expression, blinking and focus. Reuse an eye shape only if it still fits the turned head. For a character too small for these details, put the expression in the pose.

For the profile cup action alone, if the neutral hand and face already work, budget **four** new drawings for open hand, rear grip, front fingers and cup. Reuse the cup art in the room and hand when scale and viewpoint agree. A second glove style can reuse the cup while adding its own hand art. A tiny background NPC might need only a combined hand-and-cup image if nothing must pass between them. Count each case from the supported interactions.

## Build a reusable turnaround

Treat a turnaround as an authored library of poses. A shallow look can use opposing facial controls and weighted features as in [Owl](https://esotericsoftware.com/spine-examples-owl). A turn revealing the back requires enough art for newly visible surfaces. The [multi-pose workflow](https://esotericsoftware.com/forum/d/12904-best-way-to-do-quotbackquot-and-quotfrontquot-on-the-same-character) keeps one setup pose and reuses bones across views.

1. Choose the most useful setup pose. Build stable anatomical bones and slots, then put the alternative drawings for each part in its slot. Keep independent costume choices in skins. For a face made of several slots, list all slots to hide when facing away.
2. Create `poses/turnaround` in Animate mode. For example, store front, three-quarter, profile and back at frames 0, 10, 20 and 30. At each landmark explicitly set the relevant bone transforms, visibility, attachment names and layer order. Include the return to front when testing a loop. Use these frames as pose indices. Set the timing in the playable clip.
3. Align the new view to its reference using [Preview](https://esotericsoftware.com/spine-preview). For an alternate mesh bound in a different pose, save a copy first. Use [Update bindings](https://esotericsoftware.com/spine-weights#Update-bindings) only when that pose should become the new binding reference. The operation discards previous bind positions. Recheck earlier poses.
4. Derive a playable turn by copying only the needed properties into a timed clip. Move the head, shoulders, hips and feet with deliberate offsets. Key image and order changes at silhouette crossings. A 4.3 [slider](https://esotericsoftware.com/blog/Spine-4.3-released) can sample a limited authored range for look direction. Keep it off mouth and hand keys owned by other clips.
5. For a reversible turn, test both directions just before, at and after each switch. Check both asymmetric markings and props before mirroring. When a full turn would expose unsupported art, limit the viewing range or author a direction-specific transition.

Avoid running the fully keyed pose library over live locomotion. Use it as an authoring source or sample just the intended controls. A lower track that hides the eyes can still be overridden by a blink above it. Gate face overlays by view or give a single controller responsibility for resolving view and expression.

## Share motion across characters

| Relationship | Reuse strategy | Inspect before expanding |
|---|---|---|
| Same skeleton, interchangeable appearance | Reuse clips with composed skins for body, hair, clothes and props. | Each selected skin supplies required placeholders. Check default fallbacks, sleeves and extra dependencies. |
| Same rig family, different proportions | Start from the shared controls. Calibrate grip offsets, step distance and reachable targets for each body. | Check feet, seat, cuff, handle and lips on the shortest and tallest variants. |
| Separate skeletons | [Import](https://esotericsoftware.com/spine-import) one test animation into a copy. Match names of keyed bones, slots, attachments, events and constraints. | Missing targets can drop keys with warnings. Deforms require matching vertex counts. Also check vertex correspondence, weights and setup transforms. |
| Different silhouette or joint structure | Keep the same gameplay action ID and select a body-specific clip or rig. | A matching name alone cannot ensure the same motion or contact. |

Use [Mix and Match](https://esotericsoftware.com/spine-examples-mix-and-match) to study modular outfits. Prove a second character can walk, turn, sit and grip before scaling up a shared library. Record each combination as shared, corrected, custom or unsupported.

## Review the result

- Deliver an assembled neutral pose and the hardest action at gameplay size alongside the parts list. Distinguish drawn, imported, rigged, exported and playback-tested assets.
- Check every swap at slow speed and normal speed, including the first frame after a skin change. Look for exposed joints, a wrist jump, disappearing features, mirrored text and one-frame flashes.
- Run the same turn with idle, speech, blinking and a held prop. Check if a slot restored by another track breaks the silhouette. Test the final pose after interruption as well as a complete loop.
- For a timed handoff and a check of exported attachment keys, see [Character interactions](character-interactions.md). For PSD setup, see [Art preparation](editor-art-import.md).
