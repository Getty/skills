# Guard rails and follow-ups

Read when a headless run must be bounded, continued later or kept from spawning itself,
when you wait on a run you started detached, or when you read its result from a log.

## Bounding and continuing

- `--max-turns <n>` and `--max-budget-usd <amount>` bound a runaway child; at the budget
  cap the run also stops its background work instead of waiting for it.
- `session_id` from the JSON + `claude -p --resume <session-id> "<next>"` continues
  that conversation, from any directory on the machine; `--continue` takes the most
  recent one in the cwd (not a background session that is still running).
  `--session-id <uuid>` picks the id up front. `--no-session-persistence` for
  fire-and-forget runs. Cost in the JSON of a resumed run is the conversation's total.
- `SIGTERM` exits 143 and leaves the current turn unfinished (no result recorded);
  `SIGINT` ends the turn first. A resume then starts from your next prompt.

## Background work at the end of a run

Documented (code.claude.com/docs/en/headless, "Background tasks at exit"):

| Work the run started | Waits |
|---|---|
| background command of the main conversation | until it exits or hits its time limit, then one more turn |
| background subagent or workflow | until done, at most 10 min idle (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`, `0` = no cap) |
| Monitor watch | until it times out (default 5 min) or the cap |
| MCP work moved to the background | not at all; the result is lost |

A subagent's command that moved to the background at its timeout can be lost the same
way: raise `BASH_DEFAULT_TIMEOUT_MS` above its run time. A driver using
`--input-format stream-json` keeps reading stdout until the process exits — closing
stdout stops background commands (`Nothing reads the output any more`).

## Waiting on a detached run

Prefer the pid of claude itself: `nohup claude -p … &` then `$!`, or `exec claude -p …`
as the last command of a wrapper script. When a wrapper shell stays in between,
`pgrep -f 'claude -p'` also matches that wrapper (its command line contains the
string). Anchor the pattern on the program — argv[0] is `claude` or its full path —
and pin the run with a session id you chose:

```bash
sid=$(uuidgen)
nohup bash -c "cd ~/dev/repo && CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p \
  --session-id $sid --output-format stream-json --verbose '…' > run.log 2>&1" &
sleep 2; pid=$(pgrep -f "^(\S*/)?claude -p .*--session-id $sid")
while kill -0 "$pid" 2>/dev/null; do sleep 30; done
```

`claude agents --json` lists the run too (`kind: interactive`, `sessionId`, `pid`,
`status`).

## Reading the result from a log

Select the events whose `type` is `result` and take the **last** of them; never parse
"the last line". A task notification can follow a result and start another turn
(documented), and with stderr merged into the log a hook can print a plain-text line
after it — seen with a failing `SessionEnd` hook. Match on the parsed field, not on a
line prefix: `type` is not the first key of the result object (2.1.341).

```bash
jq -R -c 'fromjson? | select(.type == "result")' run.log | tail -1 | jq -r '.subtype, .result'
```

## Recursion

Inside any Claude Code Bash call, `CLAUDECODE=1` and `CLAUDE_CODE_SESSION_ID` are set —
a script can detect it is being run *by* Claude and avoid spawning recursively by
accident.
