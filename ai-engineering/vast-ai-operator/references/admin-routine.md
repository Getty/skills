# Administrative routine

For whoever controls the account without running the jobs. Read side: a read-only key
([api-keys.md](api-keys.md)).

**Gap:** `show endpoints` and `show workergroups` need `misc`, which that key lacks on
purpose. Look for serverless spend with `invoices-v1 --charges -ct serverless` (if the key
may read charges), else in the console; report serverless as unchecked when neither works.

## Inventory (daily while anything exists)

```bash
vastai show instances --raw          # all pages
vastai show volumes --raw
vastai show scheduled-jobs           # jobs that act later: copies, reboots, commands, bids
vastai show endpoints; vastai show workergroups   # serverless also bills; needs `misc`
vastai show deployments                          # category not documented
vastai show user --raw
s=$(( ($(date +%s) / 86400 - 1) * 86400 )); e=$(( s + 86399 ))   # yesterday 00:00:00 and 23:59:59 UTC, unix seconds
vastai show invoices-v1 --charges -s $s -e $e --format tree --limit 100 --raw   # each amount is yesterday's cost
vastai show pending-price-increases
```

A charges row is one contract with its total over the queried window, not one day; its `start`
and `end` are the contract's. So query one closed UTC day and take the whole `amount`s
(follow `next_token`, [billing.md](billing.md)). Taken from the API docs and the CLI 1.7.0
source; real server output was not observed.

Report one row per instance and volume: id, label, type (on-demand, bid, reserved), status,
age, end date, $/h, cost yesterday, disk GB; then total per day, balance, days of credit
left at that rate. Say which commands were refused or failed.

## Flags to raise

| Finding | Why |
|---|---|
| no label, or unknown label | nobody owns it |
| `stopped` / `exited` for more than a day | storage for nothing, or results never fetched |
| `running` with GPU utilisation near zero over two checks | idle or hung job |
| `frozen` | no progress, GPU still billed |
| running longer than the approved hours, or total over the ceiling | approval exceeded |
| `end_date` within 48 h | fetch data now |
| `offline` / `unknown` | data at risk; re-plan from the outside copy |
| bid instance stopped | outbid; decide: raise, move or destroy |
| volume with no instance | billing quietly |
| charges with no matching instance | serverless, volume, or something already destroyed |
| days of credit below the threshold | stop or top up before the automatic stop |

The routine reports and proposes; it changes nothing without the go. A standing approval
("stop instances idle for N hours") must name the action, the condition and the limit.

## Renting and releasing

1. Requirement: GPU/VRAM, disk, hours, data size (skill `ml-compute-sizing`).
2. Search; propose two or three offers in the form of the gate in `SKILL.md`.
3. After the go: search again, `create instance … --label … --cancel-unavail`, at a price no
   higher than approved.
4. Confirm `running`; note id, ceiling, stop time and data destination where the next check
   finds them.
5. At the end: results copied out and verified, then go, then `destroy instance <id>`; delete
   scheduled jobs and unneeded volumes; check `show instances` and `show volumes` again and
   report the final cost from the charges, queried from the rental's first day 00:00:00 to its
   last day 23:59:59 UTC in unix seconds.
