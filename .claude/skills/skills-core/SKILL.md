---
name: skills-core
description: Use when working in Getty/skills (the shared skill library) — editing a skill or its scripts, the manager bin/skills, the plugin manifests, Changes, or porting a skill script to TypeScript on getty-bun.
---

# skills-core

Facts an agent cannot read off the code. Each line names its source.

## Checks

- `bin/skills check` verifies listings, manifests, frontmatter, hardlinks, generated scripts and
  skill packages; exit 1 on a problem. Run it before every commit (`CLAUDE.md`).
- `bun run typecheck`, `bun run test` (`bun test ./ts/test/ ./script-src/`), `bun run check-dist` after any
  change in `ts/` (`CLAUDE.md`, `package.json`). `bun` means the pinned 1.4.5 under
  `~/.getty/runtimes/bun/1.4.5/<target>/bin/bun`, never another installed Bun (`CLAUDE.md`).
- `ts/test/check.test.ts` "the real repository is clean" runs `bin/skills check` on the working
  tree: an untracked skill folder that is not yet listed fails both (observed 2026-12-12).
- CI (`.github/workflows/ci.yml`, push and pull_request) runs check, typecheck, test and
  check-dist on the pinned Bun from the starter (`getty-bun.sh ensure`); it skips
  `check-starters` and `claude plugin validate .`, and it runs only after a push.
- CI downloads the latest agent-bun-runtime installer to a temporary file and runs
  `bin/skills check-launcher-pin <installer>`; a Bun-pin drift or unreadable download emits a
  GitHub Actions warning and exits 0.

## Layout and listings

- A skill is `<group>/<skill>/SKILL.md`; every top-level directory with a `README.md` counts as
  a group, so never put a `README.md` into `docs/`, `ts/`, `dist/` or a new source folder
  (`CLAUDE.md`).
- A skill added, renamed or moved: its path in the `skills` array of both
  `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json`, the group `README.md`, the group
  table in the root `README.md` and `docs/skills.md` — all by hand (`CLAUDE.md`). Then
  `claude plugin validate .` (a root-CLAUDE.md warning is expected; no `--strict`).
- A rename ripples into consumers (`install.skills` in their `skilletor.json`, agents'
  `skills:`, their `CLAUDE.md`): flag every rename in the report (`CLAUDE.md`).
- `.claude/skills/` holds committed relative symlinks into the groups (the repo uses its own
  skills); skilletor-installed skills sit beside them, ignored by git. Never replace a symlink
  with a copy. `stat -c '%h' <group>/<skill>/SKILL.md` above 1 means a stale hardlink
  (`CLAUDE.md`).

## The manager and getty-bun

- `bin/skills` runs `dist/skills.js` through `bootstrap/getty-bun.sh`; sources in `ts/`. After a
  change in `ts/`: `bun run build` and commit `dist/` with it (`CLAUDE.md`).
- `bootstrap/getty-bun.{sh,ps1}` are renders of `getty-bun-install` (agent-bun-runtime `v0.3.4`,
  `.claude/skilletor.json`); never edit a pin block by hand; `bun run check-starters` compares
  them, after `skilletor trust agent-bun-runtime` (`CLAUDE.md`).
- A tool script has one source, `script-src/<name>.ts` (tests beside it, shared code in
  `script-src/lib/`); `script-src/scripts.json` maps it to the skills that carry it, one skill is
  enough. `bin/skills build-scripts` bundles it with the pinned Bun into
  `<group>/<skill>/scripts/<name>.js` (header after `// @bun`) and sets its hash in that skill's
  `MANIFEST.json` / `SHA256SUMS`. Never edit a generated copy: change the source, rebuild,
  commit source and copies together. `bin/skills check` fails on a missing, stale or hand-edited
  copy, an orphan, a stale hash, an invalid mapping, an unmapped source, a mapped skill without
  `compatibility`, or (with anything mapped) a running Bun other than the pin (`ts/scripts.ts`);
  `build-scripts` also removes orphan generated copies.
- `build-scripts` also renders `references/scripts.md` per skill with scripts from
  `script-src/scripts.md.tmpl` (the getty-bun launcher's install one-liners, the pinned Bun
  rendered from `package.json` — a Bun bump makes every page stale until `build-scripts` runs —,
  how to start with `getty-bun scripts/<name>.js`, this skill's scripts, `usedBy` scripts from a core skill of the same group
  (both lines show the optional `usage` from `scripts.json`, argument part on one line, in place
  of `[args…]`),
  `external` Python/Perl/Bash scripts with `requires`; each section only where it applies). A
  page carries a generated marker; one without it is never overwritten and blocks the build.
  `check` fails on a missing, stale or orphan page and on a SKILL.md without a Markdown link to
  `references/scripts.md`; targets and `usedBy` skills need `compatibility` (`ts/scripts.ts`,
  `scripts.json` schema in `plan()`).
- `bin/skills check` also checks packages (`ts/packages.ts`): a skill with `MANIFEST.json` or
  `SHA256SUMS` needs every listed file present with the right hash and `bytes`, and every file
  listed (`excluded`, `__pycache__`, `*.pyc` and the manifests exempt; generated scripts belong
  to build-scripts). Relative links resolve in every skill and stay inside it, except under
  `templates/`; every `*.json` parses; symlinks and `PRIVATE KEY` blocks are reported; hashes
  are lower-case hex. It replaces the packages' own self-checks
  (`validate_*.py`, `verify.py`), which go with the port of their group.
- An edit to a hashed package (SKILL.md, a new `references/scripts.md`) needs
  `bin/skills rehash <group>/<skill>` in the same commit (`--dry-run` first; all or nothing;
  `--all` for every manifest).

## The script port (Python → TypeScript on getty-bun)

- Getty decided 2026-12-12: every tool script in a skill moves to getty-bun, not only Python;
  example code in a language the skill teaches stays. Sources go to `script-src/`; each skill
  gets a generated `references/scripts.md`; self-checks of skill packages (`validate_*`,
  `verify.py`) become checks in `bin/skills check`; pure JS packages may be bundled.
  SKILL.md lines `python3 scripts/<x>.py` become `getty-bun scripts/<x>.js`.
- storytold: the helper lives only in the core skill `storytold-craft/storytold-craft` as `.js`;
  the craft skills require that core skill beside them and say so in SKILL.md.
- A port preserves, on realistic inputs, everything a caller evaluates: JSON structure and
  keys, numeric spelling where it is contractual, stdout/stderr, exit codes and error lines.
- Compare the original and the port on the same realistic fixtures.
- Exotic inputs that JavaScript/Bun cannot reasonably reproduce may differ only when the
  affected skill's `scripts/README.md` explains each difference concretely and tests it.
- Do not spend three review rounds matching Python internals that no documented or realistic
  caller observes.
- Reuse `script-src/lib/argparse.ts` (argparse usage, help, errors, exit 2) and
  `script-src/lib/python.ts` (`json.dumps`, code-point sort, casefold, OS error names,
  fsdecode/fsencode) before writing new helpers. Declare what cannot match (Bun eats a leading
  `--`, help wraps at 80 columns, JS number formatting) in the skill's `scripts/README.md`.
- Order per skill: map in `scripts.json`, delete the originals, edit SKILL.md (call lines,
  `compatibility`, the link to `references/scripts.md`), `build-scripts`, then `rehash` for the
  hand-edited files and the deleted ones; `check` is red in between, so it is one commit.
- Bun 1.4.5: `readdirSync` ignores `withFileTypes` together with `encoding: "buffer"` (plain
  Buffers come back). Decoding file names: `TextDecoder` drops a leading U+FEFF by default (WHATWG);
  `ignoreBOM: true` keeps it, as Python's `fsdecode` does.
- Child processes on Windows: start every console program with `windowsHide: true`.

## Commits and Changes

- Commit messages and `Changes` entries follow `getty-git-commit-style`; entries go under
  `{{$NEXT}}` until a release (`CLAUDE.md`).
- `.claude-plugin/plugin.json` has no `version`: every push to `main` reaches marketplace users.
  A release bumps `.codex-plugin/plugin.json` and stamps `Changes` in one commit
  (`bin/skills bump`); it never commits or tags (`CLAUDE.md`).
- English only in every committed file: the repository is public.
