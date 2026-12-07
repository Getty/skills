# Browser machine on Windows

Read when the browser machine runs on Windows. The fixed rules and steps 0 to 8 are in
`SKILL.md`; this file adds what differs on Windows. Labels: *source* (vendor docs),
*probe* (run, with output; 2026-12-07, Windows 11, Chrome 157), *inferred*, *not checked*.

## Isolation

| Option | What holds | Gaps |
|---|---|---|
| **Hyper-V VM on the workstation** | Strongest separation. Hyper-V needs Windows 10/11 **Pro or Enterprise** (not Home), 64-bit with SLAT, CPU virtualization extensions, at least 4 GB RAM (*source*, Microsoft Learn "Enable Hyper-V") | guest Windows licence and its cost: *not checked* |
| **Windows VM on a hypervisor in the network** (Proxmox/KVM or similar), equal to Hyper-V | The same separation, and the workstation stays untouched. The agent runs inside the VM, or outside through an SSH tunnel into it; OpenSSH Server in the guest carries the tunnel (*probe*) | guest licence: *not checked*; the human reaches the VM's desktop through the hypervisor console or remote desktop |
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
  **outside** through an SSH tunnel into the VM: `ssh -N -L 127.0.0.1:9222:127.0.0.1:9222
  agent@<vm>`. Windows ships OpenSSH Server as an optional feature; with `sshd` running in
  the guest the tunnel worked (*probe*).
- From outside, the VM's address reaches nothing: `curl -m 3 http://<vm>:9222/json/version`
  timed out (curl exit 28, no "refused") (*probe*). Use the tunnel.
- The endpoint checks the `Host` header: `127.0.0.1` and `localhost` answer `200`; any
  other name gives `500`, the VM's own DNS name included, locally and through the tunnel
  (*probe*). So the agent's side names the loopback address, never `<vm>`.
- Started from an SSH session, Chrome has no desktop: the probe ran `--headless=new`. A
  window on the logged-in user's desktop for the human's login: *not checked*.
- A second way, without any DevTools port: an agent steers the VM through its screen (the
  hypervisor console or VNC), pixel by pixel (*inferred*; seen in use, not tested here).

## Start

```powershell
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" `
  --user-data-dir="$env:LOCALAPPDATA\browser-machine\profiles\<platform>" `
  --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 `
  --no-first-run --no-default-browser-check
```

The install path is the default per-machine install (*inferred*); Chrome for Testing lives
wherever it was unpacked. The profile path stays outside every project. A Chrome found with
`--remote-debugging-port` and Chrome DevTools MCP's profile
(`<home>\.cache\chrome-devtools-mcp\chrome-profile`) and no address flag bound to
`127.0.0.1` only (*probe*). Where its port flag came from: *not checked*; the MCP's own
launch uses a pipe, no port (see `SKILL.md` step 2), so the flag was added on top, through
the MCP's `--chromeArg` or a start by hand (*inferred*).

## Check (PowerShell, on the browser's machine)

| Purpose | Command | Expect |
|---|---|---|
| binding | `Get-NetTCPConnection -LocalPort 9222 -State Listen \| Select-Object LocalAddress` | `127.0.0.1` only |
| answers | `Invoke-RestMethod http://127.0.0.1:9222/json/version` | `Browser`, `webSocketDebuggerUrl` on `127.0.0.1` |
| foreign Host rejected | `try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:9222/json/version -Headers @{Host='example.org'} } catch { $_.Exception.Response.StatusCode.value__ }` | `500` |
| not reachable outside | from a second machine: `curl -m 3 http://<vm>:9222/json/version`, or on Windows `Test-NetConnection <vm> -Port 9222` | no connection (timeout); `TcpTestSucceeded : False` |
| attachment | where the agent runs, through the tunnel: `curl -s http://127.0.0.1:9222/json/version` or `Invoke-RestMethod` | same browser version |

*Probe* on a Windows 11 VM, Chrome 157 headless, own profile, port 9333: all five rows
held. `-UseBasicParsing` is needed in Windows PowerShell 5.1. The outside and attachment
rows ran with `curl` from a Linux machine (tunnel `ssh -L 19333:127.0.0.1:9333`);
`Test-NetConnection` from a second Windows machine: *not checked*.

## Firewall, second layer

A block rule against a wrong binding. The human creates it (host change):

```powershell
New-NetFirewallRule -DisplayName "browser-machine 9222" -Direction Inbound `
  -Protocol TCP -LocalPort 9222 -Action Block
```

*Inferred*: the loopback binding is the guard; the rule only catches a mistake. Not run in
the probe (host change).
