---
name: claude-headless
description: "Use when running Claude Code headless — claude -p, JSON output, claude calling claude, or a nested run that hangs, denies a tool, picks the wrong model, or ends before its background agents finish."
---

# Headless Claude Code

`claude -p "<prompt>"` runs one non-interactive turn-loop and exits. Calling it from
inside a running Claude Code session works — no environment cleanup needed. Facts below
verified against claude 2.1.341 and its docs (code.claude.com/docs/en/headless); when a
flag misbehaves, `claude --help` is the authority for the installed version.

## Matching the parent's model

A child does **not** inherit the parent session's model — it reads the saved user
default (`~/.claude/settings.json`, key `model`; this is where `/model` saves). To
guarantee the same model, pass it explicitly and verify:

1. The system prompt's environment block states the exact model ID — e.g.
   `MiniMax-M3-512k`, or `claude-opus-5-5` when on Claude. No environment variable
   carries it.
2. Pass `--model <exact-id>` using that **exact string**, verbatim. Do not substitute
   an Anthropic-family alias (`fable`, `opus`, `sonnet`, `haiku`) when the parent is on
   a different provider; those aliases resolve inside the Anthropic namespace only, and
   would silently swap the model.
3. Verify from the output: with `--output-format json`, the `modelUsage` object is
   keyed by the model ID that actually ran — assert it is the one you asked for.

```bash
claude -p "Reply with exactly one word: PONG" \
  --model MiniMax-M3-512k --output-format json \
  | jq -er '.result, (.modelUsage | keys[0])'
```

**Default to the model you're already on.** Switch to `fable` / `claude-fable-5-2` only
when the run's task sits at the frontier tier of skill `model-routing` — it is the most
expensive slot, and a one-shot `-p` call on it writes a fresh cache before it even
answers. The system prompt's "alternative models" list is the switch menu; your current
model is often *not* on it when it belongs to another provider. Pick the cheapest tier
appropriate for the task, priced by that provider's rate card, not Claude's.

## Permissions — decide before launch

A print run cannot ask a person. With no mode set anywhere, `-p` starts in Manual mode,
and a call that needs approval is denied (`permission_denials` in the JSON), so the run
limps or stops instead of prompting. A `permissions.defaultMode` in the settings the child
loads also applies. Choose one:

- `--allowedTools "Bash(git *),Read,Edit"` — pre-approve exactly what the task needs
  (permission-rule syntax; the deny syntax is `--disallowedTools`).
- `--permission-mode <mode>` — `manual`, `auto`, `dontAsk`, `acceptEdits`, `plan`,
  `bypassPermissions`.
- `--dangerously-skip-permissions` (= `bypassPermissions`) — only where the user has
  approved running without prompts: an isolated environment (container, throwaway VM),
  or a repo whose owner made it standing practice for these runs.

A run that should ask instead needs the stream-json channel and
`--permission-prompt-tool`: [references/stream-json.md](references/stream-json.md). An
unattended run that has such a host but nobody behind it: `--permission-prompts none`.

## What the child inherits

Settings resolve against the **child's cwd**, not the parent's session: managed → user
(`~/.claude/settings.json`) → project (`.claude/settings.json`) → local
(`.claude/settings.local.json`), plus the cwd's `CLAUDE.md`, skills, agents, hooks, MCP.

- Run the child in the directory whose context it should have; `cd` is the main
  inheritance lever. `-p` skips the trust dialog: the project's hooks and `.mcp.json`
  servers run even in a folder nobody trusted — point it only at repos you trust.
- `--setting-sources user,project,local` narrows which scopes load; `--settings
  <file-or-json>` injects overrides. A settings file that fails validation is silently
  ignored under `-p`.
- `--bare` skips hooks, plugins, MCP, CLAUDE.md discovery, background tasks and the
  peer inbox, and authenticates **only** with `ANTHROPIC_API_KEY` or an `apiKeyHelper`
  — on a subscription login it fails. Pass what it needs explicitly
  (`--append-system-prompt`, `--mcp-config`, `--agents`, `--plugin-dir`).
- Session-scoped state of the parent (its model, its conversation) never transfers;
  context the child needs goes into the prompt, the system-prompt flags, or files.

## A run must outlive its agents

After the last turn a `-p` run waits for background work it started: background commands
of the main conversation until they exit, but background **subagents and workflows only
10 minutes**. Then it stops them, drops their partial results and ends, with
`Background tasks still running … stopping them` on stderr.

- Start every run that may delegate with `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` (no
  cap), and tell it in the prompt to keep its agents in the foreground and not to end
  its turn before every agent has reported.
- A run that ended early still has its transcript: `claude -p --resume <session-id>
  "<what is left; keep agents in the foreground>"`, same env. Put the recovery
  instructions in that prompt — a changed `--append-system-prompt` does not reach a
  resumed conversation (the system prompt is recorded on its first request).
- Waiting on a detached run, parsing its log, process matching: see
  [references/guard-rails.md](references/guard-rails.md).

## The child is a peer

A `-p` child is a full session, not an isolated command. It appears in
`claude agents --json` as `kind: interactive`, named after its directory, and can call
`ListAgents` and `SendMessage` to reach the session that started it and every other
session on the machine — unless it runs `--bare` (no inbox). A child in
`bypassPermissions` holds messages from prompting sessions and drops them after five
minutes; see `claude-cross-session` for `crossSessionInbound`.

## Read on demand

- JSON result fields, `stream-json` output, `--json-schema`, several turns in one
  process over stdin (the single turn is a choice, not a limit), a print run that
  asks: [references/stream-json.md](references/stream-json.md).
- An agent on another host over ssh — somebody else's login, a Windows host, the
  base64-wrapped remote command: [references/ssh-hosts.md](references/ssh-hosts.md),
  with the channel from [references/stream-json.md](references/stream-json.md).
- Bounding a run, resuming or continuing it, signals, waiting on a detached run,
  reading its result from a log, recursion detection:
  [references/guard-rails.md](references/guard-rails.md).

## Related

- `claude-cross-session` — when you do not want a result but a counterpart: starting a
  session elsewhere with `claude --bg` and talking to it while it runs.
- Subagents *within* a session come first: an agent's top-level `skills:` list loads
  each skill's full text when the subagent starts (documented,
  code.claude.com/docs/en/sub-agents; team setup: plugin `agent-construction-kit`,
  `/agent-setup`). Reach for headless spawning only when a separate process is genuinely
  needed: clean context, different cwd, CI, or another program driving Claude.
