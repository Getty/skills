# Browser machine on macOS

Read when the browser machine runs on a Mac. The fixed rules and steps 0 to 8 are in
`SKILL.md`; this file adds what differs on macOS. Labels: *source* (vendor docs),
*inferred*, *not checked*. Nothing here was probed on a Mac yet.

## Isolation

| Option | What holds | Gaps |
|---|---|---|
| **Separate macOS user** (default) | The entry route: own user, own files, Chrome with its own profile; the human logs in through user switching or screen sharing (*inferred*) | the loopback port is reachable by every process on the Mac, other users included (*inferred*) |
| **Linux container with Apple `container`** (unverified) | Linux containers as lightweight VMs; **Apple silicon only**, made for **macOS 26 or later**; Apache-2.0; under active development, releases are not semantic versions (*source*, github.com/apple/container) | whether each container gets its own VM: not stated; a browser image with a screen for the human's login: *not checked*, check before offering it |
| UTM / Apple Virtualization | | *not checked* |
| Claude in Chrome (`claude --chrome`) | when the human is present (*source*, see `SKILL.md`) | no unattended use |

Computer Use runs in the CLI only on macOS, only interactively, and browsers are view-only
there: use it at most to walk the human through the setup, never to drive the browser.

With Apple `container`, the container rules of [linux.md](linux.md) apply: publish ports
only on the host's `127.0.0.1`, Chrome as an unprivileged user.

## Start

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --user-data-dir="$HOME/browser-machine/profiles/<platform>" \
  --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 \
  --no-first-run --no-default-browser-check
```

Run it as the browser machine's user. If the agent's MCP server runs under the macOS
sandbox (Seatbelt), it cannot launch Chrome itself; start Chrome like this and attach with
`--browser-url` (*source*, Chrome DevTools MCP troubleshooting).

## Check (on the Mac)

| Purpose | Command | Expect |
|---|---|---|
| binding | `lsof -nP -iTCP:9222 -sTCP:LISTEN` | `127.0.0.1:9222` only |
| answers | `curl -s http://127.0.0.1:9222/json/version` | browser version, `webSocketDebuggerUrl` on `127.0.0.1` |
| foreign Host rejected | `curl -s -o /dev/null -w '%{http_code}' -H 'Host: example.org' http://127.0.0.1:9222/json/version` | `500` |
| not reachable outside | from a second machine: `curl -m 3 http://<lan-address>:9222/json/version` | no connection |
| attachment | where the agent runs, over its path (tunnel, container publication): `curl -s http://127.0.0.1:9222/json/version` | same browser version |

*Inferred* from the Linux probe, not yet run on a Mac.

## Firewall

The macOS application firewall filters by application, not by port (*inferred*); it is no
substitute for the loopback binding. Any change to it is the human's.
