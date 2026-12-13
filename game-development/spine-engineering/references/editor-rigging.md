# Rig architecture and controlled 2.5D motion

Verified on **2026-12-11**. Apply to a pinned Spine editor family. Keep proposed naming and rig layouts project-specific; they are design examples, not required Spine conventions.

## Contents

- [Separate the rig concepts](#separate-the-rig-concepts)
- [Build a rig around required actions](#build-a-rig-around-required-actions)
- [Control transforms deliberately](#control-transforms-deliberately)
- [Author bounded 2.5D motion](#author-bounded-25d-motion)
- [Prepare a usable rig handoff](#prepare-a-usable-rig-handoff)
- [Primary references](#primary-references)

## Separate the rig concepts

| Concept | Meaning | Consequence for rig design |
|---|---|---|
| Skeleton | An animatable object with its own bones, attachments, and animation data | A project may contain more than one |
| Bone | Transform in a hierarchy rooted at one root bone | Parent transformations propagate according to inheritance |
| Slot | Attachment container associated with a bone | Its active attachment and place in draw order are separate concerns |
| Attachment | Image or nonvisual geometry/point associated with a slot | Choose by purpose; do not make every item a mesh |

Sources: [Skeletons][skeletons], [Bones][bones], [Slots][slots], [Attachments][attachments].

Do not expect a bone hierarchy to solve layering. The draw order is a slot list, allowing art on one bone to appear on both sides of another bone’s art. A slot shows at most one attachment at once. For simultaneous hand and weapon images, use separate slots; for mutually exclusive hand poses, use alternatives in one slot. [Slots][slots]

Treat setup pose work as structural work. Make animation experiments in animate mode; keep saved checkpoints before changing rest geometry underneath finished clips. This is a recommended production boundary, not a claim that all setup edits are destructive.

## Build a rig around required actions

For multiple views or new hand shapes, plan [which drawings to reuse or replace](character-turnarounds.md). For contact across several tracks, follow the [timed cup example](character-interactions.md).

Start with three acceptance actions, for example “walk, talk while seated, hand an object to another character.” Build only the controls necessary to make these readable. This proposed side-view rig illustrates separation of controls and deforming parts:

| Bone | Parent | Intended responsibility |
|---|---|---|
| `root` | None | Asset placement convention |
| `body` | `root` | Whole-body pose offset |
| `pelvis` | `body` | Hip movement |
| `chest` | `pelvis` | Upper-body pose |
| `head` | `chest` | Head orientation |
| `arm-upper-front` | `chest` | Upper-arm transform |
| `arm-lower-front` | `arm-upper-front` | Forearm transform |
| `hand-front` | `arm-lower-front` | Hand/held-prop anchor |
| `hand-target-front` | `root` | Optional hand control outside its constrained chain |
| `look-control` | `head` | Bounded local look input |

Keep interface bones stable once game code uses them. Reserve names for effect anchors and hit regions before animation begins. Avoid exposing every internal corrective bone as a gameplay API.

**Prop handoff recipe:** create a prop-control bone and a clear visual attachment contract. First animate reaching and grasping. Then choose whether the prop remains inside the character skeleton or becomes an independent scene object at a defined transfer instant. Use a transform constraint only for the pose relationship it actually provides; scene ownership and inventory changes remain application logic. Test the transfer in both directions with the two characters at unequal scale.

## Control transforms deliberately

Bones offer translation, rotation, scale, and shear. Check inheritance when nonuniform scale, reflection, or constrained limbs behave unexpectedly. Zero-length bones can be useful controls, but length is meaningful for features such as IK and weighting; physics also imposes length requirements for certain properties. [Bones][bones]; [physics warning reference](https://esotericsoftware.com/spine-physics-constraints#Warnings).

Use numeric transforms and a documented coordinate convention for important controls. Know whether the tool is editing local, parent, or world axes. Compensation can preserve children or attachments while changing a parent, which is useful when adjusting the rig; inspect the relevant toggles before moving pivots. Selection groups and distinct colors/icons can make animator controls easier to operate. [Tools][tools]

Prefer explicit decisions to blanket rules:

| Requirement | Proposed choice | Test |
|---|---|---|
| Planted foot while hips move | Two-bone IK with independent target | Crouch and stand without foot drift |
| Loose arm swing | FK or low IK influence | Clean arc through the full swing |
| Rigid badge on clothing | Region attached to appropriate bone | No unintended stretch |
| Face-follow control | A bounded local control | Extremes do not detach eyes from face |
| Whole-character reflection | One agreed root/container operation | Constraints, props, and hit geometry still agree |

Treat the 4.3 transform-constraint redesign separately from older tutorials. Current 4.3 supports cross-property mappings and separate source/constrained coordinate-space choices. Do not copy legacy `Local`/`Relative` panels into a 4.3 implementation without checking the actual UI. [4.3 release][release]

## Author bounded 2.5D motion

Spine’s faux-depth examples combine layered images, weighted meshes, controls, and animation. They provide useful authored perspective effects; choose a supported viewing envelope instead of promising arbitrary camera rotation. The official [Owl example][owl] demonstrates opposing front/back controls and differing feature influence, and is a good starting study.

**Proposed portrait recipe:**

1. Approve center, left, and right artwork poses at the intended screen size.
2. Add one horizontal control; establish a neutral value and artist-approved extrema.
3. Move front features more than the head silhouette; inspect ears, nose, and far eye separately.
4. Use replacement art where the silhouette changes too far for convincing deformation.
5. Add vertical look only after horizontal motion is stable.
6. Test all four corners of the combined horizontal/vertical range; one-axis success does not prove combined success.

For 4.3, a slider can select a pose from an authored animation. The [Diamond example][diamond] demonstrates this approach for controlled faux rotation. Use it when the rig needs an artist-authored mapping from a compact control to many properties; keep the map bounded and inspect draw-order transitions.

## Prepare a usable rig handoff

Provide control names, intended ranges, neutral pose, approved facing directions, expected scale, and a stress-test animation. Include a pose matrix: arm above head, maximum crouch, torso twist, seated, and combined face extrema. Add only applicable cases.

A good handoff explains what can be changed safely: “coat colors may change without reweighting,” “arm lengths require review,” or “this head supports a shallow turn.” Do not present an untested deformation range as a guaranteed capability.

## Primary references

[skeletons]: https://esotericsoftware.com/spine-skeletons
[bones]: https://esotericsoftware.com/spine-bones
[slots]: https://esotericsoftware.com/spine-slots
[attachments]: https://esotericsoftware.com/spine-attachments
[tools]: https://esotericsoftware.com/spine-tools
[release]: https://esotericsoftware.com/blog/Spine-4.3-released
[owl]: https://esotericsoftware.com/spine-examples-owl
[diamond]: https://esotericsoftware.com/spine-examples-diamond

Use [Skeletons][skeletons], [Bones][bones], [Slots][slots], and [Tools][tools] for basic mechanics; study [Owl][owl] and [Diamond][diamond] for worked rig designs.
