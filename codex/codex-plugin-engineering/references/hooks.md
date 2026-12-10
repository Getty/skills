# Lifecycle hooks

Read the selected event contract before implementing a handler. Do not infer behavior from a familiar Claude event name or a field accepted by a parser.

Contents: [Input](#input-contract), [example](#original-configuration-and-response), [outputs](#output-and-failure-contract), [PreToolUse context](#context-from-pretooluse), [trust](#trust), [engineering](#engineering-procedure).

codex-cli 0.153.4 knows `SessionStart`, `SessionEnd`, `SubagentStart`, `SubagentStop`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PreCompact`, `PostCompact`, `Stop`, and `Interrupt` (source-read at openai/codex `3d2ee51` = `rust-v0.153.4`, `codex-rs/hooks/src/schema.rs:101-125`). The docs also list `PreModelRequest` and `PostModelRequest`, which that build does not have: check the target build before using a documented event. Command and MCP-tool handlers run; `prompt` and `agent` handlers are parsed but skipped. Matching command handlers can run concurrently. [Hooks](https://learn.chatgpt.com/docs/hooks)

A command handler can set `commandWindows` (used instead of `command` on Windows), `timeout` in seconds, `async`, `statusMessage`, and `additionalContextLimit` (see below). Codex sets `PLUGIN_ROOT` and `PLUGIN_DATA`, plus `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA` for compatibility (docs; `commandWindows`: `discovery.rs:503-517`).

## Input contract

A command receives one JSON object on stdin. Relevant documented fields are:

| Field | Type / applicable events |
|---|---|
| `session_id` | String; subagent events use the parent session ID |
| `transcript_path` | String or null; do not assume a stable transcript file format |
| `cwd` | Working-directory string |
| `hook_event_name` | Event-name string |
| `model` | Active model string, Codex extension |
| `turn_id` | String on turn-scoped events |
| `permission_mode` | String on `SessionStart`, tool/prompt, subagent, `Stop`, and `Interrupt` events; not universal |
| `tool_name`, `tool_input` | Tool events; canonical tool name and JSON arguments |
| `tool_use_id` | Tool-call ID on `PreToolUse` and `PostToolUse` |
| `tool_response` | JSON tool result on `PostToolUse` |

For Bash and `apply_patch`, inspect `tool_input.command`; MCP input contains the tool arguments. Do not assume `tool_input.description` exists. [Common and event-specific inputs](https://learn.chatgpt.com/docs/hooks#common-input-fields)

## Original configuration and response

A plugin can use default `hooks/hooks.json`; OpenAI-specific overrides and path rules follow [packaging](https://developers.openai.com/plugins/build/plugins).

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "^mcp__release_records__apply_release_change$",
        "hooks": [
          {
            "type": "command",
            "command": "python3 \"${PLUGIN_ROOT}/hooks/check_release.py\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

Resolve the actual exposed tool name before using that matcher. An original denial response is:

```json
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny",
    "permissionDecisionReason": "The change lacks a reviewed release identifier."
  }
}
```

## Output and failure contract

| Handler result | Documented meaning |
|---|---|
| Exit `0`, empty stdout | Successful no-op; continue |
| Exit `0`, supported JSON | Interpret the selected event's fields |
| `PreToolUse`: exit `2` + stderr | Deny the pending supported tool; stderr provides the reason |
| `PostToolUse`: exit `2` + stderr | Replace the completed tool's result with feedback; no rollback |
| `Stop` / `SubagentStop`: exit `2` + stderr | Request continuation; it does not mean “reject the completed turn” |
| Plain text stdout | Added context for session/subagent start and prompt submission; ignored by tool events; invalid for `Stop`, `SubagentStop`, and `Interrupt` |

`PreToolUse` JSON uses `hookSpecificOutput.permissionDecision`. `deny` needs a non-blank `permissionDecisionReason`; `allow` is valid only together with `updatedInput` (a rewrite: a string `command` for Bash and `apply_patch`, the replacement arguments otherwise); `allow` alone, `updatedInput` without `allow`, and `ask` are unsupported (`hooks/src/engine/output_parser.rs:441-480`). To let a call through, return nothing. `PermissionRequest` uses `hookSpecificOutput.decision.behavior` with `allow` or `deny`; no decision preserves the ordinary approval flow. [Event output contracts](https://learn.chatgpt.com/docs/hooks#pretooluse)

Treat unsupported output carefully: `PreToolUse` fields such as `permissionDecision: "ask"` or `continue: false` fail the hook and allow the tool to continue. `PermissionRequest`'s reserved rewrite fields instead fail closed. Do not use one generic output object for every event.

Command timeouts use seconds and default to `600`; `SessionEnd` and `Interrupt` default to one second and are limited to three. Background hooks cannot block, approve, rewrite, or continue the triggering operation. [Background execution](https://learn.chatgpt.com/docs/hooks#run-hooks-in-the-background)

Hooks fail open: the docs say a `PreToolUse` error, timeout or malformed response can let the tool run, and they name no setting that turns a failure into a denial (unlike Claude Code's `onFailure`). Test those exact cases on the target release; never substitute “the hook failed” for an explicit denial. MCP-hook missing-server, callback-error, timeout, and malformed-response cases can leave the operation running. [MCP execution and managed hooks](https://learn.chatgpt.com/docs/hooks#mcp-tool-hooks)

## Context from PreToolUse

`PreToolUse` can return `hookSpecificOutput.additionalContext` without a decision. Codex records it as a developer-role message when the hook returns: after the model's tool call and before the tool result, not inside the result (`core/src/hook_runtime.rs:184-217`; `core/src/context/hook_additional_context.rs`; source-read at `3d2ee51`). Context past about 2,500 tokens is saved under `<temp_dir>/hook_outputs/` and the model gets a head-and-tail preview with the path; the handler's `additionalContextLimit` changes the threshold, `0` removes it (`hooks/src/output_spill.rs:12`, docs "Large hook output").

## Trust

Installing or enabling a plugin does not trust its hooks. Trust is per handler in the user's `config.toml`: `hooks.state."<key>".trusted_hash`, key `<plugin>@<marketplace>:<hooks file>:<event>:<group>:<handler>` (`hooks/src/lib.rs:113-123`, `declarations.rs:35-37`). A hook without the entry is untrusted, one whose hash differs is modified; both are skipped. The hash covers the normalized definition (event, matcher, command as written, timeout, `async`, `statusMessage`, non-default `additionalContextLimit`; `discovery.rs:775-790`), not the scripts it runs: a reinstall with changed scripts, at the same or a new version, stayed trusted and ran, while a changed `timeout` made the hook modified (executed, codex-cli 0.153.4, Linux, isolated `CODEX_HOME`). The docs' "if a plugin update changes a bundled script, Codex requires a new review" does not hold there. So the plugin's own release review is the boundary for its scripts.

The user grants trust in `/hooks` (desktop: **Review hooks**). Any app-server client can send the same request: `hooks/list` returns each hook's `key`, `currentHash` and `trustStatus`; `config/batchWrite` with `keyPath` `hooks.state`, `mergeStrategy` `upsert`, value `{"<key>": {"trusted_hash": "<currentHash>"}}` (`tui/src/hooks_rpc.rs:58-92`; executed in the same run). That is the user's review decision: write it only for definitions the user reviewed and asked to trust, or in a test's own `CODEX_HOME`. `codex --dangerously-bypass-hook-trust` runs enabled hooks for one invocation without persisted trust.

## Engineering procedure

- Capture a benign real event before writing the handler.
- Validate field types and bound input size. Keep diagnostic output distinct from protocol output.
- Test no-op, explicit denial, exit `1`, malformed JSON, unsupported fields, timeout, duplicate invocation, and simultaneous hooks.
- Check actual side effects and the returned tool result after every failure test.
- Verify matcher coverage: hosted tool paths are not universally covered, and `write_stdin` does not rerun prechecks.
- Make audit/cleanup idempotent; guard stop-hook continuations against endless loops.
- Keep critical authorization in the backend or host policy.

Do not implement shell-command policy with a naive substring blacklist. Prefer narrow structured operations. Do not advertise arbitrary call splitting, merging, loop replacement, or complete auditing merely because lifecycle hooks exist. Consult the source for managed-only policy, context limits, and remaining per-event constraints.
