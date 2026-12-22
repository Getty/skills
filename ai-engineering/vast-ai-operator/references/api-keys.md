# API keys

Keys made without restrictions can do everything, including renting, destroying and
transferring credit. Keys do not expire.

## Where the CLI takes the key from

`--api-key` or `VAST_API_KEY` first, else `~/.config/vastai/vast_tfa_key` (2FA session),
else `~/.config/vastai/vast_api_key` (`vastai set api-key`). Give a restricted agent its key
in `VAST_API_KEY` and no key file; `--api-key` would show in the process list. Never read or
print a key file.

## Categories

| Category | Includes |
|---|---|
| `instance_read` | instances, logs, SSH keys, volumes, deposits |
| `instance_write` | create, manage, destroy, copy, cloud copy, execute, bid, prepay, volumes |
| `user_read` | account info and balance, API key list, **environment variables**, SSH keys, cloud connections, templates |
| `user_write` | keys, env-vars, SSH keys, templates, teams, subaccounts |
| `billing_read` / `billing_write` | invoices / transfer credit |
| `misc` | offer, volume and benchmark search **and serverless endpoint and workergroup create/update/delete** |
| `machine_*`, `team_*` | hosting, teams |

## Read-only key for controlling

`readonly.json` (the docs' read-only example plus `billing_read`; built from the docs, not
executed against an account):

```json
{
  "api": {
    "instance_read": {},
    "user_read": {},
    "billing_read": {}
  }
}
```

```bash
vastai create api-key --name controlling-readonly --permission_file readonly.json   # needs a go
```

The value is shown once. Know what it still reaches:

- **Not secret-free.** `user_read` can read account env-vars; logs and instance data can
  carry tokens. Drop `user_read` if the balance is not needed.
- **No `misc`** on purpose: it would allow creating serverless endpoints, which spend money.
  So this key cannot search offers; the renting side does that.
- A refused call means **unknown**, never "none". The docs assign no category to
  `show scheduled-jobs`, `show instance-backups` or `show pending-price-increases`, and the
  charges endpoint behind `invoices-v1 --charges` is not listed under `billing_read`
  either: check each once with the new key and report the gaps.
- To prove it cannot write, try something harmless with the user's go (`label instance` on
  an existing instance) and expect a refusal.

## Narrower keys

Constraints limit an endpoint to ids (`eq`, `gte`, `lte`); such keys can only be made by CLI
or API:

```json
{"api": {"instance_write": {"api.instance.reboot": {"constraints": {"id": {"eq": 1227}}}}}}
```

Endpoint names beyond the documented examples (`api.instance.show`,
`api.instance.request_logs`, `api.instance.reboot`, `api.instance.destroy`) are not
published; do not invent them.

Docs that disagree with CLI 1.7.0: the API-keys guide shows `create api-key --permissions
'{"manage_instances": true}'`; the CLI takes `--permission_file` with the `{"api": {…}}`
form above. One page says the console only makes full-access keys, another that it offers a
permission selection.

Rotating (each needs a go): `reset api-key` takes **no id** and resets the key the CLI is
using at that moment, printing the new value; with the main key loaded, that rotates the
main key. Rotate a scoped key in the console, or `delete api-key <id>` and create a new one.
Delete and reset are immediate.
