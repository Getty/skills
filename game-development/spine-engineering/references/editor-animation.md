# Animation authoring, timing, layering, and events

Verified on **2026-12-11**. Use this for creating and checking clips in the editor. Runtime queuing, track lifetime, and listener code belong to the runtime references.

## Contents

- [Define a clip contract](#define-a-clip-contract)
- [Block and refine motion](#block-and-refine-motion)
- [Separate clocks and interpolation](#separate-clocks-and-interpolation)
- [Author clips that combine cleanly](#author-clips-that-combine-cleanly)
- [Plan events and audiovisual timing](#plan-events-and-audiovisual-timing)
- [Validate and hand off](#validate-and-hand-off)
- [Primary references](#primary-references)

## Define a clip contract

Before setting keys, write the intended visible action, duration range, looping behavior, affected properties, and interruption policy. These are recommended production decisions, not default Spine settings.

| Proposed clip | Purpose | Properties it should own | Important check |
|---|---|---|---|
| `locomotion/walk` | In-place base movement | Legs, hips, chosen body swing | Foot travel matches intended world speed |
| `dialogue/talk` | Speaking overlay | Mouth and chosen face controls | Does not reset locomotion |
| `gesture/wave` | Optional upper-body action | One arm and necessary chest correction | Leaves the other arm usable |
| `reaction/flinch` | Brief reaction | Deliberately selected body controls | Returns cleanly when interrupted |
| `eyes/blink` | Independent blink | Eyelid visibility/shape only | Preserves current expression |

Animation folders become name prefixes in runtime exports; treat a rename as an integration change. The last keyed time determines animation duration, so an unexpected long clip can come from an overlooked hidden timeline. [Keys][keys]

## Block and refine motion

Use pose-to-pose blocking for clear milestones, then refine timing and transitions. Straight-ahead work can help with organic follow-through; combine approaches when useful. The official [animation workflow guide][animating] discusses these choices without prescribing one universal method.

**Proposed 24-frame wave at a chosen 30 FPS:**

| Frame | Pose intention | Review question |
|---:|---|---|
| 0 | Existing stance | Does this assume a particular base pose? |
| 5 | Raise forearm | Does the hand clear the body? |
| 9 | First outward gesture | Is the silhouette readable? |
| 13 | Inward gesture | Is the hand arc smooth? |
| 17 | Second outward gesture | Does repetition feel intentional? |
| 24 | Settle | Does transition back avoid a shoulder snap? |

The numbers are an example, not motion-capture timing. Adjust at actual display size. Use the [Dopesheet][dopesheet] to change timing across many properties, then the [Graph][graph] to inspect values and curves for a small selected set. Preserve critical contact moments while refining anticipation and recovery.

Use linear interpolation for deliberately uniform movement, stepped changes for hard pose switches, and shaped curves for controlled acceleration. Do not apply a smooth preset to every key: look at foot contacts, direction reversals, and discrete attachment changes individually. [Graph][graph]

## Separate clocks and interpolation

Distinguish timeline FPS, editor playback-speed preview, runtime update rate, and image/video export FPS. Changing timeline FPS leaves keys at their frame numbers and therefore changes their timing in seconds. The editor playback-speed control is a temporary preview control, not an exported runtime speed setting. [Playback][playback]

The conversion is elementary: `time_seconds = frame / timeline_fps`. A contact at frame 12 in a 30 FPS timeline occurs at 0.4 seconds. Do not hand a programmer “frame 12” without the timeline rate.

Check stepping at two levels: stepped curves hold keyed values, while frame-rounded playback can produce a frame-by-frame visual cadence. A temporary editor display mode is not a promise that runtime playback will adopt that presentation automatically. [Playback][playback]

For walking, use [Ghosting][ghosting] and offsets to inspect foot placement across time. Compute a starting ghost offset from the chosen asset-space travel speed divided by the actual timeline FPS; the guide’s historical 30 FPS example is not a project constraint. For example, 150 asset units/second at 30 FPS gives 5 units/frame. Validate the sign against the facing direction.

## Author clips that combine cleanly

Treat every keyed property as something the clip may control. Remove accidental keys from face-only and arm-only clips after verifying they are unnecessary. Distinguish a missing timeline from a timeline explicitly setting a default value.

The [Preview view][preview] can test multiple tracks, crossfades, alpha, and additive combinations. Use it to expose content conflicts before changing game code. Some toggles affect the next animation selected, so reselect the test clip when changing those settings.

**Proposed combination matrix:**

1. Walk with talk; check legs and mouth.
2. Idle with wave; inspect shoulder entry and exit.
3. Walk with wave; inspect body-swing interaction.
4. Concerned expression with blink; inspect eyelid and eyebrow ownership.
5. Interrupt each overlay halfway through; inspect the intended return pose.

Inspect which properties the outgoing and incoming clips key before changing mix behavior. Old tutorials may recommend Hold Previous, but 4.3 changed the hold system and removed that control; do not transplant it into a 4.3 workflow. An additive pose should be authored and tested relative to its intended baseline; “additive” is not a synonym for arbitrary interpolation between expressions. [Preview view][preview], [4.3 release][release]

## Plan events and audiovisual timing

Events carry integer, float, and string payloads; audio events also provide audio-related metadata. Runtime audio playback remains application work even if the editor plays the sound. Events are unavailable in Essential. [Events][events]

**Proposed event vocabulary:**

| Event | Suggested payload | Application responsibility |
|---|---|---|
| `footstep` | String: `left` or `right` | Choose surface sound and audio policy |
| `prop-transfer` | String: named transfer point | Validate ownership and perform transfer |
| `impact-window` | Integer: authored phase identifier | Consult gameplay state before damage |
| `voice-marker` | String: subtitle/voice segment key | Coordinate actual audio clock and text |

Place a visual marker where the event is expected, then inspect frame crossing, loops, and interruptions in the target runtime. Specify whether the event is cosmetic or requests a gameplay action. Never claim that an authored event alone ensures exactly-once gameplay behavior.

## Validate and hand off

Review first/last poses, contact timing, extreme scale/facing, supported skins, and overlays. Deliver exact animation/event names, timeline FPS, durations in seconds, intended mixes, and property ownership. Keep a short record of untested combinations rather than claiming every possible combination works.

## Primary references

[keys]: https://esotericsoftware.com/spine-keys
[animating]: https://esotericsoftware.com/spine-animating
[graph]: https://esotericsoftware.com/spine-graph
[dopesheet]: https://esotericsoftware.com/spine-dopesheet
[playback]: https://esotericsoftware.com/spine-playback
[ghosting]: https://esotericsoftware.com/spine-ghosting
[preview]: https://esotericsoftware.com/spine-preview
[events]: https://esotericsoftware.com/spine-events
[release]: https://esotericsoftware.com/blog/Spine-4.3-released

Open [Keys][keys] for timeline semantics, [Graph][graph]/[Dopesheet][dopesheet] for editing, [Preview][preview] for combinations, and [Events][events] for metadata.
