# Across machines

Read when a peer runs on another machine or in the cloud, or when you start an agent
on another host.

Reach has two layers, configured independently:

- **Same machine, same user** — the per-session sockets. Every session sees every
  other one, with nothing to set up (except `--bare` sessions, which bind no inbox).
- **Other machines and the cloud** — Remote Control, keyed to the **Claude account**
  (a claude.ai sign-in; not an API key, not Bedrock/Vertex/Foundry). A session
  connects when started with `claude --remote-control [name]`, by `/remote-control`,
  or by itself when **Enable Remote Control for all sessions** is on in `/config`.
  Auto-generated names carry the hostname as prefix
  (`--remote-control-session-name-prefix`), which is why peers read `<host>-…`.

**Network reachability is not the criterion and never becomes one.** A host you
can ssh into, running the same Claude Code version, shows you nothing by
itself: its sessions see their local neighbours over the socket and stop there
unless Remote Control is connected on that side, for the same account. Measured
on a second host — an agent there listed exactly its own three local sessions,
and none of the 68 peers the first host could see.

So starting an agent on another host is plain ssh, not a protocol question:

```bash
ssh otherhost 'cd /srv/project && claude --bg "<Auftrag>"'
```

It becomes addressable from wherever you started only if it connects to Remote
Control — with auto-connect on over there (whether `--bg` with `--remote-control
<name>` connects is not verified). Your own session must be connected too, or a
message to it carries no reply address and the other side cannot answer.

**When the account is not yours, this route does not exist at all** — a lab box,
a colleague's machine, a customer's host. Do not try to bridge it; drive that
agent over ssh with the stream-json channel in `claude-headless`, which needs
nothing but the ssh session and works fine against somebody else's login.

Limits once you are across:

- `notify_when_idle` covers only sessions **on this machine**; for any other target
  the whole call is refused. Ask a remote peer to report back instead.
- An `offline` peer takes the message; it arrives when that machine reconnects.
  A peer listed as `can't receive cross-session messages` gets nothing — the send
  returns `Not sent`.
- Cloud sessions receive a message but cannot answer back — read their transcript
  at claude.ai/code.
- `isolatePeerMachines: true` makes every message that leaves the machine wait for
  the user's approval, even in `bypassPermissions`.
