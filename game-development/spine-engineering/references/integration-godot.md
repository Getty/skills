# Godot integration

Read this for Godot imports, GDExtension/module selection, GDScript playback, scene attachments, native 3D rendering, and resource lifecycle. Checked 2026-12-11 against Spine 4.3 documentation/source. Examples were source-checked, **not run in Godot**.

Contents: [Choose the delivery](#choose-the-delivery) · [Import](#import) · [Playback and skins](#playback-and-skins) · [Events and update ownership](#events-and-update-ownership) · [Scene integration](#scene-integration) · [3D and rendering](#3d-and-rendering) · [Validation](#validation).

## Choose the delivery

| Delivery | Use when | Verify before committing |
|---|---|---|
| Official GDExtension | Keeping a standard Godot editor and adding the runtime to a project | Download matches the Godot version, platform, architecture, and release/debug targets |
| Custom C++ engine module | Requiring the supplied dedicated C# bindings or a custom engine build | Editor and export templates were built with the same module/version |

The official guide currently distinguishes these two routes and says the GDExtension has no dedicated C# bindings. Do not promise console support from a future-looking sentence in the guide. Match the exact downloadable build, or build and test the selected combination. [Installation](https://esotericsoftware.com/spine-godot#Installation), [runtime repository](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-godot).

For GDExtension, preserve the archive's `bin/` layout and `.gdextension` descriptor. For the module, install its matching export templates as well as the editor. Opening a scene successfully is insufficient evidence for exported builds.

## Import

Export `.skel` or **`.spine-json`**, `.atlas`, and all atlas pages. Use straight alpha. The automatic Godot importer recognizes the Spine-specific JSON extension; a generic `.json` file follows a different import path. Construct a named `SpineSkeletonDataResource` connecting the skeleton-file and atlas resources, then share it among instances. [Asset management](https://esotericsoftware.com/spine-godot#Asset-Management).

Do not duplicate a complete inline skeleton-data resource per NPC. The data resource is shared; each `SpineSprite` has independent pose/playback. Keep the resource path stable during reimport. Inspect normal-map import settings only if the lighting design uses them. [Data resource implementation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/spine_godot/SpineSkeletonDataResource.cpp).

Practical fixture layout:

```text
res://characters/porter/porter-data.skel
res://characters/porter/porter.atlas
res://characters/porter/porter.png
res://characters/porter/porter-data.tres
```

Additional atlas pages remain additional files, even when the first texture shares the atlas basename. Assign `porter-data.tres` to the `SpineSprite`'s `skeleton_data_res` property.

## Playback and skins

**Do not copy the TypeScript/C# parameter order into GDScript.** The current wrapper binds:

| Operation | Godot signature |
|---|---|
| Play | `set_animation(animation_name, loop, track_id)` |
| Queue | `add_animation(animation_name, delay, loop, track_id)` |
| Fade track out | `set_empty_animation(track_id, mix_duration)` |
| Queue fade-out | `add_empty_animation(track_id, mix_duration, delay)` |

These are verified in [`SpineAnimationState::_bind_methods`](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/spine_godot/SpineAnimationState.cpp). Godot's wrapper retains `set_to_setup_pose()` and `set_slots_to_setup_pose()` despite differently named methods in other 4.3 runtimes. [`SpineSkeleton::_bind_methods`](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/spine_godot/SpineSkeleton.cpp).

Original 4.3 GDScript for a `SpineSprite` with `idle`, `wave`, and optional skins. Configure mixes on its data resource; call behavior methods when application state changes.

```gdscript
extends SpineSprite

func _ready() -> void:
    get_animation_state().set_animation("idle", true, 0)

func wave() -> void:
    var playback = get_animation_state()
    playback.set_animation("wave", false, 1)
    playback.add_empty_animation(1, 0.15, 0.0)

func equip(parts: Array[String]) -> bool:
    var skeleton = get_skeleton()
    var data = skeleton.get_data()
    var outfit = new_skin("instance-outfit")
    for part in parts:
        var source_skin = data.find_skin(part)
        if source_skin == null:
            push_error("Unknown Spine skin: " + part)
            return false
        outfit.add_skin(source_skin)
    skeleton.set_skin(outfit)
    skeleton.set_slots_to_setup_pose()
    # Let the normal sprite update reapply the current animation pose.
    return true
```

For example, call `equip(["body/base", "clothes/worker", "hat/straw"])` only when those names exist in this export. The example creates an instance-specific composite; imported source skins remain reusable. The API pattern is confirmed by the official [mix-and-match example](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/example-v4-extension/examples/03-mix-and-match/mix-and-match.gd).

Schedule a visual change before the sprite's normal apply phase when same-frame presentation matters. Do not add a second manual state apply casually: it can reprocess event ranges without a corresponding state update.

## Events and update ownership

Use the sprite's signals. An original event handler fragment, added to the previous script, is:

```gdscript
# Connect once during initialization, before starting event-bearing animations:
# animation_event.connect(_on_spine_event)

func _on_spine_event(_sprite: SpineSprite,
        _state: SpineAnimationState,
        _entry: SpineTrackEntry,
        event: SpineEvent) -> void:
    if event.get_data().get_event_name() == "footstep":
        print("Request a footstep sound")
```

Do not implement gameplay logic by assuming `animation_completed` means the node is finished permanently; loop completion and disposal differ. Track-entry listeners are exposed through sprite signals, not per-entry GDScript subscriptions. Verify signal signatures against the [listener example](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/example-v4-extension/examples/02-animation-state-listeners/animation-state-listeners.gd).

Choose one update owner: ordinary process, physics process, or manual `update_skeleton(delta)`. A project opting into manual mode must supply elapsed seconds exactly once per intended update. Do not additionally update state and skeleton behind an automatically updating sprite. Use the supplied physics and mouse-following examples to place procedural operations at the correct lifecycle point. [SpineSprite implementation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/spine_godot/SpineSprite.cpp), [physics example](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/example-v4-extension/examples/12-physics/physics.gd).

Reacquire skeleton, state, bone, and slot wrappers after replacing `skeleton_data_res`. Treat a disposed track entry as invalid, even if a GDScript variable still holds its wrapper. From an animation callback, schedule `queue_free()` rather than immediately deleting the native owner. Avoid caching native-facing objects beyond their owner/resource lifetime. [Wrapper lifecycle](https://esotericsoftware.com/spine-godot#Spine-Runtimes-API-access).

## Scene integration

| Need | Integration route | Example/source |
|---|---|---|
| Attach a lantern to a hand | `SpineBoneNode`; follow the bone and put the lantern beneath it | [Bone following](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/example-v4-extension/examples/06-bone-following/bone-following.gd) |
| Insert an engine node between attachments | `SpineSlotNode`; preserve slot draw placement | [Slot node](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/spine_godot/SpineSlotNode.cpp) |
| Drive bones using Godot physics | Use the bone-node example and define which system owns each transform | [Bone-node physics](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/example-v4-extension/examples/11-bone-node/bone-node.gd) |
| Cutscene timeline | `SpineAnimationTrack` with Godot `AnimationPlayer` | [Current 2D/3D timeline example](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-godot/example-v4-extension/examples/16-animation-player-2d-3d) |
| Load user-selected files | `SpineSkeletonFileResource`, `SpineAtlasResource`, then shared data resource | [Load-from-disk example](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/example-v4-extension/examples/13-load-from-disk/load_from_disk.gd) |

For pointer interaction, convert viewport/canvas/global coordinates to the sprite's coordinate system before writing a target bone. Test mirrored/scaled parents and camera zoom; a direct mouse pixel assignment can appear correct only at one transform.

## 3D and rendering

The current 4.3 implementation includes `SpineSprite3D` and `SpineSlotNode3D`. Use them for a Spine character placed in a 3D scene; choose `pixel_size` deliberately, keep the same resource-sharing policy, and verify front/side/back camera behavior. The native renderer is not a volumetric character model. [3D example](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-godot/example-v4-extension/examples/15-spine-sprite-3d).

In the inspected 3D source, multiply and screen fall back to normal blending with warnings. Lighting/shadow options are opt-in; generated materials and batching depend on texture, blend/material state, and slot insertion boundaries. Do not promise cross-character batching. [SpineSprite3D implementation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-godot/spine_godot/SpineSprite3D.cpp).

The 2D path has a different capability surface: current documentation enables tint black for Spine 4.3 with Godot 4.3+, while older Godot versions retain single-color rendering. Custom materials must implement the additional tint inputs themselves; changing a material can silently remove supported default behavior. [Tint-black example](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-godot/example-v4-extension/examples/14-tint-black), [2D lighting example](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-godot/example-v4-extension/examples/10-2d-lighting).

## Validation

Run the matching official example project before changing an integration. Check your fixture in each target Godot renderer and exported platform. Exercise resource reimport, hot replacement, event-time deletion, queued overlays, a composed skin, camera transforms, alpha edges, and custom material effects. For a crowd, adapt the supplied [interactive benchmark](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-godot/example-v4-extension/examples/17-interactive-benchmark) to your assets, visible count, camera, update rate, and hardware; do not reuse its numbers as a universal entity budget.
