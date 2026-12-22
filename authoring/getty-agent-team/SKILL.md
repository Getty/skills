---
name: getty-agent-team
description: "Use when one of Getty's repos needs subagents or an agent team — setting one up, wiring skills or karr, or when .claude/agents is missing or drifted. Getty's preset for agent-construction-kit (/agent-setup, /agent-machine)."
---

# Agent team, Getty's preset

Getty's answers to the questions of the public plugin `agent-construction-kit` (the kit):
which board, who commits, which sources, bundles and skills per role, and what only
Getty's repos carry (CPAN, old house names). The procedure, the general know-how and the
check live in the kit; this skill holds only what is Getty's own.

**This skill is user-level only.** Its home is the shared library
([Getty/skills](https://github.com/Getty/skills), group `authoring/`); it runs
user-level and changes the target project. Never install or copy it into a project —
a project's `.claude/` never mentions `getty-agent-team`.

## Prerequisite

The plugin `agent-construction-kit` is installed and enabled, from whichever
marketplace: `ack-doctor` then runs in the Bash tool (the plugin's `bin/` is on its PATH).

Missing: ask the user to run these two slash commands (Claude cannot run them),
then continue in a new session:

```
/plugin marketplace add https://github.com/Getty/marketplace.git
/plugin install agent-construction-kit@getty
```

Give the marketplace as this https URL, never as `Getty/marketplace`: the short form
probes SSH first, the URL needs no GitHub account or key. The install brings skilletor
along. The procedure lives in the plugin; install it first.

## Procedure

The kit runs as commands the user types: `/agent-setup` builds or checks the team,
`/agent-machine` sets up the machine and the `claude_with_*` starters. Both load this
preset themselves and take the answer sheet below; ask the user only what the sheet
leaves open. Loaded outside a command: ask the user to type `/agent-setup` (Claude cannot
start it). Verification is the kit's `ack-team check`.

## Answer sheet

- board: karr
- committer: release-manager
- committer when "the folder is a Getty hub: named <domain>-developer and coordinating the repositories beside it": main
- publish_gate: on
- outside_input: on
- settings_guard: none
- sources: getty=Getty/skills, karr=Getty/karr
- bundles: getty-house
- bundles when "dist.ini exists": getty-cpan-dist
- provider: minimax, openai, kimi, ollama, fireworks
- headless when family: on
- headless when "the folder is a Getty hub: named <domain>-developer and coordinating the repositories beside it": on

| roles | skills | when |
|---|---|---|
| worker | + `getty-perl-core`, `getty-perl-pod` | "dist.ini exists" |
| test-writer | + `getty-perl-core` | "dist.ini exists" |
| reviewer | + `getty-perl-core` | "dist.ini exists" |
| release-manager | + `getty-git-commit-style` | |
| release-manager | + `getty-perl-release-author-getty`, `perl-release-dist-ini` | "dist.ini exists" |
| doc-writer | + `getty-perl-pod` | "dist.ini exists" |

Why the sheet reads as it does:

- `publish_gate`, `outside_input` and `sources` repeat the kit's defaults on purpose: they
  hold Getty's choice if the public kit's defaults move.
- `settings_guard: none`: Getty agents work without term- or pattern-based project permission
  blockers; behavioral rules and role ownership retain responsibility for publication, releases
  and destructive work, so `.claude/settings.json` needs no dialog.
- The coordinator has no row: it stays read-only with `kanban-issues-karr-coordination`
  alone, which the kit gives it with karr; it works no card itself.
- `"dist.ini exists"`, not the signal `perl`: the kit's `perl` signal also fires on a bare
  `cpanfile`, `Makefile.PL` or `Build.PL` (applications, Rex and deploy repos), and the
  CPAN rows fit only a Dist::Zilla distribution under `[@Author::GETTY]`.
- The hub lines give name and role because the kit's `hub` condition means an area under an
  admin, not the admin; where the folder lies does not matter. Getty's hubs commit in the
  hub session and hand single-repo work to a headless run in that repo (Getty's private hub
  skill), so they need `claude-headless` and `model-routing`.

Project-specific stack skills (`getty-perl-moo`, `getty-perl-moose`,
`perl-io-async-future`, ...) are added per project when the analysis shows the code
uses them.

The bundles already ship some row skills: `getty-house` ships `getty-git-commit-style`
and `getty-git-usage`, `getty-cpan-dist` is `getty-house` plus `getty-perl-pod`,
`getty-perl-release-author-getty` and the rule `getty-cpan-release`. The rows add them to
the roles, the bundle installs them in the project's scope. `getty-git-usage` is in no
row: it loads on demand when work lands.

## CPAN specifics

- A brand-new distribution has no `dist.ini` yet, so the `"dist.ini exists"` lines would
  not apply. Tell the kit "this will be a CPAN distribution", or create `dist.ini` first
  (skill `getty-perl-distribution`).
- Commit style, `Changes` mechanics and release knowledge go into the release-manager
  alone (rows above); workers and writers leave a commit-ready tree.
- The doc-format skill is `getty-perl-pod` (`@Author::GETTY` POD commands, `# ABSTRACT`),
  not `getty-perl-release-author-getty`, which is release knowledge.
- The release-manager never pushes to a remote, tags or releases (`dzil release`) unless
  the project rules allow it (the kit's drive copy, the karr board to `origin`).

**Goes into the release-manager's body** (release audit, report and do not release):

1. `cpanfile`: every dependency declared, none declared that is not used (POD blocks
   excluded from the grep); Getty-authored dependencies pinned to their latest *released*
   CPAN version (`cpanm --info`), never to the unreleased `$VERSION` in the sibling repo.
2. `dist.ini`: version strategy consistent with `[@Author::GETTY]`; `copyright_year`
   current; `$VERSION` present in every module under `lib/`, the same literal.
3. `dzil build` clean, no missing files, no warnings.
4. `Changes` has an unreleased `{{$NEXT}}` section covering the user-visible changes
   since the last tag.

**The "pins ahead of CPAN" exception.** A coordinated family release stages pins ahead
of what CPAN knows, and an auditor not told "fixes" that every time. Record the
exception in the project's `<prefix>-core` (or `<prefix>-hazards`) skill, and name that
skill in the release-manager's body.

## Models beyond the kit's table

The kit sizes roles with `haiku`, `sonnet`, `opus` and `inherit`. `fable` is stronger
than `opus` at twice the price: for a lane whose routine load is long-horizon autonomous
work. Sizing rules: skill `model-routing`.

## Sharing a role across repos

The same agent or rule file in several repos ships through skilletor
(`agent:<name>@<source>`, `rule:<name>@<source>`, an agent and its skills in one bundle;
skill `skilletor`), never as hand copies.

## Getty's old names in an existing setup

The kit's check and its review of an existing team find the general drift. What only
Getty's repos carry, and what it becomes:

- the rule names `getty-agent-delegation`, `getty-publish-gate`, `karr-coordination`:
  now `agent-delegation`, `publish-gate`, `board-karr`, beside `engineering-discipline`,
  all from the house bundle;
- a project rules file in the old format (`… House Rules`, `Hausregeln`) with its own
  discipline list, delegation lock, karr block or release and public-issue gate: those
  are the bundle's rules now; the kit's rules file replaces it, a project-specific point
  goes to its hazards;
- `install.bundles` without `getty-house` (a CPAN distribution: `getty-cpan-dist`): add
  it, then `skilletor sync`, and publish nothing until its rules load (`publish-gate`
  among them: `.claude/rules/.local.publish-gate.md` exists);
- a read-only `<prefix>-release-checker`: replace with `<prefix>-release-manager`. An
  existing `karr-coordinator` is not drift (the kit names new ones
  `<family>-coordinator`);
- shared skills copied by hand or still hardlinked by manage-skills (skill
  `getty-skill-library`, "Old pattern").
