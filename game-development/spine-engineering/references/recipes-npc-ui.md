# Recipes: characters, dialogue, props, and interface animation

Verified 2026-12-11. These are **original application designs**, not named Spine features or benchmark claims. Use runtime-animation.md and the selected integration reference for executable API forms.

## Contents

- [Build a small interactive character](#build-a-small-interactive-character)
- [Animate a dialogue portrait](#animate-a-dialogue-portrait)
- [Synchronize mouth shapes](#synchronize-mouth-shapes)
- [Combine equipment and prop interaction](#combine-equipment-and-prop-interaction)
- [Build an animated interface control](#build-an-animated-interface-control)
- [Represent a larger population](#represent-a-larger-population)
- [Source building blocks](#source-building-blocks)

## Build a small interactive character

Start with a vertical slice: one character, one room, one walk destination, and one interaction. Use a matching official export first if the custom art is not ready. Establish loading, one update owner, teardown, and a consistent feet-origin before increasing rig complexity.

Define the application-facing contract:

```ts
type CharacterView = {
  setMovement(speed: number, facing: -1 | 1): void;
  playGesture(name: 'wave' | 'point'): void;
  setExpression(name: 'neutral' | 'worried' | 'relieved', weight: number): void;
  setOutfit(parts: readonly string[]): Promise<void>;
  setSpeech(cue: { viseme: string; strength: number } | null): void;
  dispose(): void;
};
```

This is a proposed adapter interface, not a Spine runtime class. Implement it using named assets and finite state transitions. Keep navigation/collision/game state outside the view. For locomotion, move the engine/container with game coordinates and use the animation for visual gait; only add animation-root motion after its authority and coordinate conversion are defined.

Example acceptance: moving changes idle→walk once, stopping mixes back, flipping does not invert interaction coordinates, waving does not stop the legs, and destroying the view stops updates/listeners.

## Animate a dialogue portrait

Use a small property ownership table:

| Input from dialogue/game state | Visual channel | Transition policy |
|---|---|---|
| Speaker/listener state | Base idle/listening clip | Change on speaker transition. |
| Selected emotional stance | Expression track or manual slider | Blend toward bounded visual target. |
| Intentional gesture | Upper-body action | One-shot, then release to base. |
| Spoken audio cues | Mouth | Audio-clock-driven updates. |
| Focus target | Look control/IK | Smoothed application input. |

Spine's tracks, skins, event keys, and procedural controls supply the visual mechanisms. [R1][R2] They do not determine what a character believes or how a relationship changes.

Example sequence:

```text
Game event: resident agrees to help
Dialogue state: acknowledgement, mild relief, next objective unlocked
Visual request: expression(relieved, 0.6), gesture(nod), speech(line-17)
Audio reaches final cue: release mouth channel
Gesture finishes/interruption occurs: release gesture channel
Base idle/listening continues
```

Use stable application IDs for the line and action. If a conversation is skipped, stop audio/cues and release the visual channels in one operation. Prevent an old line's asynchronous load or completion callback from changing the current portrait. Apply a generation ID or cancellation token at the adapter boundary.

For subtle emotion intensity, a 4.3 slider may sample authored changes in brows, eyelids, shoulders, and shading. Define its visual range with an artist. Use either a manual slider or a control bone according to the rig; do not write both as competing owners.

## Synchronize mouth shapes

Choose the simplest appropriate method:

| Need | Proposed implementation |
|---|---|
| Stylized chatter | A small mouth-only loop with randomized pauses. |
| Voice energy response | Map a smoothed audio envelope to a mouth-open control. |
| Phoneme/viseme timing | Consume authored or external timestamped cues and select shapes. |

Spine does not provide speech recognition or automatically infer viseme timing from dialogue text. Its attachments, sequences, timelines, and sliders can represent the result. [R3][R4]

Example external cue format:

```json
{
  "line": "line-17",
  "cues": [
    { "start": 0.00, "end": 0.08, "shape": "rest" },
    { "start": 0.08, "end": 0.23, "shape": "open" },
    { "start": 0.23, "end": 0.31, "shape": "closed" }
  ]
}
```

Use audio playback time as the cue clock. Interpolate continuous mouth controls if the art supports them, but use deliberate switching for discrete mouth images. Ensure the expression animation does not also key the mouth slot. On cancellation, set the intended resting shape after releasing the speech track. Keep DOM subtitles and semantic dialogue text accessible independently of the animation.

## Combine equipment and prop interaction

Use [Character interactions](character-interactions.md) for a worked reach, grip, sip and release with split hand art, emotion layers, interruptions and JSON checks.

For clothing, compose category skins such as body, hair, coat, and accessories. Define precedence for placeholder collisions. For a held prop, use a skin attachment when it must participate in the skeleton draw order and deformation. Use an external engine object with a bone/point follower when it needs independent world interaction or physics. [R2][R5]

Example lantern pickup:

1. Simulation validates proximity and reserves the world item.
2. View starts a reach gesture; the game decides whether interruption cancels pickup.
3. At the agreed visual contact time, hide the world representation and show the held representation.
4. Simulation remains authoritative about inventory ownership; the visual event only synchronizes presentation.
5. On cancellation or load failure, restore a coherent visual state from inventory state.

Do not let two visual representations remain active because an event fired twice. Make the representation change idempotent by item/action ID. A bounding-box attachment can identify an interaction area; it does not replace the game engine's collision or ownership rules.

## Build an animated interface control

Choose a player/web component for a self-contained decorative embed, Pixi/Phaser for an existing interactive scene, or an engine's UI component for native game UI. See the integration route before adding a second renderer solely for one button.

Author `idle`, `hover`, `press`, and `disabled` visuals with explicit transition ownership. Keep a real semantic input/control as the source of focus, keyboard activation, disabled state, and accessible text. Trigger the same visual intent from mouse, touch, and keyboard paths.

Treat reduced motion as a product requirement: support a static pose or quieter transition policy and preserve the control's function. Pause offscreen decorative loops if appropriate. Use a fixed logical hit region so a pulsing visual does not move the clickable target every frame.

For a notification badge, separate application count/text from the animation. Do not bake variable localized text into dozens of atlas images unless that tradeoff is deliberate.

## Represent a larger population

Store citizen identity, relationships, needs, and schedules as game data. Instantiate a Spine view only where visual detail is useful. Cache shared assets, construct per-actor state, and bind a view to an actor ID with a complete reset on reuse.

Use detailed animated portraits for dialogue, normal rigs for nearby walking, and a measured cheaper representation for distant residents. Define whether offscreen animation time pauses or resumes from simulation time. Benchmark the actual view population rather than multiplying a single-character FPS result.

## Source building blocks

[R1]: https://esotericsoftware.com/spine-applying-animations
[R2]: https://esotericsoftware.com/spine-runtime-skins
[R3]: https://esotericsoftware.com/spine-events
[R4]: https://esotericsoftware.com/spine-sliders
[R5]: https://esotericsoftware.com/spine-points
