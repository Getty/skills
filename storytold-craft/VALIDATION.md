# Validation record — 2026-10-12

## Executed here

The shared getty-bun helper suite uses synthetic local subprocesses. It covers bounded stdout/stderr capture, timeouts, literal argument passing without a shell, exclusive file creation, MCP initialization and metadata lists, plan-only behavior, mock recipe execution, original-file preservation and stopping on first failure. It does not establish editor feature correctness.

`bin/skills check` validates the collection's JSON/JSONL, frontmatter, word ceiling, local links, source identifiers, recipes, evaluation cases, generated bundle, script page, and per-file SHA-256 manifests. It reports findings directly; no standalone collection report is kept.

The installed `getty-bun` launcher ran both helper subcommands against CADCraft and DeckCraft profiles with temporary synthetic binaries and output directories. That launcher evidence does not establish Craft application behavior.

## Not executed here

All twelve editor CLI names were searched on PATH; none was found. No Storytold application was built or run. The twelve source-reviewed application smoke recipes were **not executed against actual Craft binaries**. Native save/reopen, rendering quality, audio output, formula correctness, PDF sanitization, cross-platform operation and fresh-agent evaluations remain untested in this package's build environment.

The **80 evaluation cases** are authored test plans with expected and forbidden behaviors, not passed LLM tests. They must be run in fresh agent contexts against selected real application versions before reporting a pass rate.

## Source scope

The 47 source records include relevant documentation, selected implementation excerpts and targeted search excerpts. Some responses were truncated; those limits are explicit. The source identities are not a synchronized release lock across repositories. No complete-source audit or proof that every feature is automated is claimed.

## Reproduce

```sh
bin/skills check
bun test script-src/craft_helper.test.ts
```

Each skill's `MANIFEST.json` lists every file of its folder except itself, so a modified skill needs `bin/skills rehash <group>/<skill>` before `bin/skills check` passes. Generated bundles and script pages are refreshed with `bin/skills build-scripts`.
