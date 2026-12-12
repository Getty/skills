# Native, mobile, and additional integrations

Read this when selecting a non-Web/non-Unity/non-Unreal/non-Godot runtime, implementing a renderer, or evaluating an engine-maintained adapter. Checked 2026-12-11. The official 4.3 source is the baseline; each downstream adapter may support another export version. Examples are source-checked or explicitly conceptual, **not built on the target platforms**.

Contents: [Route by platform](#route-by-platform) · [Native implementation](#native-implementation) · [Mobile examples](#mobile-examples) · [Other engines](#other-engines) · [Acceptance contract](#acceptance-contract).

## Route by platform

The [official catalog](https://esotericsoftware.com/spine-runtimes) separates Esoteric-maintained runtimes from third-party integrations. “Official for an engine” and “maintained by Esoteric” are different classifications.

| Target | Integration and first executable example | Decision-relevant detail |
|---|---|---|
| C++ custom engine | [spine-cpp](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-cpp); start from a renderer below | Generic pose/animation runtime plus render-command generation; supply asset loading/GPU submission |
| C ABI, FFI, Rust/Swift bridge | [spine-c](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-c) | **4.3 C API wraps C++**; the implementation requires spine-cpp and its toolchain, unlike older independent-C assumptions |
| SDL | [spine-sdl](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-sdl), `example/main.c` and `main.cpp` | The inspected CMake file pins SDL **2.30.2**; do not assume SDL3 API compatibility. README excludes screen and tint black |
| SFML | [spine-sfml](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-sfml), `example/main.cpp` | The inspected build uses SFML **2.6.1**; do not silently substitute SFML3 |
| OpenGL/GLFW | [spine-glfw](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-glfw) | Useful render-command/GPU adapter reference; inspect its C and C++ examples |
| Java/libGDX | [spine-libgdx](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-libgdx), `spine-libgdx-tests` | Esoteric's reference runtime; choose exact Maven coordinates and a matching libGDX version |
| C#/MonoGame | [spine-monogame](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-monogame), `spine-monogame-example` | Uses spine-csharp and spine-xna sources; include the SpineEffect shader for tint black |
| HaxeFlixel/Starling/OpenFL | [spine-haxe](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-haxe), `example/` | Official archive installation; README excludes PMA/tint black; inspect renderer-specific dependencies |
| SwiftUI/UIKit/AppKit | [spine-ios](https://esotericsoftware.com/spine-ios), Xcode example project | Swift wrapper over C, Metal UI rendering; `SpineC`, `SpineSwift`, and `SpineiOS` are different package products |
| Android Views/Compose | [spine-android](https://esotericsoftware.com/spine-android), Android Studio `app` sample | Builds on libGDX; `SpineView`, `SpineController`, drawable integration; documented minimum SDK 24 |
| Flutter/Flame | [spine-flutter](https://esotericsoftware.com/spine-flutter), `example/lib/` | Native/wasm bridge and Flutter rendering; explicit ownership matters; check tint/blend limits |

For native build versions, inspect [SDL CMake](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-sdl/CMakeLists.txt) and [SFML CMake](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-sfml/CMakeLists.txt), not a toolchain's newest installed dependency. For Java/Android, inspect the matching revision's build configuration: the Android web guide still contains a 4.2 dependency example while 4.3 source exists. Resolve a real published package; do not invent its patch number.

## Native implementation

Start from the supplied renderer sample before building a renderer abstraction. A representative command sequence, from a complete pinned runtime checkout with compiler/CMake prerequisites installed, is:

```bash
cmake -S spine-sfml -B build/spine-sfml -DBUILD_EXAMPLES=ON
cmake --build build/spine-sfml --config Release
```

Run the generated example from its build directory so its copied `data/` paths resolve; executable paths differ for single- and multi-configuration generators. The supplied CMake fetches dependencies, so record the resolved dependency revisions for reproducibility. [SFML build definition](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-sfml/CMakeLists.txt).

For a custom renderer, define this ownership and submission contract before code:

| Object/data | Owner and lifetime |
|---|---|
| Texture atlas and page textures | Asset cache; outlive every referring attachment/skeleton |
| Parsed skeleton data | Shared asset; outlives instance pose and animation state |
| Skeleton and animation state | Per independently animated character |
| Render commands | Renderer scratch output; consume or copy before reusing the renderer |
| GPU staging/buffers | Engine renderer; synchronize reuse with GPU completion |

In 4.3, `spine::SkeletonRenderer::render(Skeleton&)` returns linked `RenderCommand` entries with positions, UVs, light/dark colors, indices, texture, and blend mode. Use its ordered output as an adapter boundary; do not sort attachments by texture and break draw order. [Renderer header](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-cpp/include/spine/SkeletonRenderer.h), [implementation](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-cpp/src/spine/SkeletonRenderer.cpp).

Conceptual adapter, deliberately **pseudocode** because texture handles and submission belong to the host:

```text
advance animation state by dt seconds
apply animation state to this skeleton
advance skeleton time by dt
solve world transforms with the intended physics mode
for each generated render command in original order:
    resolve atlas page texture to host texture
    bind shader supporting required light/dark tint and alpha convention
    select the command's blend mode
    upload or copy vertices/indices with the correct buffer lifetime
    submit triangles using the host camera transform
```

Use the [SFML example](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-sfml/example/main.cpp) for actual 4.3 construction/update syntax. Preserve parsed data until all dependent objects are destroyed; check parse errors and missing atlas regions before entering the frame loop. Test clipping, all required blend modes, and weighted/deformed meshes separately.

## Mobile examples

### Flutter: stable controller and explicit resource ownership

Initialize the plugin with `await initSpineFlutter(...)` before building the app. Declare the atlas, skeleton, and page images in `pubspec.yaml`. Use a stable controller for a mounted widget; avoid recreating it on every parent rebuild. [Flutter initialization and APIs](https://esotericsoftware.com/spine-flutter), [widget lifecycle source](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-flutter/lib/spine_widget.dart).

Original 4.3 fragment inside a `State<...>` class; `idle` and `greet` are project-owned animation names:

```dart
late final SpineWidgetController portrait = SpineWidgetController(
  onInitialized: (controller) {
    controller.animationState.setAnimation(0, 'greet', false);
    controller.animationState.addAnimation(0, 'idle', true, 0);
  },
);

@override
Widget build(BuildContext context) => SpineWidget.fromAsset(
  'assets/porter.atlas',
  'assets/porter-data.skel',
  portrait,
);
```

When using `SpineWidget`, its drawable teardown is widget-owned. A manually created `SkeletonDrawableFlutter` requires disposal. For shared atlas/data, create non-owning drawables and release shared data only after every consumer is gone; do not let the first disappearing portrait free everyone else's textures. The [preload/share example](https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-flutter/example/lib) is the appropriate expansion point. Native allocations are not automatically solved by Dart garbage collection.

### Apple platforms: separate data API from UI renderer

Choose `SpineiOS` for Metal-backed UI, or `SpineSwift`/`SpineC` when implementing another host. Keep a SwiftUI controller in `@StateObject`. The current renderer documents iOS/tvOS 13+, macOS 10.15+, Catalyst 13+, and visionOS 1+; watchOS support concerns the data/runtime products, not the Metal UI renderer. [Apple platform documentation](https://esotericsoftware.com/spine-ios).

Original 4.3 SwiftUI fragment:

```swift
import SwiftUI
import SpineiOS

struct PorterPortrait: View {
    @StateObject private var motion = SpineController(
        onInitialized: { $0.animationState.setAnimation(0, "idle", true) }
    )

    var body: some View {
        SpineView(
            from: .bundle(atlasFileName: "porter.atlas",
                          skeletonFileName: "porter-data.skel"),
            controller: motion,
            mode: .fit,
            alignment: .center
        )
    }
}
```

Use the current [SwiftUI example](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-ios/Example/Spine%20iOS%20Example/SimpleAnimation.swift) for view teardown and the selected package's controller lifecycle. Reappearance after explicit disposal needs a valid new or reinitialized owner; do not blindly copy debug leak-reporting teardown into a reusable view.

### Android: lifecycle belongs to the mounted View

Use `SpineView.loadFromAssets(...)` inside Compose `AndroidView.factory`, configure animation in `SpineController`'s initialized callback, and update visibility/playback through `AndroidView.update` without reconstructing the view. Start from the exact [Kotlin sample](https://github.com/EsotericSoftware/spine-runtimes/blob/4.3/spine-android/app/src/main/java/com/esotericsoftware/spine/SimpleAnimation.kt). Exercise background/foreground transitions, navigation away during asynchronous loading, and repeated view creation. Use controller coordinate conversion for touch-driven bones; viewport pixels are not skeleton coordinates.

## Other engines

| Integration | Maintainer boundary and next step |
|---|---|
| Defold | Official **Defold** extension, third party in Esoteric's catalog. Current [manual](https://defold.com/extension-spine/) and [repository](https://github.com/defold/extension-spine) specify Spine **4.2.xx**. Extension versions such as 4.9.x are not Spine export versions |
| Cocos Creator | Engine integration; inspect that Creator release's feature selection and Spine compatibility. The [vendor release notes](https://www.cocos.com/en/cocos-creatoren) discuss Spine 3.8/4.2 choices; do not feed a 4.3 export solely because the engine has a “Spine” component |
| Rust/Bevy | Community implementations/bindings. Check supported export version, implementation license, maintenance, and renderer feature tests. [rusty_spine's 4.3 discussion](https://github.com/jabuwu/rusty_spine/issues/42) shows why a historical binding name is not evidence of 4.3 support |
| Construct, GameMaker, GDevelop, Axmol, raylib, PlayCanvas and other community targets | Follow the [catalog's specific integration links](https://esotericsoftware.com/spine-runtimes#Third-party-runtimes), then verify the maintainer's release/version matrix and examples |

For an unsupported environment, compare a generic official runtime plus a thin renderer/FFI adapter against a community implementation. Make the decision on required features, binding/toolchain costs, and supported asset version; package popularity cannot establish animation parity.

## Acceptance contract

Record exported major/minor, adapter revision, target platforms, alpha mode, tint-black support, blend modes, clipping, physics constraints, custom attachments, and disposal ownership. Run one shared fixture in the editor reference and target renderer. Label a route “available” separately from “verified for this project.” Preserve this distinction when recommending integrations or quoting performance.
