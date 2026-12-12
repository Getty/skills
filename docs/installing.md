# Installing in detail

The [README](../README.md#install) has the lines to install from. This page has the rest.

## The owner-name short form

An owner name on its own is enough — it resolves to that owner's `skills` repo:
`skilletor add Getty --project` adds github.com/Getty/skills as source `getty`. The
README uses the git URL instead.

## Keep the source a git URL

Also with a checkout of this repo on the machine: a change arrives after it is pushed.

## Try an unpushed change in one project

Point the source at the checkout in that project's `.claude/skilletor.local.json`
(never committed), sync, and remove the entry when done; it overrides the git source
and installs the checkout as it is, uncommitted files included:

```json
{ "sources": { "getty": { "local": "<checkout>" } } }
```

## Three distribution routes

The same files ship three ways, from one source of truth:

- as a skilletor source,
- as a plugin for Claude Code (`.claude-plugin/`),
- as a plugin for Codex (`.codex-plugin/`).

## Install the getty-bun skills

The getty-bun skills — `getty-bun`, `getty-bun-install` and `getty-bun-integration` —
moved to their owner: they live in
[Getty/agent-bun-runtime](https://github.com/Getty/agent-bun-runtime) under `skills/`,
released with the runtime they describe. A project declares that source in its
`.claude/skilletor.json`; `ref` is an agent-bun-runtime release tag:

```json
{
  "sources": {
    "agent-bun-runtime": { "git": "https://github.com/Getty/agent-bun-runtime", "ref": "v0.3.4", "path": "skills" }
  },
  "install": { "skills": ["getty-bun-integration@agent-bun-runtime"] }
}
```

Then `skilletor trust agent-bun-runtime` (a project-declared source renders nothing
until trusted) and `skilletor sync --scope project`.
