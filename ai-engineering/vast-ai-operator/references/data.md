# Data: keep it from being uploaded twice

The instance disk dies with `destroy`, and the machine can go offline any day. So:

1. **Source of truth outside Vast** (object storage, Hugging Face, your own server) for
   datasets, checkpoints and outputs. Each instance pulls from there in onstart and pushes
   checkpoints during the run, not at the end.
2. **Volume as a cache** only when you will rent the same machine again.
3. Weigh keeping a stopped instance or volume (storage per day; a stopped instance's rate is
   typically higher than a running one's) against re-downloading (`GB × inet_down_cost`
   plus GPU time while it runs).

## Volumes

Local only: a volume lives on one physical machine, attaches only to instances there, cannot
be resized, and is billed while it exists. (CLI help lists a `network` volume type; the docs
say only local volumes are offered.) Not for VM instances.

```bash
vastai search volumes 'disk_space>=200 datacenter=true'
vastai create instance <offer_id> --image <img> --disk 40 --ssh \
  --create-volume <volume_offer_id> --volume-size 200 --mount-path /data     # needs a go
vastai show volumes                                                # incl. attached instances
vastai search offers 'machine_id=<volume machine id>'              # to use it again
vastai create instance <offer_id> --image <img> --disk 40 --ssh \
  --link-volume <volume_id> --mount-path /data                     # needs a go
vastai delete volume <volume_id>            # needs a go; all its instances destroyed first
```

`--create-volume` takes a volume **offer** id from the same machine as the instance offer,
`--link-volume` an owned volume id. If that machine has no free GPU or is offline, the
volume is unusable for the moment, so never let it hold the only copy.
`clone volume <volume_id> <volume_offer_id>` (needs a go) copies to another machine (bills
both).

## Copy

```bash
vastai copy local:./dataset/ C.<id>:/workspace/dataset/ # needs a go
vastai copy C.<id>:/workspace/out/ local:./out/         # needs a go
vastai copy C.<id_a>:/workspace/ C.<id_b>:/workspace/   # needs a go
vastai copy V.<vol_id>:/data/ C.<id>:/workspace/        # needs a go
```

- rsync-based; `-i <key>` picks the private SSH key. A trailing `/` on the source copies the
  contents.
- To or from `local:` your own `rsync` runs, over SSH **without host key checking**, and the
  CLI exits 0 even when it fails. Between remote ends the command only starts the transfer.
  Either way, verify at the destination.
- **VM instances:** `copy` takes two VM instances only, no subpaths, and **replaces the whole
  destination disk** (destination stopped). Needs a go for exactly that.
- **Never copy to `/root` or `/`**: it breaks the SSH permissions and every later copy.
- Works with stopped instances, so results can be fetched without renting the GPU again.
- Volumes cannot be copied to or from the local machine: go through an instance or cloud.
- Transfers bill bandwidth, except between instances on the same machine or local network.
- `vastai cancel copy` / `cancel sync` stop a transfer.

## Cloud copy

Connections are set up in the console (Settings → Cloud Connections: S3, Backblaze, Google
Drive, Dropbox, Hugging Face); `vastai show connections` gives the id. Docker instances only.

```bash
vastai cloud copy --src /workspace/out --dst <bucket/path> --instance <id> \
  --connection <conn_id> --transfer "Instance To Cloud" --dry-run
```

`"Cloud To Instance"` for the other direction. Without `--dry-run` it needs a go.

`--schedule` (needs a go) makes a scheduled job **only for `"Instance To Cloud"`**; with
`"Cloud To Instance"` it is ignored and the copy runs once, at once. `--day` and `--hour`
default to 0, so pass:

| `--schedule` | also pass |
|---|---|
| `HOURLY` | `--day "*" --hour "*"` |
| `DAILY` | `--day "*"` (`--hour` 0-23) |
| `WEEKLY` | `--day` 0-6 and `--hour` 0-23 as wanted (0 = Sunday, UTC) |

Anything else is rejected. It asks `(y/n)` about the upload cost, and ends at the contract's
end by default. See it with `show scheduled-jobs`; `delete scheduled-job <id>` (needs a go)
with the instance.

The credentials are copied onto the host and used with their full rights: give the
connection a key limited to one bucket or repo, and prefer datacenter hosts.

## Before destroy

The check in `SKILL.md` applies. `vastai show instance-backups` lists backups Vast takes itself
(for example before decommissioning a machine): a rescue, not a plan.
