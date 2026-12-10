---
name: getty-developer-hub
description: "Use when setting up or working in one of Getty's `<domain>-developer` hub repos — a coordination hub for a family of repos under ~/dev — when work on several repos needs one place for specs, briefs and findings, or when deciding which hub owns a repo or task."
---

# Getty's developer hubs

A hub is a repo `~/dev/<domain>-developer` that coordinates a **family of repos** and
holds **no product code**: steering, specs, plans, findings, cross-repo tools and the
karr board of campaigns that belong to no single repo. The result flows into the
product repos, nothing else does. Take the structure from the nearest sibling:
`ls -d ~/dev/*-developer`. The hubs are peers: none is the master of the others.

## Which hub

[references/hubs.md](references/hubs.md) lists every hub, the repos it coordinates and the
tools only it has. A task goes to the hub that lists the repo; another hub's request
is a card on that hub's board. Read it before dispatching across families.

## Hubs and the kit's admin

`agent-construction-kit` (the kit, `/agent-setup`) calls a folder that steers others an
**admin**: rules header `shape=hub`, a table `AREAS` with one row per steered repo, and a
project skill `<prefix>-hub` in place of `<prefix>-core`. `/agent-setup` builds an admin
only in hub mode, and only when its plan names one; typed in a hub's own folder it builds a
project team (`shape=project`, no `AREAS`). How a Getty hub becomes such an admin is open
until the pilot (hub card `agent-developer k21`). Where Getty's hubs differ from the kit's
admin:

- **Peers side by side.** Each hub steers its own family; no admin or `~/assistant` sits
  on top of them. When `/agent-setup` offers one over the hubs, answer no.
- **The family:** a hub with an `AREAS` file keeps its family there, and `CLAUDE.md` and
  the register point to it; a hub without one keeps the family table in `CLAUDE.md`.
- **Delegation** has one way the kit's admin lacks: a hub agent working in a family repo
  on a finished brief (way 2 below).

## Layout

```
CLAUDE.md          purpose, the family, what goes where, delegation, karr
AREAS              the family, one row per repo (the kit's format), once the hub is an admin
docs/specs/        specs and plans
docs/briefs/       one brief (and its report) per dispatched task
docs/*.md          findings: the command, its output, the conclusion
bin/               tools that span several repos
.claude/           agents/, rules/, skills/<prefix>-hub, settings.json, skilletor.json
```

`CLAUDE.md` carries these sections, in this order: purpose; the family (a table: repo,
what, language, branch, roles in its `.claude/agents/`; with `AREAS` only what the table
adds to it); what belongs where; delegation; karr. Hub text is German; a product repo's
README, CHANGELOG and comments follow that repo's own language.

## What goes where

- **Hub:** specs, plans, run and campaign logs, briefs and reports, measurements,
  multi-repo tools.
- **Product repo:** code, tests, its docs, its skills and rules, `Changes`.
- A fix to a product repo is tracked on the hub's board when the campaign is the
  hub's; the product repo's own work stays on its own board. A commit in the product
  repo names the card as `<hub> k12`, never `#12`.

## Delegation

Work in a family repo goes from the hub to that repo's team or to a hub agent, never to
`general-purpose`. Pick the way by the work:

1. **Work that concerns one repo** (a project or a library): a headless run in that repo
   is clearly preferred: it works with the repo's own team, rules and skills (skill
   `claude-headless`; longer work as a background session there, skill
   `claude-cross-session`). Start it with `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`:
   otherwise a print run stops its background agents ten minutes after its last turn. It
   gets a card on the repo's board or a brief file, and Getty's yes for the run (repo,
   permission mode, that it costs), unless the hub's `CLAUDE.md` grants a standing yes
   (agent-developer's does, section "Delegation"). The repo's team commits locally by its
   rules; the hub reads the result from that board, commit and report.
2. **A hub agent** (the hub's worker or reviewer; agent-developer has one worker per host,
   `claude-code-worker` and `hermes-worker`) only with a finished brief: what
   to do is settled. The dispatch names the repo, a role from that repo's
   `.claude/agents/`, a brief file and a report file. The implementer leaves a
   commit-ready tree; the reviewer changes nothing. Commits, pushes, probe runs and karr
   moves stay with the hub session.
3. **The same change in many repos** (the teams onto a new kit version, a retired plugin
   out, a shared skill renamed): the hub's **bulk job**, in one go, not each repo's team
   for itself. It runs as the kit lays it down (skill `agent-setup`,
   `references/more/admin-bulk-job.md`): the message before it, Getty's one yes for its
   scope, the checks per repo, who commits. Getty's own: its areas are the family repos, the rows of `AREAS` or, while the hub has
   none, of the family table in `CLAUDE.md`; the job's card is on the hub's board.

## Rules that hold in every hub

- **Measure, then claim.** A statement counts once the command and its output are in
  `docs/`. A finding derived from code only says so.
- **Decisions belong to Getty.** Where two ways are open, deliver the finding and a
  recommendation, then ask.
- **No push, tag or release of a product repo** without Getty's word (rule
  `publish-gate`). Hub commits are free; the hub's own push needs a standing yes that its
  `CLAUDE.md` or memory records, its board sync never waits (rule `board-karr`). A change
  in a product repo is committed locally, on a branch if the campaign says so.
- Board cards are named `k12`.

## Creating a hub

The team, rules, board, skilletor config and settings come from `/agent-setup` (the user
types it) with the preset `getty-agent-team`; `AREAS` only where it builds the hub as an
admin, open until the pilot ("Hubs and the kit's admin"). What Getty adds:

1. The folder is `~/dev/<domain>-developer`; the layout above, `CLAUDE.md` in German.
2. The source `developer-fleet` and its skill `getty-fleet`, as
   [references/hubs.md](references/hubs.md) says.
3. Remote on the private forge the sibling hubs use (`git -C ~/dev/perl-developer remote
   get-url origin` shows host and owner): `fj --host <forge> repo create -P -d "<text>"
   <name>` (the name without owner, private), then `git remote add origin` with the
   sibling's URL, its repo name replaced. `fj ... -r origin` fails on a repo with no
   commit yet.
4. A row in [references/hubs.md](references/hubs.md) (in `~/dev/skills`), committed and
   pushed, then `skilletor sync` in the hubs.
