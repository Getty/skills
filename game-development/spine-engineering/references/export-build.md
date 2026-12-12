# Export, asset contracts, and build automation

Verified 2026-12-11. CLI examples are source-checked templates; a licensed editor is required to run custom exports. Do not invent an export-settings schema when the editor can save the preset.

## Contents

- [Define the handoff](#define-the-handoff)
- [Export reproducibly](#export-reproducibly)
- [Use the correct launcher](#use-the-correct-launcher)
- [Choose data or baked output](#choose-data-or-baked-output)
- [Validate and publish a bundle](#validate-and-publish-a-bundle)
- [Sources](#sources)

## Define the handoff

Use this original manifest as a contract between artists and application code:

```yaml
character: town-resident
sourceProject: art/resident.spine
sourceImages: art/resident-images/
editorVersion: 4.3.27
runtimeFamily: '4.3'
exportPreset: art/presets/resident-web.json
runtimeFiles:
  skeleton: resident.skel
  atlas: resident.atlas
requiredAnimations: [idle, walk, wave]
requiredSkins: [body/base, clothes/coat-blue]
requiredSlots: [mouth, hand-front]
requiredEvents: [footstep]
loadScale: 1
origin: feet-center
```

Treat the names as project examples, not names present in every official demo. Keep source project, art, presets, and output provenance together. Choose a stable origin/unit convention before authoring interaction and navigation; texture packing scale and runtime skeleton scale solve different problems.

Export skeleton data and pack images as one coordinated operation when possible. An atlas references one or more page images; a single atlas filename does not imply a single PNG. Data export produces separate output for each skeleton in a project. [E1][E2]

## Export reproducibly

Save export settings from the editor's Export dialog, and texture-pack settings from the packer. Pin the editor version for production builds. Examples using `latest`, `4.3.xx`, or CDN wildcards are discovery conveniences, not reproducible build pins. [E3]

Source-checked CLI templates, replacing paths/version with the project's contract:

```bash
Spine --update 4.3.27 --input './art/resident.spine' \
  --output './build/resident' --export './art/presets/resident-web.json'

Spine --update 4.3.27 --input './art/resident-images' \
  --output './build/resident' --name resident --pack './art/presets/pack.json'
```

For a quick diagnostic export, `--export json+pack` or `binary+pack` selects default settings. For production, save and review the explicit preset. If whitespace stripping must respect mesh geometry, provide the relevant project(s) using the documented `--project` option. [E3]

For a build orchestrator, pass an argument array rather than constructing a shell command. This original Python fragment deliberately leaves the executable/preset as configured values:

```python
import subprocess

def export_character(executable, editor_version, project, preset, output):
    subprocess.run([
        str(executable), '--update', editor_version,
        '--input', str(project), '--output', str(output),
        '--export', str(preset),
    ], check=True)
```

Export to a new temporary bundle directory, validate it, then replace the published bundle atomically. Do not delete the previous good output before a successful export. Do not allow two export jobs to race into the same directory. Capture exit status and diagnostics; bound concurrent editor processes according to the machine and licensing setup.

## Use the correct launcher

| Platform | Official CLI entry | Reason |
|---|---|---|
| Windows | `Spine.com` from the actual installation | It waits and provides console output; `Spine.exe` is the GUI launcher. |
| macOS | Executable inside `Spine.app/Contents/MacOS/Spine` | Invoke the executable, not an `open` command that loses process completion. |
| Linux | Installed `Spine.sh` | Use the documented launcher path. |

Source: [E3]. Resolve the installed location rather than assuming a universal path. Most data/packing CLI tasks support headless use; image/video export needs windowing/OpenGL. Build-server installation/activation must use the actual licensed environment. Do not expose activation information in scripts or logs.

Distinguish cleanup during export from standalone cleanup: standalone animation cleanup can save changes into source projects. Do not use it as an incidental validation command. [E3]

## Choose data or baked output

| Need | Prefer | Tradeoff |
|---|---|---|
| Interactive skins, procedural bones, runtime mixing | JSON/binary + atlas + runtime | Requires matching runtime and live update/rendering. |
| Inspect export content or automate checks | Strict JSON sidecar | Human-readable but not the smallest shipping representation. |
| Compact runtime assets | Binary | Inspect through matching tools; extension is not a schema converter. |
| Fixed visual loop with no interaction | Image sequence/spritesheet or video as appropriate | Bakes pose/skin choices; frame count can increase storage. |
| Shareable interactive preview | Verified editor HTML export or a player page | Apply the correct runtime/license and deployment requirements. |

Spine supports image/video/data exports; 4.3 additionally provides HTML export paths. [E1][E4] Keep a data export for integration testing even if a preview video is also delivered. A successful GIF render does not test the engine's atlas loader, mixing, or shader.

## Validate and publish a bundle

Run the bundled inspector on a **strict JSON** export and all atlases used by that asset:

```bash
python3 scripts/inspect_assets.py './build/resident/resident.json' \
  --atlas './build/resident/resident.atlas' --expect-version 4.3 \
  --require-animation idle --require-animation walk --require-skin body/base
```

The inspector is a dependency/name preflight, not a Spine loader or visual validator. It does not validate `.spine`/binary internals, every timeline, engine shader settings, or artwork rights. Use it alongside a load-and-render smoke check in the target runtime.

For 4.3 per-skin atlases, pass the union of all atlas files for a whole-export coverage check. For an intentionally partial loaded set, missing-region warnings must be understood and the runtime must use the corresponding optional-region workflow; do not just disable all validation.

Read the selected engine reference for exact filename conventions, importer options, and alpha presets. Unity, Unreal, and Godot do not consume the same extensions/import settings. Publish data, atlas metadata, and pages under one immutable asset revision so a CDN cannot serve new UVs with old textures.

## Sources

[E1]: https://esotericsoftware.com/spine-export
[E2]: https://esotericsoftware.com/spine-atlas-format
[E3]: https://esotericsoftware.com/spine-command-line-interface
[E4]: https://esotericsoftware.com/blog/Spine-4.3-released
