# pve_pool contract

## Environment

| Variable | Meaning |
|---|---|
| `PVE_URL` | API base, for example `https://host:8006/api2/json`. `https` only; plain `http` is accepted for loopback hosts (tests). |
| `PVE_TOKEN_FILE` | File holding `user@realm!tokenid=secret`; surrounding whitespace is trimmed. |
| `PVE_POOL` | The pool the tool works in. Required. |
| `PVE_CA_FILE` | Optional PEM file. Passed to Bun's `fetch` as `tls.ca`, which replaces the default trusted roots for this tool. Verification is never switched off, also not by `NODE_TLS_REJECT_UNAUTHORIZED`. |

A missing or invalid value exits 2 before any request.

## Arguments

```
pve_pool list
pve_pool status <vmid>
pve_pool start <vmid>
pve_pool stop <vmid> [--timeout S]
pve_pool snapshot <vmid> <name>
pve_pool rollback <vmid> <name>
pve_pool clone <template-vmid> <new-vmid> --name N [--bridge vmbrX] [--ip CIDR|dhcp [--gw IP]] [--sshkey-file F]
```

Every command also takes `--vmid-range LO-HI` and `--wait-timeout S` (seconds to wait for a task,
default 300). Options are `--name value` or `--name=value`. vmids are 100 to 999999999.

- `stop`: ACPI shutdown with `forceStop=1` and `timeout=S` (default 60): PVE itself hard-stops the VM
  when it is still up after S seconds. The wait for the task lasts S plus `--wait-timeout`.
- `snapshot`/`rollback`: the name is a PVE configid of 2 to 40 characters: a letter, then letters, digits, `_` or `-`; anything else exits 2 locally.
- `clone`: a linked clone (`full=0`) with `pool=$PVE_POOL`, never `storage=`. The template must be
  a pool member, the new vmid must be in no pool and unused in the cluster. With `--bridge`, `net0`
  becomes `<model>=<MAC of the clone's net0>,bridge=<bridge>` (`virtio,bridge=…` when the clone has no
  net0); other net0 options such as `tag` and `firewall` are not carried over. `--ip`/`--gw` set
  `ipconfig0` (`ip=CIDR,gw=IP`), `--sshkey-file` sets `sshkeys` (public keys only; a file with a
  private key is refused). Values with commas or blanks are refused. `--vmid-range` applies to the new vmid.
- Without `--bridge`, `--ip` and `--sshkey-file` the clone's configuration is left alone.

## Output

One JSON object and a newline on stdout. Success:

| Command | Fields besides `ok: true`, `command` |
|---|---|
| `list` | `pool`, `vms`: array of `vmid`, `name`, `node`, `status`, `maxmem` (bytes), `maxcpu`, `template` (boolean), sorted by vmid; QEMU VMs only |
| `status` | `vmid`, `node`, `name`, `status`, `maxmem`, `maxcpu`, `template`, `uptime` (seconds or null) |
| `start`, `stop` | `vmid`, `node`, `task` |
| `snapshot`, `rollback` | `vmid`, `node`, `snapshot`, `task` |
| `clone` | `vmid` (new), `template`, `node`, `name`, `pool`, `task`, `configured` (the config keys set) |

`task` is `{"upid": "UPID:…", "exitstatus": "OK"}`. Failure:

```json
{"ok":false,"error":{"kind":"refused","message":"vmid 100 is not a VM of pool lab"}}
```

`kind` is `usage` (exit 2), `refused` (3), `api` (4, with `status` for an HTTP error) or `task`
(5, with `upid`, and `exitstatus` when the task ended). A failure also writes one line
`pve_pool: <message>` to stderr. `--help` prints the usage text and exits 0.

## Safety

- Write order: parse and validate arguments, read configuration, check `--vmid-range`, read the pool
  members, then write. Not a member, outside the range or HTTP 403 gives exit 3 with no write.
- A task counts as done with exit status `OK` or `WARNINGS: n`, as PVE itself judges
  (`PVE::UPID::status_is_error`); `task.exitstatus` carries the warning text so callers see it. Any other
  exit status, or a timeout, is exit 5. A failed clone task stops before any configuration write; one with
  warnings continues to it.
- The token, its secret and their URL-encoded and JSON-escaped spellings are replaced by `[redacted]`
  in everything printed. The token is read from the file, never from argv or the environment.
- Every API request has a 30-second limit and does not follow redirects.

## Token privileges

The token (and its user, when privilege separation is on) needs these; PVE does not grant them as one
pool role. Missing ones show as HTTP 403 (exit 3) or as a failed task (exit 5).

- `Pool.Audit` on `/pool/<pool>`: every command reads the pool first, and `list` needs nothing else. The built-in `PVEVMAdmin` role lacks it.
- `VM.Audit` (status), `VM.PowerMgmt` (start, stop), `VM.Snapshot` (snapshot), `VM.Snapshot.Rollback` (rollback).
- clone: `VM.Clone` on the template, `VM.Allocate` on `/pool/<pool>`, `Datastore.AllocateSpace` on the target storage,
  `VM.Config.Network` and `VM.Config.Cloudinit` for the settings, and `SDN.Use` on
  `/sdn/zones/localnetwork/<bridge>` for the template's bridge and for the new one; a net0 with a VLAN `tag` needs it on `/sdn/zones/localnetwork/<bridge>/<tag>` instead.

## API facts relied on

Taken from the Proxmox VE API documentation and the known behaviour of PVE 8; not checked against a
live host by the authors of this tool (the tests use a stub API).

- Header `Authorization: PVEAPIToken=user@realm!tokenid=secret`. Creating a VM without `pool=`
  is HTTP 403 for a token confined to a pool.
- Membership: `GET /pools?poolid=ID` returns an array with a `members` list from PVE 8.1 on; before
  that the filter is ignored and `GET /pools/ID` has `members`. The tool tries the first and falls back.
  Each member has `type` (`qemu`/`lxc`/`storage`), `vmid`, `node`, `name`, `status`, `maxmem`,
  `maxcpu`, `template`.
- `POST /nodes/{node}/qemu/{vmid}/status/start`, `…/status/shutdown` (`timeout`, `forceStop`),
  `…/snapshot` (`snapname`), `…/snapshot/{name}/rollback`, `…/clone` (`newid`, `name`, `pool`, `full`)
  return a task id (`UPID:…`); `GET /nodes/{node}/tasks/{upid}/status` reports `status: stopped` and
  `exitstatus`. `PUT …/config` is synchronous.
- `GET /cluster/nextid?vmid=N` answers HTTP 400 when N is in use, and also when it violates the next-id range;
  the tool refuses (exit 3) with PVE's own text.
- `sshkeys` is declared URL-encoded in the API schema: the tool sends the key text percent-encoded
  once inside the form value (so it is encoded twice on the wire).
