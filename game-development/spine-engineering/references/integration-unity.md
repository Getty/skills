# Unity integration

Read this for Unity import, scene/UI components, C# playback, render pipelines, pooling, or migration. Checked 2026-12-11. Examples target **spine-unity 4.3** unless explicitly marked otherwise; they were source-checked, not executed in Unity.

Contents: [Version boundary](#version-boundary) · [Import](#import) · [Components](#components) · [Playback example](#playback-example) · [Rendering](#rendering) · [Lifecycle and extensions](#lifecycle-and-extensions) · [Acceptance checks](#acceptance-checks).

## Version boundary

The official compatibility table identifies 4.3 as current and lists Unity 2017.1–6000.4; 4.2 lists 2017.1–6000.3. Recheck the table and package changelog for the actual project version. Keep Editor exports, runtime, extensions, and examples on the same Spine major/minor. Pin an exact runtime revision for a reproducible build. [Installation](https://esotericsoftware.com/spine-unity-installation), [downloads](https://esotericsoftware.com/spine-unity-download).

| Concern | 4.2 | 4.3 |
|---|---|---|
| Animation/renderer architecture | `SkeletonAnimation : SkeletonRenderer` | Separate `SkeletonAnimation` and renderer components |
| Scene rendering | Inherited renderer on animation component | `SkeletonRenderer` plus `SkeletonAnimation` |
| Canvas UI | `SkeletonGraphic` includes playback | `SkeletonGraphic` plus an animation component |
| Reset slots | `SetSlotsToSetupPose()` | `SetupPoseSlots()` |
| Reset complete pose | `SetToSetupPose()` | `SetupPose()` |

Source authority: [4.2 SkeletonAnimation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.2/spine-unity/Assets/Spine/Runtime/spine-unity/Components/SkeletonAnimation.cs), [4.3 SkeletonAnimation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-unity/Assets/Spine/Runtime/spine-unity/Components/SkeletonAnimation.cs), [4.2 Skeleton](https://github.com/EsotericSoftware/spine-runtimes/blob/4.2/spine-csharp/src/Skeleton.cs), [4.3 Skeleton](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-csharp/src/Skeleton.cs).

Do not treat old tutorial casts, serialized component layouts, or convenience factory return values as portable. The 4.3 factory returns a `SkeletonComponents<renderer, animation>` pair. Some compatibility accessors remain; write new code against the split model. [4.3 base component](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-unity/Assets/Spine/Runtime/spine-unity/Components/Base/SkeletonAnimationBase.cs).

## Import

1. Install either the official unitypackage or matching UPM packages. Avoid installing duplicate runtime copies through both routes. UPM requires `spine-csharp/src` and `spine-unity/Assets/Spine`; examples are optional. Replace the documentation's moving `#4.3` ref with the revision selected for the project.
2. Export `.json` or `.skel.bytes`, `.atlas.txt`, and every referenced PNG page. A bare `.skel` is not the Unity import extension.
3. For a new 4.3 export, start with the documented **straight alpha, Bleed enabled** workflow. Preserve an existing PMA pipeline only when texture import and shaders agree with it.
4. Import the whole asset set together; inspect the generated `SkeletonDataAsset`, atlas asset, materials, and textures before creating prefabs.

The extension and alpha rules come from [Unity assets](https://esotericsoftware.com/spine-unity-assets). Treat alpha mode, texture import, shader keywords, and Gamma/Linear color space as one configuration. A dark fringe is usually a pipeline mismatch; changing animation curves cannot fix it.

Keep authored pose-reset keys when using overlays: the export guide recommends disabling animation cleanup for this workflow. Confirm required attachments and animations exist before adding behavior.

## Components

| Requirement | Start with |
|---|---|
| World character with Spine tracks/mixing | `SkeletonRenderer` + `SkeletonAnimation` |
| Portrait inside a Canvas | `SkeletonGraphic` + `SkeletonAnimation` |
| Existing Mecanim controller dependency | `SkeletonRenderer` or `SkeletonGraphic` + `SkeletonMecanim` |
| Weapon/VFX following a bone | `BoneFollower`, or `BoneFollowerGraphic` for UI |
| Collider following an authored bounding box | `BoundingBoxFollower`; define game collision policy separately |
| Animation-driven movement | `SkeletonRootMotion` or `SkeletonMecanimRootMotion` for the corresponding animation system |

Use the imported data asset's drag-and-drop menu to produce the initial component combination. Mecanim uses different transition semantics; verify visual parity instead of assuming every Spine mix is reproduced. [Main components](https://esotericsoftware.com/spine-unity-main-components), [utility components](https://esotericsoftware.com/spine-unity-utility-components).

## Playback example

Original 4.3 scene-component example. Prerequisites: assigned data/atlas, animations `idle` and `talk`, and `talk` authored only for the intended overlay properties. Configure default/per-pair mixes on the shared data asset. `AnimationStateData` can be shared: changing its mix table affects its users.

```csharp
using UnityEngine;
using Spine;
using Spine.Unity;

[RequireComponent(typeof(SkeletonAnimation), typeof(SkeletonRenderer))]
public sealed class PortraitMotion : MonoBehaviour {
    SkeletonAnimation playback;
    SkeletonRenderer visual;
    Spine.AnimationState state;

    void Awake() {
        playback = GetComponent<SkeletonAnimation>();
        visual = GetComponent<SkeletonRenderer>();
        playback.Initialize(false);
        state = playback.AnimationState;
    }

    void OnEnable() { state.Event += OnSpineEvent; }
    void Start() { state.SetAnimation(0, "idle", true); }
    void OnDisable() { state.Event -= OnSpineEvent; }

    // Call on dialogue-state transitions, not every frame.
    public void BeginSpeaking() { state.SetAnimation(1, "talk", true); }
    public void EndSpeaking() { state.SetEmptyAnimation(1, 0.12f); }

    public void ChangeOutfit(string skinName) {
        var skin = visual.Skeleton.Data.FindSkin(skinName);
        if (skin == null) {
            Debug.LogError("Missing Spine skin: " + skinName, this);
            return;
        }
        visual.Skeleton.SetSkin(skin);
        visual.Skeleton.SetupPoseSlots();
        // The normal component update reapplies the current animation pose.
    }

    void OnSpineEvent(TrackEntry entry, Spine.Event evt) {
        if (evt.Data.Name == "footstep")
            Debug.Log("Footstep presentation event", this);
    }
}
```

API checks: [AnimationState](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-csharp/src/AnimationState.cs), [Skeleton](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-csharp/src/Skeleton.cs), [SkeletonAnimation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-unity/Assets/Spine/Runtime/spine-unity/Components/SkeletonAnimation.cs). In this source, `SetSkin` and `SetAttachment` return `void`; do not copy documentation snippets assigning their result to `bool`.

For equipment composition, construct a per-character `Skin`, add validated source skins with `AddSkin`, assign it, reset slots, then let the normal component update reapply the current state. Queue changes before that update when same-frame presentation matters; repeated manual `Apply` calls can reprocess event ranges. Do not edit the shared imported skin to customize one character. For pooled characters, explicitly reset tracks, skin, attachments, tint, time scale, and application event subscriptions on checkout; `Start()` runs only once per component lifetime.

## Rendering

Keep UI and world shaders separate. `SkeletonGraphic` requires the appropriate `Spine/SkeletonGraphic*` shader family. For URP world rendering, install the matching Spine URP extension and select the intended lighting path. Do not substitute a generic sprite shader without checking tint black, clipping, blend modes, and vertex color handling. [Rendering](https://esotericsoftware.com/spine-unity-rendering).

Plan atlas layout against **draw order**. An attachment sequence using pages A, B, A needs additional material switches even though only two pages exist. For UI, prefer an atlas arrangement that uses one page at a time; enable multiple CanvasRenderers only when necessary. Use `SkeletonRendererCustomMaterials`/`SkeletonGraphicCustomMaterials` instead of overwriting arrays rebuilt by Spine. Test with actual Canvas masks and CanvasGroup fading.

Runtime repacking can reduce page switches for a composed outfit, but creates owned textures/materials. Reuse a cached outfit when practical; destroy generated resources when replacing or evicting it. Use the current `AtlasUtilities.RepackAttachmentsSettings`/`RepackAttachmentsOutput` API, not an old overload. [AttachmentTools source](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-unity/Assets/Spine/Runtime/spine-unity/Utility/AtlasUtilities.cs).

## Lifecycle and extensions

Use the callback that matches the information required: `BeforeApply` before animation application; renderer `UpdateLocal` to modify local pose after animation; `UpdateComplete` to read completed world transforms. `UpdateWorld` permits a second world-transform pass, so choose it only for a dependency requiring that pass. Reacquire cached bones/slots after reinitialization. [SkeletonRenderer source](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-unity/Assets/Spine/Runtime/spine-unity/Components/SkeletonRenderer.cs).

Unsubscribe event handlers on teardown. A completion callback can occur on every loop; it is not disposal. Never retain a disposed `TrackEntry`. Avoid a global `End` handler that immediately calls `SetAnimation` recursively. [Event semantics](https://esotericsoftware.com/spine-unity-events).

Choose optional modules by need:

- **Timeline:** use the Spine Timeline extension for directed sequences; coordinate its tracks with gameplay animation ownership. [Timeline](https://esotericsoftware.com/spine-unity-timeline).
- **Addressables/on-demand loading:** load high-resolution atlas textures when skins need them; test placeholder-to-final transitions and handle ownership. The dedicated Addressables package depends on the generic on-demand package. [On-demand loading](https://esotericsoftware.com/spine-unity-on-demand-loading).
- **UI Toolkit:** verify the download page's narrow Unity compatibility; Canvas support does not imply UI Toolkit support. [Extensions](https://esotericsoftware.com/spine-unity-download).
- **4.3 threaded updates:** first profile the ordinary path, then verify callbacks, application data access, and lifecycle with the exact selected update system. [SkeletonUpdateSystem](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-unity/Assets/Spine/Runtime/spine-unity/Threading/SkeletonUpdateSystem.cs).

## Acceptance checks

Use a fixture with idle/walk, an overlay, a skin switch, an event, clipping, and required blend modes. Verify play mode and a built player; inspect pause/unscaled-time behavior, repeated pool checkout, scene unload, texture ownership, Canvas masking, and target-platform shaders. Treat performance budgets and scene-specific acceptance thresholds as project decisions, not runtime guarantees.
