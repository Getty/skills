# Instance lifecycle

## Create

Register the SSH key first: account keys reach only **new** instances.

```bash
vastai show ssh-keys
vastai create ssh-key "$(cat ~/.ssh/id_ed25519.pub)"    # needs a go
vastai attach ssh <id> "$(cat ~/.ssh/id_ed25519.pub)"   # running instance; needs a go
```

Pass `create ssh-key` the key **text**: CLI 1.7.0 sends the argument verbatim, so a path
becomes the "key" (its help and Vast's `SKILL.md` show a path; `attach ssh` does read one).
Without an argument it generates a new `~/.ssh/id_ed25519`; if one exists it asks before
renaming it to a backup (`-y` answers yes).

```bash
vastai create instance <offer_id> --image <image:tag> --disk 80 --ssh --direct \
  --label job-name --onstart onstart.sh --env '-e STAGE=train -p 8000:8000' --cancel-unavail   # needs a go
# -> {'success': True, 'new_contract': <instance_id>}
```

- Add `--bid_price <$/h for the whole machine, not per GPU>` for interruptible. Without it:
  on-demand.
- `--disk` defaults to 10 GB and cannot grow later.
- **Label every instance** (purpose, owner): the inventory depends on it.
- Templates: `vastai search templates`, then `--template_hash <hash>`; request fields
  override it, `--env` is merged by key. Two exceptions in CLI 1.7.0: `--ssh`, `--jupyter`
  and `--direct` are **silently dropped** (the template sets the launch mode), and `--disk`
  is **always sent**, 10 when omitted, over the template's value. Always pass `--disk`.
- Vast's images accept the tag `@vastai-automatic-tag` (e.g.
  `vastai/pytorch:@vastai-automatic-tag`): the newest tag matching the host's CUDA.
- Private registry: `--login '-u USER -p TOKEN HOST'`; use a pull-only token.

## Launch modes

| Flag | Image entrypoint | Access |
|---|---|---|
| `--ssh` | replaced: start services from onstart | SSH (port 22) |
| `--jupyter` (`--jupyter-lab`) | replaced | Jupyter (port 8080) and SSH |
| `--args …` (with `--entrypoint`) | runs as built | only what the image offers; `--args` must be last |

`--direct` needs an offer with open ports; otherwise SSH goes through Vast's proxy, which is
slow for transfers.

## Onstart, env, ports

- `--onstart <file>` or `--onstart-cmd '<script>'`, ssh/jupyter modes only; at most 4048
  characters through the API (longer: fetch it, or gzip+base64).
- It runs on every start: make it resume from the last checkpoint instead of restarting.
  `/root/onstart.sh` on the instance does the same.
- Env vars are not visible in SSH/Jupyter sessions: `env >> /etc/environment` in onstart.
- `-p 8000:8000` maps to a **random** external port: read `$VAST_TCP_PORT_8000` or
  `show instance`. Max 64 ports. Anything published is on the public internet.
- Inside the instance `$CONTAINER_ID` and `$CONTAINER_API_KEY` exist, so a job can end its
  own GPU billing with `vastai stop instance $CONTAINER_ID` (install the CLI first:
  <https://docs.vast.ai/guides/instances/docker-environment>); the disk keeps billing.
  Self-`stop` and above all self-`destroy` only if the approval said so, `destroy` only
  after a verified upload.

## Watch

```bash
vastai show instance <id> --raw        # actual_status, intended_status, is_bid, end_date
vastai logs <id> --tail 200            # --filter <grep>, --daemon-logs (platform side)
vastai ssh-url <id>                    # also: scp-url
```

| `actual_status` | Meaning |
|---|---|
| `null`, `created`, `loading` | provisioning; no GPU charge while loading |
| `running` | GPU and storage bill |
| `frozen` | paused with memory; **GPU charges apply** |
| `rebooting` | restarting, transient |
| `stopped`, `exited` | storage bills; `exited` = the container process ended |
| `scheduling` | waiting for the GPU (longer than ~30 s: it is taken) |
| `offline`, `unknown` | host lost; no compute or storage charge while offline, data unreachable |

Every wait loop needs a timeout and a branch for `exited`, `unknown` and `offline` (they do
not turn into `running` on their own) and for `frozen` (no progress, GPU still billed).

`vastai execute <id> '<cmd>'` allows only `ls`, `du` and `rm`, and is meant for looking
into a stopped instance. Run real commands over SSH.

## Stop, start, reboot, recycle, destroy

All of these need a go.

| Command | GPU | Disk |
|---|---|---|
| `stop instance` | released, restart not guaranteed | kept, billed |
| `start instance` | needs a free GPU on that machine | kept |
| `reboot instance` | priority kept | kept |
| `recycle instance` | priority kept | container destroyed and recreated from a fresh image: treat its data as lost |
| `update instance` | — | recreates the instance from the new image/template: save data first |
| `destroy instance` | released | **deleted, irreversible**; volumes survive |

`destroy` asks `[y/N]`; `-y` skips it and belongs only after the user's go for those ids.
Without a terminal the question aborts with exit 0 and nothing is destroyed: after the go,
pass `-y` and confirm with `show instances`.

**`--schedule` does not mean "later" everywhere.** `reboot instance` and `execute` with
`--schedule` act **at once** and then schedule, so an `rm` runs immediately, also when the
schedule is then rejected. `change bid --schedule` only schedules. Day/hour rules:
[data.md](data.md#cloud-copy). Default end: 7 days.

## End date and price increases

`end_date` is locked at rental. The host may offer more days or not; plan to be done before.
A host can also propose a higher price for an extension: `vastai show
pending-price-increases`; `accept price-increase <id> --yes` applies after the current end
date, `reject price-increase <id> --yes` keeps the old end (both need a go; without a
terminal `--yes` is required).
