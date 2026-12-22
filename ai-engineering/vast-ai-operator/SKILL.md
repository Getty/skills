---
name: vast-ai-operator
description: "Use when renting, watching or cleaning up GPU machines on vast.ai — the `vastai` CLI or vast.ai console: searching offers, on-demand vs interruptible/bid vs reserved, instances, volumes, data transfer, credit, invoices, idle or forgotten instances, API key permissions. Not for tuning a model server (vllm-operator), ROCm on AMD GPUs (rocm-engineering) or working out which GPU a job needs (ml-compute-sizing)."
---

# vast.ai operator

A marketplace of rented containers on other people's hardware. Each host sets its own
prices, end date and network, and a rental keeps billing until it is destroyed.

## Money and data gate

Read-only commands run freely: `search …`, `show …`, `logs`. Everything that spends money,
destroys data or widens access needs the user's explicit go, for the named ids and a
stated ceiling:

| Spends | Destroys or interrupts | Access |
|---|---|---|
| `create instance(s)`, `launch instance`, `start instance(s)` | `destroy instance(s)`, `delete volume` | `create`/`reset`/`delete api-key` |
| `create volume`, `clone volume`, `change bid`, `prepay instance` | `recycle instance`, `update instance` | `create env-var`, `create`/`attach ssh-key` |
| `accept`/`reject price-increase`, `run benchmarks` (rents GPUs) | `stop instance(s)`, `reboot instance` | team and subaccount commands |
| serverless `create`/`update`/`start` (endpoint, workergroup, deployment), `update workers` | serverless `delete`, `delete scheduled-job`, `execute … 'rm …'` | `transfer credit` (irreversible) |
| `set user` (`autobill_threshold` can charge the card) | | `take snapshot` (pushes the container to a registry) |

`copy` / `cloud copy` bill bandwidth and overwrite what is there: each needs the go too, counted into
the approved ceiling.

A rental proposal names: offer id, GPU, $/h including storage for the real disk size,
bandwidth $/GB and expected GB, planned hours, **total ceiling**, what stops or destroys the
machine, and where the results go. `create` has no budget or end-time flag, so the ceiling
is enforced by whoever watches. Over the ceiling or past the hours: report and ask again.

Before `destroy`, confirm the results exist **outside** the instance (list the copied files,
compare sizes or checksums). A finished job or an exit code is not that confirmation.

## Traps

- **Stop is not free.** Disk and volumes bill while the machine is online, stopped or not.
  Only `destroy instance` / `delete volume` end that.
- **`launch instance` picks the top-scored offer by itself**, with no price ceiling. Search,
  show the offer, then `create instance <offer_id>`.
- **`create` without `--bid_price` is on-demand**, also when the offer came from a
  `--type bid` search. `change bid` without `--price` picks a winning price by itself.
- **A failed scheduling still creates a stopped, billing instance** unless
  `--cancel-unavail` is passed.
- **A stopped instance holds no GPU.** `start` can sit in `scheduling` for good; stop it
  again and move the data to a new machine.
- **Disk size is fixed at creation**; volumes are local to one physical machine.
- **Every rental has an end date.** It stops there and may be deleted 48 hours later.
- **Zero credit stops instances.** Without a saved card the data is deleted; with one the
  card is charged automatically, so prepaid credit is no spending cap.
- **The host can read the machine.** No long-lived secrets on it; account env-vars are
  injected into *every* instance.
- **`--explain` prints the API key** (and still runs the command), and `show instances --raw`
  carries tokens and env values. Keep both out of logs, tickets and commits.
- **Exit code 0 proves nothing.** An API error (a refused key too) goes to stderr with exit
  0, `destroy` without a terminal and without `-y` aborts with 0, and `copy` to or from local
  ignores rsync's result. Read the output and re-check the state with `show`.
- **The stored key is usually full-access.** For watching and controlling, use a scoped key
  in `VAST_API_KEY`; if the variable is unset the CLI silently falls back to the stored one.
- `--raw` units differ from query units: RAM in MB, offer duration in seconds.

## Where the detail is

| Task | Reference |
|---|---|
| Find and judge offers, query syntax, instance types | [search.md](references/search.md) |
| Create, launch modes, onstart, ports, logs, stop, destroy, outbid | [lifecycle.md](references/lifecycle.md) |
| Volumes, copy, cloud sync, not re-uploading | [data.md](references/data.md) |
| Credit, charges, cost per instance, zero balance | [billing.md](references/billing.md) |
| Scoped and read-only API keys | [api-keys.md](references/api-keys.md) |
| Inventory, daily cost, forgotten machines, rent and release | [admin-routine.md](references/admin-routine.md) |

Prices move constantly: look them up with `search offers`, never quote them from memory.

## Source state

Checked 2026-12-22 against `vastai` 1.7.0 (`--help` and the source of tag `v1.7.0`) and
docs.vast.ai; no command was run against an account. Where the two disagree, `vastai <cmd>
--help` wins and the disagreement is noted. Vast's own `vastai/SKILL.md` and parts of the
docs show flags the CLI lacks: check `--help` before copying an example.
