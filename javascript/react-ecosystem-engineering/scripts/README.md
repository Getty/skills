# Offline tooling

Both scripts run on getty-bun, the shared Bun runtime (no Python or Node.js needed); how to install it and how to start a script: [scripts](../references/scripts.md). Run from the skill directory, as in the commands below, or with explicit paths. They never install packages, execute project scripts, contact the network, or modify the inspected project.

```sh
getty-bun scripts/inventory_project.js /path/to/project [--max-files N] [--max-bytes N]
getty-bun scripts/library_lookup.js react
```

Output matches the former Python scripts except: a leading `--` is consumed by the runtime; help and usage text wrap at 80 columns; `--max-files` and `--max-bytes` accept ASCII digits only; numbers in a `package.json` print the JavaScript way (`1.0` as `1`, `1e5` as `100000`, `1e400` as `null`, digits beyond 2^53 lost), and one with a `NaN` or `Infinity` literal is reported as `JSONDecodeError`; a file name that is not UTF-8 prints as a `\udcXX` escape, and a lone surrogate in a `package.json` string as the escape of its own code point (such as `\ud800`), where Python stops with `UnicodeEncodeError`; a project path that is not UTF-8 exits 2 with `Project root must be a directory`, where Python stops with `UnicodeEncodeError` (exit 1); and case folding (`library_lookup`) differs for the Cherokee letters, `ı`, `ẞ` and the code points the engine's Unicode version treats differently.

Inventory is bounded, skips symlinks/generated/dependency directories, and labels its findings as heuristics. It distinguishes manifest ranges from parsed npm-lock versions; other lockfile formats are identified but not parsed. Large lockfiles may exceed the configured bound. Its report contains project metadata and may require redaction.

Lookup searches the catalog in `assets/library-catalog.json` (name, category and packages, case-folded) and prints the matching entries as JSON.

Installing dependencies or changing package content can intentionally invalidate the original manifest. The manifest excludes itself because a file cannot contain its own ordinary cryptographic digest; archive-level SHA-256 is supplied outside the ZIP.
