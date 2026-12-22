# Billing

## What bills, when

| Item | Billed |
|---|---|
| GPU | per second while running or frozen; not while loading, stopped or offline |
| Storage (instance disk, volumes) | every second it exists and the host is online, **stopped too** (typically at a higher rate than while running) |
| Bandwidth | every byte in and out, in any state; not shown in the $/h figure |

Rates are per offer and differ widely.

## Zero balance

- Instances are stopped; storage keeps billing into a negative balance.
- **Saved card:** it is charged to cover the balance, also without autobilling; data stays.
- **No card:** after a grace buffer, instances, volumes and data are deleted.
- Autobilling (console) tops up below a threshold. Set the low-balance e-mail below that
  threshold, so a failing card is noticed.
- A spending limit therefore needs: no unattended rentals, a daily check, and a user
  decision about the saved card.

Spent credit is not refunded; unspent card-bought credit usually is, on request.

## Looking it up

```bash
vastai show user --raw                 # balance, credit, autobilling threshold
vastai show instances --raw            # dph_total, disk_space, start_date, end_date, is_bid
vastai show invoices-v1 --charges -s 2026-12-01 -e 2026-12-22 --format tree --limit 100 --raw
vastai show invoices-v1 --invoices -s 2026-12-01 -e 2026-12-22 --limit 100 --raw   # payments
vastai show deposit <id>               # reserved prepayment
```

- **Cost per instance comes from the charges**: each entry is one instance or volume with its
  total over the queried window and its parts (GPU, disk, bandwidth down, up). For cost per
  day, query one day ([admin-routine.md](admin-routine.md)). `-ct instance volume serverless`
  narrows. Default window is 7 days; `--raw` returns one page, so repeat with
  `--next-token <token>` until `next_token` is empty.
- A `-s`/`-e` date means 00:00 UTC of that day, both bounds inclusive: `-e <date>` misses
  later payments of that day. For whole days give unix seconds, the end at 23:59:59 UTC.
- Pass `-s` and `-e` together: with only one of them as a date, CLI 1.7.0 crashes with a
  `TypeError`.
- `dph_total` × 24 is the forecast for a **running** instance, without bandwidth. For a
  stopped one take the disk part of its one-day charges.
- `show user` has both `balance` and `credit`; which one is spendable was not verified, so
  compare once with the console before building a threshold on it.
- `show invoices` (without `-v1`) is deprecated.
