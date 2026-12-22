![claude](../assets/claude.png)

# Claude skills

Working with Claude itself: spawning another instance of it, talking to the
sessions already running, deciding which model any given piece of work should
run on, running sessions on a Windows host, and building plugins for Claude Code.
All five are reference skills —
nothing here is specific to one project.

## [claude-headless](claude-headless/SKILL.md)

`claude -p` runs one non-interactive turn-loop and exits, and calling it from
inside a running session works without any environment cleanup. What bites is
everything around that: a child does **not** inherit the parent's model (it reads
the saved user default), print mode cannot ask for permission so an unapproved tool
call is simply denied, and settings resolve against the **child's** cwd rather than
the parent's session.

Covers pinning the model by exact ID and verifying it from `modelUsage`, the JSON
output fields worth reading, the three ways to decide permissions before launch,
what the child inherits and how `cd` is the main lever on that, plus guard rails —
`--max-turns`, `--max-budget-usd`, resuming by `session_id`, and the fact that
background subagents a child starts are stopped ten minutes after its final result
unless `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` lifts the ceiling.

The single turn is a choice, not a limit: `--input-format stream-json` keeps stdin
open for a real multi-turn conversation, and `--permission-prompt-tool` is the one
way a print run can *ask* instead of silently denying. That channel is a pipe, so it
runs through ssh — the way to drive an agent on a host whose Claude is somebody
else's login. And a `-p` child is not
isolated — it is a full session that shows up in `claude agents` and can message
the session that started it.

**Load when** running Claude Code headless, driving a child over several turns, or
when a nested run hangs, denies a tool, or picks the wrong model.

## [claude-cross-session](claude-cross-session/SKILL.md)

One session starts another and holds a real conversation with it — over a unix
domain socket per process on one machine, over Remote Control across machines,
with the transcripts kept by Claude Code. No protocol to implement, no adapter to
install; ACP and a custom MCP server are for the different job of attaching an
*editor*.

Covers `claude --bg` in a chosen directory (the cwd is the whole inheritance lever,
and the provider wrappers work), the trap that the id managing a session is not the
name addressing it — `claude agents --json` gives one, `ListAgents` the other —
`SendMessage` and the reply that arrives on its own, `notify_when_idle` instead of
polling, the `attach`/`logs`/`stop`/`rm`/`respawn` life cycle, and the two ways a
background session goes quiet or never starts: an untrusted directory failing at
launch with `Workspace not trusted`, and `state: blocked` waiting for a permission
decision nobody gives.

Across machines it also draws the line that surprises people: reach is keyed to the
Claude account through Remote Control, never to network reachability. A host you can
ssh into shows you nothing by itself, and starting an agent over there is plain ssh
plus a `--bg` session that connects to Remote Control only when asked or with
auto-connect on.

**Load when** starting an agent in another directory or on another host, messaging
another session, or when a background session sits there doing nothing.

## [claude-sessions-windows-host](claude-sessions-windows-host/SKILL.md)

What goes wrong when the sessions run on a Windows machine and the caller drives
them over ssh or `localhost`, Hermes with `hermes-claude-code-sessions` above all.
It adds to that plugin's own skill and leaves the host setup to it.

Covers the unreachable background daemon and the elevated `daemon stop --any` that
needs the user's consent, `claude -p` as a way round the daemon, a start hanging in
the project MCP dialog, late stuck notices, flashing console
windows (open) and a missing Hermes Desktop plugin half. Observed on one machine and
one version, and labelled as such.

**Load when** starting or watching Claude Code sessions on a Windows host, or when
`claude --bg` says the background service did not become reachable.

## [model-routing](model-routing/SKILL.md)

Route work by the **hardest single dimension it routinely hits** — never by size,
volume, or average difficulty. A 2000-record extraction is fast-tier work; a
three-line auth diff is strong-tier work.

Gives the four-tier ladder with a cache of current model IDs and prices, the six
dimensions that decide the tier (spec clarity, judgment depth, cost of error,
verifiability, context breadth, novelty), and the effort dial as the second knob —
a strong model at low effort keeps its judgment, a dropped tier does not. Then the
patterns that make work route cheap: the sandwich (strong writes the spec, fast
executes, strong verifies), separating generation from verification, and sizing
agent roles so a lane that spans two tiers becomes two lanes.

**Load when** choosing a model for a subagent, headless run or workflow stage, or
setting an agent's `model:` field.

## [claude-code-plugin-engineering](claude-code-plugin-engineering/SKILL.md)

A plugin is packaging, not behaviour: it bundles components into one installable
unit, and each component keeps its own execution semantics. Instructions do not
become enforcement by being shipped in a plugin, and four competing ways of doing
one action are three too many. The skill starts from the observable contract —
trigger, input, result, authorized effects, failure path — and picks the smallest
mechanism that meets it.

Covers the choice between skill, command, subagent, classic JSON hook, MCP server,
LSP configuration, in-process mod, workflow, monitor and channel; manifest and
layout rules; `userConfig`, secrets and persistent state; the hook contracts down
to stdin, exit codes and structured decisions; and mods as an API distinct from
classic hooks — one `modules` entry in `hooks/hooks.json`, `register(on, options)`,
types generated for the installed build.

Then the part behind most "works in my checkout": declared, cached and active are
three independent states, and a cached install carries only what sits inside the
distributable root. Marketplaces and versioning, permissions and trust, portability
across CLI, IDE, Desktop and cloud sessions, and testing layer by layer fill the
rest — 22 references, loaded one decision at a time, on a dated knowledge
checkpoint. Recheck anything version-sensitive against the target build.

**Load when** designing, building, testing or distributing a Claude Code plugin,
choosing between hook, mod, MCP and skill, or when a plugin validates and installs
but does not load or behave.
