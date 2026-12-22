# Searching and judging offers

## Query

```bash
vastai search offers 'gpu_name=RTX_4090 num_gpus=1 reliability>0.98 direct_port_count>=1 duration>2' \
  --storage 80 -o 'dlperf_usd-' --limit 20 --raw
```

- Default filter: `verified=true external=false rentable=true`. `verified=any` also lists
  unverified hosts; `-n` drops the whole default.
- Operators `= != < <= > >= in notin`. Quote the query. `_` stands for a space in values
  (`gpu_name=RTX_4090`). Lists: `gpu_name in [RTX_4090,RTX_5090]`,
  `geolocation in [DE,NL,SE]`, `geolocation notin [CN,VN]` (two-letter country codes).
- A `Warning: Unrecognized field` line means a typo: fix it before trusting the result.
- `-o` sorts; a trailing `-` is descending (`-o 'dlperf_usd-'`, `-o 'dph'`). Default `score-`.
- **`--storage GiB` sets the disk the quoted price includes** (default 5). Pass the disk
  you will rent, or every offer looks cheaper than it is.
- `--type on-demand|bid|reserved` picks which price is shown.

| Field | Unit / meaning |
|---|---|
| `gpu_ram`, `gpu_total_ram`, `cpu_ram` | GB in the query (per GPU / all GPUs / host); MB in `--raw` |
| `disk_space` | GB; `disk_bw` MB/s |
| `dph` | $/h incl. the `--storage` disk, without bandwidth |
| `min_bid` | $/h for the whole machine, current floor for interruptible |
| `dlperf`, `dlperf_usd` | DLPerf score, and per $/h |
| `inet_up`, `inet_down` | Mb/s |
| `inet_up_cost`, `inet_down_cost` | $/GB (the console shows $/TB) |
| `storage_cost` | $/GB/month |
| `reliability` | 0–1 |
| `duration` | days in the query (seconds in `--raw`): how long the host still rents it out |
| `verified`, `datacenter` | booleans; `datacenter=true` is the console's "Secure Cloud" |
| `cuda_vers` | highest CUDA the host driver supports |
| `direct_port_count`, `static_ip` | needed for direct SSH/Jupyter; stable IP |
| `machine_id` | the physical machine (volumes are tied to it) |

Full list: `vastai search offers --help`.

## Judging

1. Hard limits first: VRAM and GPU count (which ones: skill `ml-compute-sizing`), disk,
   `cuda_vers` for the image, `duration` longer than the job plus reserve.
2. Total job cost, not $/h: `hours × dph + GB_down × inet_down_cost + GB_up ×
   inet_up_cost`, plus the time to pull image and data at `inet_down`. A cheap offer with
   expensive or slow bandwidth loses on data-heavy jobs.
3. `dlperf_usd` ranks typical CNN/transformer work only. For diffusion, audio or 3D jobs,
   time a short run and compare cost per output; `vastai search benchmarks` shows measured
   values, `run benchmarks` rents machines and needs a go.
4. Trust tier: unverified (new, untested) < verified (passed Vast's automated checks) <
   datacenter (verified, certified facility). Data or credentials that must not leak:
   `datacenter=true`. Long runs: raise `reliability`.

Offer ids are single-use and offers vanish: search again right before `create`.

## On-demand, interruptible, reserved

| | Price | Can be paused | Note |
|---|---|---|---|
| On-demand | fixed by host | no, until the end date | default |
| Interruptible | your bid ≥ `min_bid`, in $/h per machine | yes: outbid, or an on-demand renter arrives | `--bid_price` at create |
| Reserved | discount for prepayment | no | convert a running on-demand instance with `prepay instance`; credit is locked to it |

- The type cannot be changed after renting (only on-demand → reserved).
- **Outbid:** the instance is stopped, processes die, the disk stays and keeps billing. It
  resumes by itself once your bid wins again, which may be never. Raise it with
  `vastai change bid <id> --price <p>` (needs a go; `p` is $/h for the machine, although the
  CLI answers "Per gpu bid price changed"). (Vast's `SKILL.md` says to use
  `update instance --bid_price`; the CLI has no such flag.)
- Interruptible only for jobs that checkpoint to somewhere outside the machine and resume
  from the onstart script.
- Reserved: cancelling early refunds the deposit minus the discount already used and a fee;
  stopping releases the GPU as for any instance.
- Every credit added to a reservation recalculates the discount: a small top-up late in the
  term can **lower** it.
