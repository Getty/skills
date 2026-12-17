---
name: getty-proxmox-pool
description: "Use when a script or agent must start, stop, snapshot, roll back, clone or list VMs in one Proxmox VE pool through the API with a pool-scoped token, or when calling or changing Getty's pve_pool script (PVE_URL, PVE_TOKEN_FILE, PVE_POOL)."
compatibility: Agent with local file access, getty-bun, network access to the Proxmox VE API and an API token with the privileges listed in the contract.
---

# Getty Proxmox pool tool

`pve_pool` manages the QEMU VMs of exactly one Proxmox VE pool through an API token. It exists so
lab and home-lab repos share one API layer instead of each growing its own. For the host itself
(`qm`, storage, PBS, bridges) use the `proxmox-ve` skill.

## Run it

Installed in a consuming repo, the script is `.claude/skills/getty-proxmox-pool/scripts/pve_pool.js`.
Start it with the launcher, arguments as a list, never through a shell string:

```
PVE_URL=https://pve.example.org:8006/api2/json PVE_TOKEN_FILE=/path/to/token PVE_POOL=lab \
  getty-bun .claude/skills/getty-proxmox-pool/scripts/pve_pool.js start 9101
```

The commands and options are in [the contract](references/contract.md); the install lines of the
launcher are on the generated page [getty-bun helper commands](references/scripts.md). One JSON object arrives on stdout per run,
failures included; read the exit code first.

| Exit | Meaning |
|---|---|
| 0 | done |
| 2 | usage or configuration |
| 3 | refused: not in the pool, outside `--vmid-range`, or HTTP 403 |
| 4 | API or transport error |
| 5 | task failed or timed out |

## Rules the tool keeps

- Every write is preceded by a check that the target VM is a member of `$PVE_POOL`; a clone checks
  the template, and the new vmid must be unused. A refusal sends no write.
- The token needs more than a role on the pool: `Pool.Audit` on `/pool/<pool>` (every command reads the
  pool first; `PVEVMAdmin` lacks it), plus VM, datastore and SDN privileges per command. The list is
  under "Token privileges" in [the contract](references/contract.md).
- Pass `--vmid-range LO-HI` whenever the caller owns a vmid range: PVE enforces neither range nor RAM
  nor vCPU.
- The token is never printed; every output is scrubbed of it, even when PVE echoes it.
- TLS verification stays on. A private CA goes in `PVE_CA_FILE`, which replaces the trusted roots.

## Calling it under sudo or from another program

`sudo` resets `PATH` and the environment: give the absolute path of `getty-bun` and of the script,
and pass the `PVE_*` variables explicitly
(`sudo env PVE_URL=… PVE_TOKEN_FILE=… PVE_POOL=… /abs/getty-bun /abs/pve_pool.js …`).
The token file path is not secret; its content must never be in argv or in a log.

The full contract (environment, JSON fields per command, error kinds, API facts relied on) is in
[the contract](references/contract.md).
