# Unreal Engine integration

Read this for `spine-ue`, Blueprint/C++ gameplay, UMG, materials, build setup, or Unreal upgrades. Checked 2026-12-11 against the 4.3 source. Code is source-checked integration code, **not compiled in Unreal**.

Contents: [Compatibility](#compatibility) · [Build and import](#build-and-import) · [Runtime structure](#runtime-structure) · [Playback examples](#playback-examples) · [Rendering and coordinates](#rendering-and-coordinates) · [Lifecycle](#lifecycle) · [Acceptance checks](#acceptance-checks).

## Compatibility

Record an exact tuple: Unreal version, compiler/platform, Spine export version, runtime revision, and build configuration. The evidence is inconsistent: the web installation guide says UE 4.27+, its sample instructions say 5.5+, and the 4.3 README still contains older 4.27–5.4/5.3 ranges. The inspected `SpineUE.uproject` identifies **5.7**. None of those establishes a successful Unreal 5.8 build. [Guide](https://esotericsoftware.com/spine-ue), [README](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/README.md), [sample project](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/SpineUE.uproject).

For a new engine minor, compile and package the supplied sample using that engine, then your minimal fixture. Report which configuration actually passed. Do not equate opening an editor project with packaged-platform support.

## Build and import

Use a C++-capable project and native toolchain. Gameplay may remain Blueprint-based, but the Spine plugin itself is compiled C++. Keep `SpinePlugin` and `spine-cpp` at one revision. Add `SpinePlugin` to the consuming module's `PublicDependencyModuleNames` when including its public types. [Plugin build setup](https://esotericsoftware.com/spine-ue#Installation).

The current setup script copies `spine-cpp/include` and `spine-cpp/src` beneath `Plugins/SpinePlugin/Source/SpinePlugin/Public/spine-cpp/`. Inspect and run the matching branch's setup script in an isolated runtime checkout before copying the prepared plugin into the project. Its cleanup removes the generated destination; do not run it over uncommitted local runtime modifications. Ignore older documentation paths such as `spine-cpp/src/include/spine` when they disagree with the selected source. [setup.sh](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/setup.sh).

Use these export names as a reproducible fixture:

| Source asset | Purpose |
|---|---|
| `villager-data.skel` or `villager-data.json` | Skeleton and animation data |
| `villager.atlas` | Atlas metadata |
| Every page referenced by that atlas | Textures; retain atlas-relative filenames |

The distinct skeleton and atlas basenames avoid Unreal's imported asset-name collision. Export straight-alpha textures; the guide excludes PMA atlas support. Import the set together, inspect the skeleton-data/atlas assets, and configure animation mix durations on the skeleton-data asset. Reimport into existing assets to preserve references. [Asset management](https://esotericsoftware.com/spine-ue#Asset-Management).

## Runtime structure

| Type | Responsibility and integration boundary |
|---|---|
| `USpineSkeletonAnimationComponent` | Owns skeleton/animation playback; exposes tracks and events to Blueprint/C++ |
| `USpineSkeletonRendererComponent` | Procedural mesh rendering for the skeleton component on the same actor |
| `USpineSkeletonComponent` | Lower-level skeleton access; base for the animation component |
| `USpineSkeletonFollowerComponent` | Makes an attached object follow a Spine bone |
| `USpineSkeletonDriverComponent` | Drives a Spine bone from an engine component |
| `USpineWidget` | UMG/Slate presentation with animation controls |

Create an actor containing the animation and renderer components; assign both imported assets through the animation component. Use the widget for a portrait in UMG. These are Spine structures: do not infer `USkeletalMeshComponent`, Unreal Skeleton asset, Animation Blueprint, or Control Rig compatibility merely from the word “skeleton.” See the [public component headers](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Public) and [SpineWidget](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Public/SpineWidget.h).

## Playback examples

Original helper functions for an initialized component with animations `idle`, `talk`, `wave`, and skin `winter`. Call these on application state changes; repeated `SetAnimation` calls restart playback.

```cpp
#include "SpineSkeletonAnimationComponent.h"

void BeginConversation(USpineSkeletonAnimationComponent* Spine) {
    if (!Spine) return;
    Spine->SetAnimation(0, FString(TEXT("idle")), true);
    Spine->SetAnimation(1, FString(TEXT("talk")), true);
}

void FinishConversation(USpineSkeletonAnimationComponent* Spine) {
    if (!Spine) return;
    Spine->SetEmptyAnimation(1, 0.15f);
}

void WaveOnce(USpineSkeletonAnimationComponent* Spine) {
    if (!Spine) return;
    Spine->SetAnimation(1, FString(TEXT("wave")), false);
    Spine->AddEmptyAnimation(1, 0.15f, 0.0f);
}

bool EquipWinterSkin(USpineSkeletonAnimationComponent* Spine) {
    if (!Spine || !Spine->SetSkin(FString(TEXT("winter"))))
        return false;
    Spine->SetupPoseSlots(); // 4.3 wrapper API; reapply current pose on tick.
    return true;
}
```

Source authority: [animation component declarations](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Public/SpineSkeletonAnimationComponent.h), [skeleton component declarations](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Public/SpineSkeletonComponent.h). `SetSkin` returns `bool` in this Unreal wrapper; that does not make it the signature of the C# or TypeScript core.

Blueprint equivalent for a gesture:

1. Receive the gameplay gesture request.
2. Call `Set Animation` on track 1, `wave`, loop disabled.
3. Call `Add Empty Animation` on track 1 with the chosen fade duration and zero delay.
4. Bind the animation component's event delegate once during initialization, rather than binding again for each gesture.

Author the gesture's keyed properties so its overlay leaves locomotion untouched. For mutually exclusive dialogue and gesture overlays, let application state select the active action; a numerical track is not a semantic body-part mask.

Event handler signatures in a UObject class are `UFUNCTION() void OnSpineEvent(UTrackEntry* Entry, FSpineEvent Event)` and `UFUNCTION() void OnSpineComplete(UTrackEntry* Entry)`. Bind through the actual `USpineSkeletonAnimationComponent::AnimationEvent`/`AnimationComplete` delegates. Some guide snippets contain abbreviated or incorrect class names; use the header as authority. Unbind symmetrically during owner teardown. [Delegate declarations](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Public/SpineSkeletonAnimationComponent.h).

## Rendering and coordinates

The 4.3 renderer source selects normal, additive, multiply, and screen materials and splits procedural sections when materials change. Its default texture parameter is `SpriteTexture`. The README's blanket “multiply/screen unsupported” sentence conflicts with this implementation and the web guide. Treat material availability as established; verify actual blend appearance on the selected renderer/platform. Do not extrapolate two-color-tint support from four blend modes. [Renderer implementation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Private/SpineSkeletonRendererComponent.cpp).

The renderer maps the character into the X/Z plane and uses Y depth offsets between attachments. Preserve Spine draw order while choosing camera direction, actor transform, depth offset, and translucent sorting. A world-space effect following a bone must use the component's coordinate conversion, not raw Spine pixel coordinates. [Renderer settings](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Public/SpineSkeletonRendererComponent.h).

Prefer project-owned copies of customized materials so a runtime update does not overwrite styling. Test lighting, depth, motion blur, and post-processing separately from playback. For UI, test the actual UMG clipping, DPI, layout, and render-material path; a working world actor does not validate the widget.

## Lifecycle

Use `BeforeUpdateWorldTransform` for local pose changes that must affect the current world-transform solve; use `AfterUpdateWorldTransform` when consuming solved positions. Avoid a second independent animation update from gameplay tick when the component already owns time advancement. [Skeleton component header](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Public/SpineSkeletonComponent.h), [animation implementation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ue/Plugins/SpinePlugin/Source/SpinePlugin/Private/SpineSkeletonAnimationComponent.cpp).

Retain gameplay identifiers rather than disposed `UTrackEntry` wrappers. Treat completion, interruption, ending, and disposal as distinct events. If authoritative state must change after a gesture, define interruption behavior explicitly; do not depend on every visible animation reaching its end.

Choose gameplay collision independently. The renderer exposes optional generated mesh collision; evaluate its update cost and suitability before enabling it for a crowd. A stable capsule or authored hit regions may suit gameplay better. Reset skin, tracks, scale, time state, delegates, and custom material state when reusing actors/widgets.

## Acceptance checks

Build the plugin and a packaged target; test asset reimport, skin replacement, overlay fade-out, events under interruption, actor/widget destruction, renderer sorting from the intended camera, and plugin content inclusion in cooking. Record any unsupported engine/platform combination as unverified, with the exact compile or visual test needed to settle it.
