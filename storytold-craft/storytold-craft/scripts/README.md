# Craft helper fidelity

`craft_helper.js` runs on getty-bun. Installation and command forms are in [the generated script page](../references/scripts.md). Craft skills invoke this one bundled helper from their own directories with `--skill-dir .`; the core `storytold-craft` skill must be installed beside them in the same scope.

The focused tests cover documented profiles and recipes: plan-before-execute behavior, bounded capture, process errors, new output directories, MCP metadata discovery, and recipe output checks. They preserve the report structure, stream files, exit classes, private exclusive output creation, argument vectors, byte/time limits, and no `tools/call` or `resources/read` requests on those realistic fixtures.

## Fidelity boundaries

The installed Bun launcher consumes a leading `--` before the subcommand. Start directly with `capture-capabilities` or `run-example` as shown on the generated script page. The shared helper deliberately replaces the former per-skill `--profile` and `--recipe` selectors with the required `--skill-dir`; that selector is how one core bundle reads the invoking Craft skill's own assets.

No byte-for-byte match is claimed for monotonic elapsed-time values or timestamps. No additional exotic-input difference is documented: the port is evaluated on the realistic profile, recipe, process, MCP, timeout, and output-directory cases above rather than Python implementation internals.
