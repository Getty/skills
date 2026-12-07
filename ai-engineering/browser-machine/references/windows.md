# Browser machine on Windows

Read when the browser machine runs on Windows. The fixed rules and steps 0 to 8 are in
`SKILL.md`; this file adds what differs on Windows. Labels: *source* (vendor docs),
*inferred*, *not checked*. Nothing here was probed on a Windows machine yet.

## Isolation

| Option | What holds | Gaps |
|---|---|---|
| **Hyper-V VM** (default) | Strongest separation. Hyper-V needs Windows 10/11 **Pro or Enterprise** (not Home), 64-bit with SLAT, CPU virtualization extensions, at least 4 GB RAM (*source*, Microsoft Learn "Enable Hyper-V") | guest Windows licence and its cost: *not checked* |
| **Separate Windows user** | Cheap; own profile, own files (*inferred*) | the loopback port is reachable by every process on the machine, other users included (*inferred*) |
| Claude in Chrome on the human's machine | when the human is present; not in WSL (*source*, see `SKILL.md`) | no unattended use |

Enabling Hyper-V changes the host and needs a reboot; the human runs it, in an elevated
PowerShell:

```powershell
Enable-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V -All
```

## In the VM

- Chrome or Chrome for Testing with its own profile, port on loopback inside the VM.
- The agent runs either **inside the VM** (attaches to `127.0.0.1:9222` directly) or
  **outside** through an SSH tunnel into the VM. The tunnel needs an SSH server in the VM;
  Windows ships OpenSSH Server as an optional feature (*not checked* here).
- The DevTools endpoint validates the `Host` header. Chrome DevTools MCP's troubleshooting
  describes the reverse direction: a VM cannot call a browser on its host by address, an
  SSH tunnel solves it (*source*). For an agent on the host reaching a browser in the VM
  the same is expected (*inferred*, transferred from the reverse direction). Use the
  tunnel.

## Start

```powershell
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" `
  --user-data-dir="$env:LOCALAPPDATA\browser-machine\profiles\<platform>" `
  --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 `
  --no-first-run --no-default-browser-check
```

The install path is the default per-machine install (*inferred*); Chrome for Testing lives
wherever it was unpacked. The profile path stays outside every project.

## Check (PowerShell, on the browser's machine)

| Purpose | Command | Expect |
|---|---|---|
| binding | `Get-NetTCPConnection -LocalPort 9222 -State Listen \| Select-Object LocalAddress` | `127.0.0.1` only |
| answers | `Invoke-RestMethod http://127.0.0.1:9222/json/version` | `Browser`, `webSocketDebuggerUrl` on `127.0.0.1` |
| foreign Host rejected | `try { Invoke-WebRequest http://127.0.0.1:9222/json/version -Headers @{Host='example.org'} } catch { $_.Exception.Response.StatusCode.value__ }` | `500` |
| not reachable outside | from a second machine: `Test-NetConnection <lan-address> -Port 9222` | `TcpTestSucceeded : False` |
| attachment | where the agent runs, through the tunnel: `Invoke-RestMethod http://127.0.0.1:9222/json/version` | same browser version |

All rows are *inferred*, not yet run; record the first real run before trusting them.

## Firewall, second layer

A block rule against a wrong binding. The human creates it (host change):

```powershell
New-NetFirewallRule -DisplayName "browser-machine 9222" -Direction Inbound `
  -Protocol TCP -LocalPort 9222 -Action Block
```

*Inferred*: the loopback binding is the guard; the rule only catches a mistake.
