# Contributing

## Where a skill lives

Skills installed with [skilletor](https://github.com/Getty/skilletor) live in
whichever repo owns them — a Perl module keeps its Perl skill, a Kubernetes cluster repo
keeps its cluster skill. This repo holds the rest: knowledge that applies across many
projects and has no single home of its own.

**The rule: a skill lives here only as long as nothing else claims it.** The moment a
skill belongs to one specific project, it moves there and this repo drops the link.

## Name a skill

`getty-` prefixed skills **prescribe** — a house convention chosen over other valid
options, or the API of Getty's own software. Unprefixed skills are **reference** —
documentation of how a public tool or protocol behaves, equally true for anyone.
The full naming and placement rules are themselves a skill:
[getty-skill-library](../authoring/getty-skill-library/SKILL.md).

## Add a skill

Write it where it's used first. Only pull it in here once a second, unrelated project
needs the same knowledge — that's the signal it has outgrown a single home. The
workbench for that is the [authoring group](../authoring/README.md): `skill-authoring`
for the content, `getty-skill-library` for placement, naming, and the way an edit
reaches its consumers.

A skill has to be listed in four places — its group README, the group table in
[README.md](../README.md#whats-in-it), the skill table in [skills.md](skills.md), and
both plugin manifests.

## Check the listings with `bin/skills`

`bin/skills check` holds the listings against the directories and names what is
missing, adds frontmatter, hardlink and manifest checks, and exits non-zero, so it fits
a hook or CI. The same tool lists the skills (`list`, `where <skill>`), shows which
repos install from here and at which ref (`consumers`) and makes the release edit
(`bump`, no commit, no tag). It is TypeScript on
[getty-bun](https://github.com/Getty/agent-bun-runtime): `bin/skills` runs the committed
bundle `dist/skills.js` through `bootstrap/getty-bun.sh`; [CLAUDE.md](../CLAUDE.md) has
the details.

## Edit a skill

Consumers hold installed copies, not these files. Edit a skill here, and a consuming
project picks the change up at its next `skilletor sync`; an edit made to the installed
copy is overwritten by that same sync. `getty-skill-library` has the details.
