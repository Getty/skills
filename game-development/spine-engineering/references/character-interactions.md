# Layered gestures, prop contact and interruption

Use this for actions that combine continuous motion, image switches and a change of object ownership. The worked example is an original design for Spine 4.2 and 4.3. Replace its names, cues, times and track layout with the project's contract. A character can share the gesture while using different hand art, posture or expression.

## Contents

- [Set up the grip](#set-up-the-grip)
- [Block and key the action](#block-and-key-the-action)
- [Combine expression and movement](#combine-expression-and-movement)
- [Handle interruption and recovery](#handle-interruption-and-recovery)
- [Test the difficult frames](#test-the-difficult-frames)

## Set up the grip

**Example.** Mara sits at a table, picks up a cup, drinks and puts it back. Start with one profile, one rigid cup and an existing idle pose. Mark three contacts on the reference drawing — hand to handle, rim to lips and base to tabletop. A fixed prop inside the rig can use a single cup control throughout. Use the world-to-hand transfer below when the cup is a separate scene object. If a standalone scene sprite cannot render between hand layers, switch to its Spine attachment at contact.

1. Choose a leader for each phase. For a one-handed lift let the hand lead and attach the held artwork to a child control. For two hands carrying a tray animate one independent tray control with two grip targets and solve each arm toward its target. Avoid a cycle where a hand drives an item that drives the same hand. See [Holding Items](https://hi.esotericsoftware.com/blog/Holding-Items-Spine-Tips-10).
2. Put the wrist target outside the upper/lower arm chain. Use [two-bone IK](https://esotericsoftware.com/spine-ik-constraints) to reach the wrist, then orient the hand to the handle. Test elbow direction and full reach before adding finger art. With FK, author both rotations and inspect contact between keys. For Essential, check the [IK export caveat](editor-constraints.md#build-and-debug-limb-and-path-controls).
3. Register the drawings at the wrist. For a side-view grip use the following [slot stack](https://esotericsoftware.com/spine-slots) from back to front. These names are example placeholders. Assign their actual art in each applicable skin.

| Slot | Bone | Empty-handed | Holding |
|---|---|---|---|
| `hand-r` | `wrist-r` | `relaxed` or `open` | `grip-back` showing palm behind handle |
| `held-r` | `cup-control` under `wrist-r` | Empty | `cup` |
| `fingers-r` | `wrist-r` | Empty | `grip-front` in front of handle |

4. In Animate mode click the **attachment's** visibility dot and key the **slot**. To end a visible span, hide the attachment and key the empty state. Hiding the slot itself only affects the editor and rendered image or video exports. It leaves runtime data unchanged. Key the starting state on the properties this clip must control. Scrub across each change. If a silhouette crosses the torso, key the needed order and its restoration. In 4.3 a draw order folder can have its own timeline. Use separate folders for independent local changes and inspect the main order as well. See [Keys](https://esotericsoftware.com/spine-keys) and [4.3 folder keying](https://esotericsoftware.com/blog/Spine-4.3-released).
5. Match the grip using a common space. For column-vector transforms, if `W` is the wrist world transform and `C` the cup world transform at contact, store `offset = inverse(W) × C`. While held, use `C(t) = W(t) × offset`. At release preserve that world pose before converting to the table parent's space. Use the same image origin, units, facing and camera convention. Check invertibility and avoid applying the wrist transform twice. For an authored attachment bake this relation into the local pose. For a follower read the final constrained wrist in the engine's post-pose hook.

## Block and key the action

**Design example at 30 timeline FPS.** Animate the continuous channels between landmarks and place discrete keys at the boundaries. The room cup and the held graphic represent one object. Choose one writer for the held slot. Here the animation keys it, and the application synchronizes the room copy.

| Frame | Seconds | Continuous motion | Discrete action |
|---:|---:|---|---|
| 0 | 0.00 | Start seated | Relaxed hand, held and finger slots empty, room cup visible |
| 12 | 0.40 | Extend arm | Switch to `open` |
| 24 | 0.80 | Align wrist and handle, settle for contact | Keep the room cup in place |
| 27 | 0.90 | Close the grip without moving the cup | Key `grip-back`, `cup` and `grip-front`. Hide the room copy in the same rendered frame |
| 39 | 1.30 | Lift in an arc | Keep grip and cup together |
| 54 | 1.80 | Meet rim and lips | Give the mouth controller its sip pose |
| 63 | 2.10 | Tilt together and pause | Optional blink via the eyelid controller |
| 84 | 2.80 | Return cup upright to the table | Hold the grip until the base is planted |
| 96 | 3.20 | Release without sliding | Show room cup at the matched transform, clear cup and fingers, switch to `open` |
| 108 | 3.60 | Return to seated rest | Restore `relaxed`, release action controls and restore any changed order |

For a detailed finger curl insert a breakdown drawing between 24 and 27, or sample a short registered sequence on the relevant slot. Keep the arm moving smoothly. Review at target playback speed in case a skipped frame hides the only readable contact pose. The [Alien example](https://esotericsoftware.com/spine-examples-alien) illustrates combining local replacement frames with continuous deformation.

## Combine expression and movement

Treat this as a menu of **optional** channels. Start with a base and one gesture. Add only independently controlled layers. Higher [tracks](https://esotericsoftware.com/spine-applying-animations) can override lower tracks on properties they key. A key set to the setup value still writes that property. Parent transforms, constraints and sliders can affect contact indirectly.

| Example track | Writer | Boundary during the drink |
|---:|---|---|
| 0 | Sit, idle or locomotion | Base pose and seat or ground contact |
| 1 | Breath and posture | Torso offsets within a tested reach range |
| 2 | Reach and grip | Arm, wrist target, hand attachments, prop and approved order keys |
| 3 | Head and gaze | Aim at the cup, constrain head tilt for lip contact, then return to free look |
| 4 | Expression | Brows and cheeks, leave speech and eyelids free |
| 5 | Mouth | Select one of rest, speech or sip at a time |
| 6 | Blink | Eyelids only, suspend when eyes are out of view |

For a quiet version, lengthen the pause before reaching and relax the shoulders. For a hesitant one, approach, pull back slightly, then complete the same contact. For fatigue, soften the posture and lengthen the recovery. Preserve the contact anchors after retiming and derive cues from the same clock. These are art directions chosen by the game. Do not infer mental state from a gesture.

Let the dialogue controller pause speech for the sip or delay the sip until a speech break. Resume mouth shapes at the current audio time. In 4.3 a slider may blend authored brow or posture poses. Keep discrete images under one owner and check the slider's underlying timelines. Apply additives only to properties authored against a known baseline. Compare the layers in [Preview](https://esotericsoftware.com/spine-preview) and the target runtime.

## Handle interruption and recovery

Keep an action ID and phase in the application. Use [events](https://esotericsoftware.com/spine-events) as optional synchronization cues. Where event authoring is unavailable, use contact markers in the action data. Crossing a boundary, replaying an event and seeking directly into a hold must converge on the same visible state.

| Phase at cancellation | Reconcile before rendering |
|---|---|
| Before grip | Cancel the reach, release any reservation and keep the cup on the table. |
| Held, including lip contact | Keep one held cup. Transfer to a hold pose or a return clip with matching initial grip and transform before releasing the reach track. |
| After release | Keep the room cup, empty both temporary slots and allow the arm to recover. Ignore stale callbacks from previous actions. |
| Seek, skipped clip, save restore or actor reuse | Resolve the intended phase from application state. Reapply skin, pose, prop visibility, order and mouth policy together. Suppress duplicate effects. |

When an action ends, mix its overlay back to the base or transition explicitly to a hold. Clearing a track can leave its last pose. Check outgoing event, attachment and draw order thresholds independently. A fade cannot guarantee the right discrete attachment. If game state must override a missed switch, reconcile it after animation application at the appropriate integration hook and check for later slider writes. See [runtime animation](runtime-animation.md) and [runtime skins](runtime-skins.md).

## Test the difficult frames

Check 26/27/28 and 95/96/97, then jump over both boundaries at low update rates. Repeat while interrupting, mirroring, changing gloves, switching expression and using the second body type. Require exactly one visible cup, a connected wrist, a stable handle, fingers on the correct side, no lip gap at contact and a clean return to the selected base pose. Record the tested export version and whether checks were static, previewed or rendered in the game.
