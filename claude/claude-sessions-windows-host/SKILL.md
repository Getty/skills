---
name: claude-sessions-windows-host
description: "Use when running or driving Claude Code sessions on a Windows host, over ssh or localhost, e.g. from Hermes with hermes-claude-code-sessions — claude --bg failing with \"background service did not become reachable within 45s\", a daemon pipe with connect EPERM, a claude -p background run that did nothing, a start stuck in the \"new MCP servers found in this project\" dialog, late stuck notices, flashing console windows, or a Hermes Desktop plugin half that is missing."
---

# Claude Code sessions on a Windows host

For the caller: the agent that starts and watches sessions on a Windows machine (over
OpenSSH, `localhost` included). With Hermes and the plugin `hermes-claude-code-sessions`,
the plugin's skill `claude-code-sessions` says how to work with its tools; this adds what
goes wrong on Windows.

"Observed" means: one Windows 11 PC, Claude Code 2.1.353, Hermes Desktop, a single day.
Check again on another version.

## Setup

Once per host: OpenSSH Server, key login (admin accounts use another key file), Git for
Windows, Claude Code from the native installer and logged in once, then `claude_hosts`
`add`, called first without `confirm` and again with `confirm: true` after the user's yes.
The steps and each `add` error are in the plugin skill's `references/windows-host.md`
(`skill_view`). The plugin needs no particular sshd `DefaultShell`; hand-written ssh
command lines do have shell and quoting traps: skill `claude-headless`, its ssh reference.

## `claude --bg` cannot reach the background service

Observed: `claude --bg` fails with `background service did not become reachable within 45s`
while an old transient daemon (`claude.exe daemon run --origin transient`) still holds the
pipe.

| Look at | Seen then |
|---|---|
| `claude daemon status` | not running, `control.sock` unreachable (`connect EPERM` on the pipe `cc-daemon-*`) |
| `daemon.log` in the `.claude` folder | each new daemon ends with `another daemon won the lock race` |
| `Get-CimInstance Win32_Process -Filter "Name='claude.exe'"` | the old daemon; `ParentProcessId` and `CommandLine` give the chain |

From a normal shell, `Stop-Process` was denied and `claude daemon stop` said no daemon was
running. `--keep-workers` did not help in that case; it is still the gentler first try
(`claude daemon stop --any --keep-workers`, leaves background sessions running). What worked
was `claude daemon stop --any` in an elevated PowerShell.

**It ends the sessions that daemon hosts, so ask the user first.** Their conversations are
kept (`claude --resume`). Put the command in a script that writes its output to a file (the
elevated shell returns no stdout to you). The user runs the second block in a PowerShell on
their desktop, in the script's folder, and confirms the UAC prompt themselves; over ssh this
was not tried.

```powershell
# stop-daemon.ps1
claude daemon stop --any *> "$PSScriptRoot\stop-daemon.log"
```

```powershell
Start-Process powershell -Verb RunAs -Wait -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$PWD\stop-daemon.ps1`""
```

`claude` must be on PATH in the elevated shell (else write its full path), and confirming
with another admin account gives that account's profile and `.claude`, not the user's.

Afterwards `claude daemon status` reported `ENOENT`. The docs say the next `claude --bg`
starts a fresh daemon (code.claude.com/docs/en/agent-view); that was not yet confirmed on
this host.

## Without the daemon: `claude -p` as a background process

`claude -p` run as an ordinary background process of your own shell tool needs no daemon.
Nobody can answer a prompt in `-p`, so grant before launch what the task needs, and no
more (mechanics: skill `claude-headless`). Observed: a first run without grants was refused
its commands and its reads outside the working directory, did no work, and said so only in
its final report. A rerun with the three flags below ran through; only the flags were
observed, the command line around them is written from them and was not run as shown:

```bash
claude -p --permission-mode acceptEdits \
  --add-dir C:/path/to/second-folder \
  --allowedTools "Bash(git *)" \
  < prompt.txt > report.txt 2> run.err
```

- One `--add-dir` per further folder; `--allowedTools` lists what this task needs.
- Feed the prompt on stdin: both flags take several values and can swallow a trailing
  prompt argument.
- `python` and `node` stayed denied in that run: run their checks yourself afterwards.
- Read the report and check the files before you call the task done.
- Not tried: whether such a process survives the end of the ssh connection that started it.

## A start stuck in the MCP dialog

Observed, a bug of the plugin: `claude_sessions` `start` in a project with seven project
MCP servers hung three times in the dialog "new MCP servers found in this project" without
answering `confirm_needed`; `mcp: "disable"` did not help, and calling again with `confirm`
failed for lack of a matching preview.

The plugin skill says never to use `terminal` or tmux for these dialogs. So tell the user
what happened and offer this start over ssh; run it only if they want it that way:

```bash
claude --bg --name <name> --model sonnet --permission-mode auto \
  --strict-mcp-config --mcp-config '{"mcpServers":{}}' -- "$(cat prompt.txt)"
```

- The prompt goes after `--`. Directly behind `--mcp-config` it is read as that flag's
  value and the session starts empty.
- It loads no MCP server from any configuration and grants the project no trust. A folder
  nobody trusted still refuses with `Workspace not trusted` (skill `claude-cross-session`).
- Git Bash syntax. The quotes need the wrapping described in `claude-headless`'s ssh
  reference when they travel inside an ssh command line.
- Hermes did not start this session, so its permission prompts do not reach Hermes.

## Late stuck notices

The plugin's stuck notices can arrive after the session was already stopped. Check
`claude_sessions` `list` first, then act.

## Flashing console windows (open)

Every native `ssh`, `git` or `python` call may flash a console window. A process watcher saw
`conhost.exe` start under the session plugin's polling `ssh.exe -T -o BatchMode=yes ...`,
under `python.exe` and others. `CREATE_NO_WINDOW` on the Python call alone did not reliably
stop it for ssh. No fix is known: report it as open.

## Hermes Desktop: the plugin's desktop half is missing

Hermes Desktop copies a plugin's `desktop/plugin.js` to
`<HERMES_HOME>/desktop-plugins/<id>/`. Observed: that does not always happen. Then copy the
contents of the plugin's `desktop/` folder there by hand and add `.hermes-package.json`
beside `plugin.js`:

| Field | Value |
|---|---|
| `package` | the plugin's folder name under `plugins/` (also `<id>`) |
| `source` | the folder you copied from: the `desktop/` folder itself (the package root if `plugin.js` sits there) |
| `sourceMtimeMs` | modification time of the source `plugin.js`, in milliseconds |
| `version` | `version` from the plugin's `plugin.yaml` |
| `linked` | `true`, only when the folder under `plugins/` is a link to a checkout; else leave it out |

The fields are read from Hermes source (`apps/desktop/electron/desktop-plugins-root.ts`,
commit `364f6582025`); check the running build's copy (skill `hermes-agent-docs`). Leave a
`desktop-plugins/<id>/` folder that has no marker and differs from the package: it may be
the user's own plugin.

## Related

- `claude-headless` — `-p` permissions, output, ssh quoting.
- `claude-cross-session` — `--bg`, `attach`, `logs`, `stop`, blocked sessions.
