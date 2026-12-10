---
name: codex-headless
description: "Use when running Codex non-interactively — codex exec, JSONL events, resuming a thread, sandbox settings, a review run, plugin hooks that do not fire, or an exec run that hangs on stdin or refuses a model."
---

# Headless Codex

`codex exec "<prompt>"` runs one non-interactive session and exits. Facts below
verified against codex-cli 0.153.4 with probes; when a flag misbehaves,
`codex exec --help` is the authority for the installed version. `-p` here is
`--profile`, not print.

## The stdin trap

`exec` takes its prompt from an argument **or** from stdin, and announces
`Reading additional input from stdin...` either way. With a prompt already given
and stdin left as an open pipe that never closes, it waits on that pipe. Close
it and the run is unambiguous:

```bash
codex exec --json -s read-only "Antworte mit genau einem Wort: PONG" < /dev/null
```

Piping deliberately is the other half of the same rule: with a prompt argument
*and* piped stdin, the pipe is appended as a `<stdin>` block.

## JSONL events

`--json` prints one event per line. The shape that matters:

```json
{"type":"thread.started","thread_id":"01a25e1c-cc2f-78e1-8c42-11f028ec24e9"}
{"type":"turn.started"}
{"type":"item.completed","item":{"id":"item_0","type":"agent_message","text":"PONG"}}
{"type":"turn.completed","usage":{"input_tokens":15187,"cached_input_tokens":12032,
 "cache_write_input_tokens":0,"output_tokens":6,"reasoning_output_tokens":0}}
```

Take the answer from the `agent_message` item, the cost from `turn.completed`,
and **the `thread_id` from `thread.started`** — that id is the handle for
everything below. Failures arrive as `error` and `turn.failed`, both carrying
the provider's message, and the exit code is 1. An `item.completed` of type
`error` can also be a warning in a run that succeeds. `-o <file>` writes just the
final message to a file, and `--output-schema <file>` constrains it.

## Where it runs and what it may do

- `-C/--cd <DIR>` sets the working root; `--add-dir` adds writable directories.
- **Codex expects a git repository** and stops outside one — `--skip-git-repo-check`
  when that is deliberate.
- `-s/--sandbox` is the permission dial: `read-only`, `workspace-write`,
  `danger-full-access`. Without it the config's `sandbox_mode` applies.
  `--approve-for-me` routes approvals through automatic review under
  `workspace-write`; `--dangerously-bypass-approvals-and-sandbox` drops both and
  belongs only in an externally sandboxed environment.
- `--ephemeral` keeps the run out of the session files;
  `--ignore-user-config` and `--ignore-rules` narrow what is loaded.
- A review that must not touch the tree: `codex exec -s read-only -o
  "$TMPDIR/review.md" "<what to review and against what>" < /dev/null` — `-o` is
  written by the CLI, not the sandbox, so point it outside the checkout — or the
  built-in `codex exec -s read-only review --uncommitted | --base <branch> |
  --commit <sha>`.

## Models

`-m/--model` takes the provider's own id, and the account decides what is
allowed: `codex debug models` prints the catalog this login sees (slugs with
`visibility: list` are the selectable ones). A model outside it fails the turn —
on a ChatGPT login with *"not supported when using Codex with a ChatGPT account"*
(`model_not_in_accessible_catalog`), after an `error` item about missing model
metadata that looks harmless and is not. Leave `-m` off to take the configured
default unless a specific model is the point. `--oss` with `--local-provider
lmstudio|ollama` runs against a local provider instead.

## Plugin hooks need trust

An installed and enabled plugin's hooks do **not** run in `exec` until they are
trusted, and nothing in `--json` or stderr says they were skipped. Two ways:

- `--dangerously-bypass-hook-trust` for one invocation (each hook group then logs
  an `error` item naming the flag) — only for automation that vets the hooks itself.
- Persisted trust, the entry `/hooks` writes: over `codex app-server`, `hooks/list`
  gives each hook's `key`, `currentHash` and `trustStatus`, and `config/batchWrite`
  with keyPath `hooks.state`, `upsert`, `{"<key>": {"trusted_hash": "<currentHash>"}}`
  sets it (hub-measured on 0.153.4; the key contains dots, so do not spell it into the
  keyPath). Only for hooks the user reviewed and asked to trust.

The hash covers the hook definition, not the script it runs; detail, sources and the
documentation it contradicts: skill `getty-bun-integration`,
`references/codex.md`, "Review trust and activation".

## Continuing a thread

```bash
codex exec resume <thread-id|thread-name> "<next prompt>" --json < /dev/null
```

The thread keeps its id and its memory — turn two still knows what turn one was
told. `--last` picks the most recent recorded session; `codex exec fork` starts
a new thread from an old one.

**A resume does not keep the thread's sandbox.** `-s/--sandbox` and `-C/--cd`
go before `resume` (`codex exec -s read-only -C <dir> resume <id> …`), never
after it; without them a resumed turn runs under the config's `sandbox_mode`.
Measured: a thread created with `-s read-only` wrote a file on resume under a
`workspace-write` default; with `-c sandbox_mode='"read-only"'` on the resume the
write failed. Pin the sandbox on every resume, that way or with `-s` before
`resume`, and run it from the thread's directory.

It needs `--skip-git-repo-check` just as much as `exec` does: outside a
repository a resume stops with `Not inside a trusted directory and
--skip-git-repo-check was not specified` — on stderr, exit 1, so a script
filtering for JSON events sees an empty run and no reason.

## Related

- `codex-cross-session` — reaching a thread that already exists: `codex queue`,
  the shared app-server daemon, and driving Codex on another host.
- `claude-headless` — the same job for Claude Code, with a genuinely different
  permission model and a bidirectional stdin channel Codex has no equivalent
  for.
