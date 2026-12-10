# JSON output and the stream-json channel

Read when parsing a `--output-format json` result, streaming events, forcing structured
output, or holding several turns with one `claude -p` process.

## JSON output

`--output-format json` (requires `-p`) returns one object; the fields that matter:
`result` (the final text), `subtype`, `is_error`, `session_id` (feed to `--resume`),
`total_cost_usd`, `num_turns`, `stop_reason`, `modelUsage`, `usage` (token detail),
`permission_denials`. `--json-schema <schema>` puts the structured answer in
`structured_output` — absent when the run ended without one, so check before use.
`--output-format stream-json` emits events as they happen and additionally requires
`--verbose`; find each `result` event by its `type` field (a run can emit several, see
[guard-rails.md](guard-rails.md#reading-the-result-from-a-log)). `system/init` lists the
model, tools, MCP servers and `plugin_errors` / `mcp_server_errors`.

## Staying in the conversation

The single turn is a choice, not a limit. `--input-format stream-json` keeps stdin
open, so one process takes several turns and remembers the earlier ones:

```python
p = subprocess.Popen(
    ["claude","-p","--input-format","stream-json","--output-format","stream-json",
     "--verbose","--replay-user-messages","--model","claude-haiku-4-5-20251001"],
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)

def say(text):                       # one message in
    p.stdin.write(json.dumps({"type":"user","message":{"role":"user",
        "content":[{"type":"text","text":text}]}}) + "\n")
    p.stdin.flush()                  # read stdout until type == "result"
```

`--replay-user-messages` echoes each message back so the driver knows it landed;
closing stdin ends the run — keep reading stdout until the process exits.
`--include-partial-messages` streams chunks as they arrive, `--forward-subagent-text`
surfaces what its subagents say (`parent_tool_use_id` names the Agent call),
`--include-hook-events` adds hook lifecycle events. All need
`--output-format stream-json`.

## Letting a print run ask

This channel is also the one way a print run can *ask*: point `--permission-prompt-tool`
at an MCP tool of your own and every tool decision comes to the driver as a question
instead of being silently denied. When nobody will answer, `--permission-prompts none`
denies instead of waiting on that host; denials then arrive as `permission_denied`
system events.

Because the channel is a pipe, it survives ssh: [ssh-hosts.md](ssh-hosts.md).
