# Browser machine on Linux

Read when the browser machine runs on Linux. The fixed rules and steps 0 to 8 are in
`SKILL.md`; this file adds what differs on Linux. Labels: *source* (vendor docs), *probe*
(run, with output), *inferred*, *not checked*.

## Isolation

| Option | What holds | Gaps |
|---|---|---|
| **Separate user with an Xvfb or Wayland session** (default) | Chrome for Testing with its own profile; the human logs in over VNC (*inferred*) | Xvfb and VNC details: *not checked*; the loopback port is reachable by every process on the machine (*inferred*) |
| **Container with browser and noVNC** (unverified until a second run) | Selenium's `standalone-chrome`, `-firefox`, `-edge` images serve noVNC on port 7900 and want `--shm-size=2g`; Chrome images for arm64, Edge amd64 only (*source*, SeleniumHQ/docker-selenium). neko is a self-hosted virtual browser in Docker over WebRTC with Chrome, Chromium, Edge and other images (*source*, m1k1o/neko README) | both are built for other jobs (tests, shared viewing); a standing Chrome with a debug port in them, the VNC password variable, neko's auth, ports, licence and arm64: *not checked*. Keep the profile on a volume (*inferred*) |
| Bundled Playwright Chromium | public pages without login only, as in the probe below | no substitute for the logged-in session |

Check the gaps of an option on the machine before offering it.

## Containers (unverified)

Offer a container only as unverified, and only once the attachment check in the last bullet passes.

- Publish every port only on the host's loopback: `-p 127.0.0.1:9222:9222`, and for noVNC
  `-p 127.0.0.1:7900:7900` with a password set (*inferred*).
- Port publishing reaches the container's network interface, not its loopback, so a
  Chrome bound to `127.0.0.1` inside the container is not reachable through `-p`
  (*inferred*, not checked). Either the agent's MCP server runs in the same container or
  network namespace, or the binding inside the container is chosen so that only the
  host-loopback publication reaches it.
- `ss` on the host shows the publishing proxy listening on `127.0.0.1:9222` whether or not
  Chrome behind it answers. Proof is a CDP request from where the agent runs:
  `curl -s http://127.0.0.1:9222/json/version` must return the browser version. Then the
  outside check from a second machine.
- Chrome refuses to run as root: run it as an unprivileged user in the container
  (*source*, Chrome DevTools MCP troubleshooting).
- A sandboxed agent (its MCP server inside a container) cannot launch Chrome: start Chrome
  outside and attach with `--browser-url` (*source*, same page).

## Start

```sh
chrome --user-data-dir="$HOME/browser-machine/profiles/<platform>" \
  --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 \
  --no-first-run --no-default-browser-check
```

`chrome` is Chrome for Testing or `google-chrome`; it needs a display (the Xvfb or Wayland
session, or the container's VNC) so the human can log in.

## Check, as probed

Probe on Linux x86_64, Chrome for Testing 153 headless, own profile, port 9333:

```
$ ss -ltnp | grep 9333
LISTEN 0 10 127.0.0.1:9333 0.0.0.0:* users:(("chrome",pid=...,fd=81))
$ curl -s http://127.0.0.1:9333/json/version          # Browser: Chrome/153..., webSocketDebuggerUrl ws://127.0.0.1:9333/...
$ curl -m 3 http://<lan-address>:9333/json/version    # status 000, no connection
$ curl -s -o /dev/null -w '%{http_code}' -H 'Host: example.org' http://127.0.0.1:9333/json/version
500
```

Started without `--remote-debugging-address`, it still bound to `127.0.0.1`. Keep the flag
anyway and trust the `ss` line, not the flag. `connectOverCDP` on that port read a public
page; platform bot detection was not measured. The `<lan-address>` call ran on the same
machine; the real outside check runs from a second machine. Finish with the attachment
check from `SKILL.md` step 4: `/json/version` over the agent's own path.

## Firewall, second layer

Deny the port inbound (`ufw deny 9222/tcp` or an nftables rule) against a wrong binding
(*inferred*). Host firewall changes are the human's.
