# CLAUDE.md

This repo is the **source of truth** for Getty's shared skills. Consuming projects
install copies with skilletor from the git URL (`https://github.com/Getty/skills.git`),
on this machine too: never as a `local` source.

## Editing skill files

Files here are plain files — `Edit` and `Write` are fine. A change reaches a consumer
after commit and push, at its next `skilletor sync` (one runs at session start). To try
it in one repo before that: a `local` entry in that repo's `.claude/skilletor.local.json`,
temporary and never committed (skill `getty-skill-library`). Edit here, never the
installed copy in a consuming repo: sync overwrites it.

```bash
stat -c '%h' <group>/<skill>/SKILL.md   # 1 = plain file
```

A count above 1 means a manage-skills hardlink survived somewhere, and an edit here
changes that copy too. Say so, and clear it as skill `getty-skill-library` describes
under "Old pattern".

## Layout and rules

- `<group>/<skill-name>/SKILL.md` (+ optional `references/`, `templates/`).
- Placement, naming (`getty-` prefix semantics), grouping: skill `getty-skill-library`.
- Writing or reworking skill content: skill `skill-authoring`; shrinking or merging:
  skill `skill-compressor`. These are linked in `.claude/skills/` and load on demand.

## When skills change

- Update the group `README.md`, the group table in the root `README.md` and the skill
  table in `docs/skills.md` — hand-maintained.
- Any skill added, renamed or moved → add or fix its path in the `skills` array of
  `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json` by hand. The grouped
  layout lists each skill individually, and skilletor finds the skills through that
  array — an unlisted skill cannot be installed. Then `claude plugin validate .` (a
  root-CLAUDE.md warning is expected; don't use `--strict`).
- `bin/skills check` verifies all listings at once (see "The manager"); run it before
  committing. It replaced the Perl `bin/check-listings`; its cases live in
  `ts/test/check.test.ts`.
- CI: `.github/workflows/ci.yml` runs on push and pull_request: `bin/skills check`,
  `bun run typecheck`, `bun run test`, `bun run check-dist` on the pinned Bun the starter
  installs (`getty-bun.sh ensure`). It skips `check-starters` and `claude plugin validate .`:
  run those locally before a release.
- CI downloads the latest agent-bun-runtime installer to a temporary file and runs
  `bin/skills check-launcher-pin <installer>`; a Bun-pin drift or unreadable download emits a
  GitHub Actions warning and exits 0.
- The Claude Code plugin takes its version from the commit: `.claude-plugin/plugin.json`
  carries no `version`, so every push to `main` reaches marketplace users with
  auto-update. A release bumps `version` in `.codex-plugin/plugin.json` and stamps the
  version line in `Changes` in the same commit (format: skill `getty-git-commit-style`).
  Until then an entry goes under `{{$NEXT}}`.
- Renames ripple: consuming repos reference skills by name in `install.skills` of their
  `skilletor.json`, in the `skills:` of agents and in `CLAUDE.md` files. Flag every rename in
  your summary.

## Repo conventions

- Commit messages and `Changes` entries follow skill `getty-git-commit-style`; landing
  and pushing follow `getty-git-usage` (both linked in `.claude/skills/`). English
  skill content; never commit or push unasked.
- `.claude/skills/` holds relative symlinks into the groups — the repo dogfoods its own
  skills. Consumers are unaffected: skilletor skips symlinks.

## The manager (`bin/skills`)

TypeScript on getty-bun (agent-bun-runtime, contract `gettyBun.contractVersion: 1`, Bun
pin 1.4.5 in `package.json`). `bin/skills` calls the starter `bootstrap/getty-bun.sh`,
which runs the bundled entry `dist/skills.js`; sources are `ts/`, tests `ts/test/` (and
beside the script sources in `script-src/`).

```bash
bin/skills check                         # listings, manifests, frontmatter, hardlinks, scripts, packages; exit 1 on a problem
bin/skills check-launcher-pin <installer> # warn if the latest launcher's Bun pin differs; always exit 0
bin/skills list [--group G] [--json]
bin/skills where <skill>                 # path, bundles, repos that install it
bin/skills bump minor|patch|major|X.Y.Z [--dry-run]   # .codex-plugin/plugin.json and Changes only
bin/skills consumers [--origin]          # skilletor.json of the repos under ~/dev
bin/skills build-scripts [--dry-run]     # script-src/<name>.ts -> <skill>/scripts/<name>.js, manifest hashes
bin/skills rehash <group>/<skill>... | --all [--dry-run]   # MANIFEST.json / SHA256SUMS of a package to what is on disk
```

- Skill tool scripts: one source `script-src/<name>.ts`, mapped to its skills in
  `script-src/scripts.json`; `build-scripts` writes the bundled copies (and removes orphan
  generated ones), `check` compares them with a fresh build; both need the pinned Bun once
  anything is mapped. Never edit a generated copy; commit source and copies together.
- A port preserves, on realistic inputs, everything a caller evaluates: JSON structure and
  keys, numeric spelling where it is contractual, stdout/stderr, exit codes and error lines.
- Compare the original and the port on the same realistic fixtures.
- Exotic inputs that JavaScript/Bun cannot reasonably reproduce may differ only when the
  affected skill's `scripts/README.md` explains each difference concretely and tests it.
- Do not spend three review rounds matching Python internals that no documented or realistic
  caller observes.
- `build-scripts` also writes `references/scripts.md` into each skill with scripts, rendered
  from `script-src/scripts.md.tmpl` (the one place for the getty-bun launcher's install
  lines). Each script needs a `summary` and may carry `usage`, the argument part on one line
  (`<project> [--max-files N]`), shown on the page in place of `[args…]`; `usedBy` lists skills of the
  same group that call it from its one core skill (storytold); `external` lists scripts that
  stay Python, Perl or Bash, with what they need (`requires`). The SKILL.md names only the
  command and links the page (a Markdown link).

- `bump` needs entries under `{{$NEXT}}` and a manifest version equal to the newest line
  of `Changes`; it never commits or tags (release commit and tag: skills `getty-git-usage`
  and the hub's decision).
- `check` also verifies skill packages: for a skill with `MANIFEST.json` or `SHA256SUMS`, each
  listed file exists with the right hash (and `bytes`) and every file is listed (`excluded`,
  bytecode caches and the manifests aside). Relative Markdown links resolve in every skill and
  stay inside it, except under `templates/` (relative to where a template is copied); every
  `*.json` in a skill parses; symlinks and private keys in a skill are reported; hashes are
  lower-case hex. An edit to a hashed package needs `bin/skills rehash <group>/<skill>`
  (`--dry-run` first) in the same commit; generated `scripts/*.js` stay with `build-scripts`.
- After a change in `ts/`: `bun run build` and commit `dist/` (`bun run check-dist` compares
  it with a fresh build), `bun run typecheck`, `bun run test`. `bun` is the pinned one
  (`~/.getty/runtimes/bun/1.4.5/<target>/bin/bun`), never an installed other version.
- `bootstrap/getty-bun.{sh,ps1}` are the renders of `getty-bun-install` for Bun 1.4.5 at
  agent-bun-runtime `v0.3.4` (`.claude/skilletor.json`); after `skilletor trust
  agent-bun-runtime && skilletor sync --scope project`, `bun run check-starters` compares
  them with the render. Never edit a pin block by hand.
- `bin/`, `bootstrap/`, `dist/`, `docs/`, `script-src/` and `ts/` sit in the plugin root and ship
  with it; none is a skill and no manifest lists them. Never put a `README.md` into `docs/` or
  `script-src/`: the manager counts every top-level directory with one as a skill group.
- `SessionStart` runs `getty-bun.sh ensure` (`.claude/settings.json`), so the pinned Bun is
  there before the first `bin/skills`.

## The agent team

Start Claude in this folder. The session you talk to hands the work to the right agent.

- `skills-worker`: ports skill scripts to TypeScript on getty-bun and edits skills, their
  references, the manager, listings and manifests.
- `skills-reviewer`: checks each finished card independently, a port against its Python
  original, and runs the checks itself.
- `skills-release-manager`: commits reviewed work, writes its `Changes` entry and checks a
  release on request.

`OWNERS` is the authoritative write-path map. Work is tracked with karr (`karr board`); rules in
`.claude/rules/skills-rules.md`. Nothing is pushed, released or posted without your word,
unless the project rules allow it: the karr board, which goes to `origin` with every change.
