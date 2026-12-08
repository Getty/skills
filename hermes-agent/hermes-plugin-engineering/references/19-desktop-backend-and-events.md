# Desktop backend, remote hosts, and events

Separate local UI installation from backend execution. Native Desktop plugins are app-level on the machine running Desktop, even when the selected agent is remote.

The [local root reconciler](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/electron/desktop-plugins-root.ts) materializes unified local package components into the Desktop plugin root. It does not read a remote gateway's filesystem. Native Windows Desktop and a WSL Python backend therefore need deliberate host-specific placement; that is an inference from the local-root contract, not a special WSL plugin API.

## Unified package

A combined package can contain:

| File | Purpose |
| --- | --- |
| `plugin.yaml` and optional Python entry point | Agent plugin metadata/runtime |
| `desktop/plugin.js` | Local native renderer contribution |
| `dashboard/manifest.json` | Backend API declaration, optionally Dashboard UI |
| `dashboard/plugin_api.py` | FastAPI router exposed under the plugin namespace |

The [Desktop guide](https://hermes-agent.nousresearch.com/docs/developer-guide/desktop-plugin-sdk) explains this composition. Backend `plugins.enabled/disabled`, Desktop enable choices, and any capability grants remain separate. Restart the relevant backend after route import/enable changes when required; a frontend hot reload does not reload Python routes.

## Backend API

Export a FastAPI `router` from the declared API file. Validate bodies, object ownership, paths, deadlines, and side effects on the backend. UI visibility is not authorization.

`ctx.rest('/status')` resolves inside `/api/plugins/<id>/status` on the current connection/profile. The [REST/socket implementation](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/src/api/plugins.ts) enforces plugin-path rules and connection handling. Keep any data-fetch result associated with the connection/profile it came from; a later user switch must not retarget an old action.

Do not treat a remote persisted file path as a local filename. Use the SDK's authenticated gateway download operation when available and preserve the captured source scope.

## Event bridge

The supported Python bridge is:

```python
from hermes_cli.plugin_events import broadcast_plugin_event

broadcast_plugin_event("text-metrics", "scan.finished", {"document_id": "example"})
```

Listen through `ctx.onEvent('plugin.text-metrics.scan.finished', listener)`. This is an illustrative event, not proof of a completed scan.

The [event implementation](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugin_events.py) validates identifiers and dictionary payloads, but delivery is process-specific:

| Calling runtime | Desktop delivery |
| --- | --- |
| A process with clients attached on `/api/ws` (`hermes serve`; a local Desktop's gateway, `gateway/run_api.py:1-13`, `tui_gateway/ws.py:679`) | Every attached client, Desktop window or not, not filtered by profile (`tui_gateway/server.py:620-636`) |
| `dashboard.turn_isolation` compute child | Relayed to its `hermes serve` |
| Stdio TUI | Its terminal client is the destination |
| A process with no client attached (messaging-only gateway, `hermes chat`, cron) | Dropped with a debug log |

The module docstring lists `hermes gateway run` among the no-op processes; the code delivers to whatever is attached to that gateway's `/api/ws`, which is where a local Desktop connects. Decide by attachment, not by command name.

`broadcast_plugin_event` is a doorbell: no delivery guarantee and nothing while no window is attached. Poll a read endpoint on load, on reconnect and on a timer as well.

## Session-scoped RPC and events

Since after v0.22.6 a plugin can serve JSON-RPC methods on the gateway socket and push events to one session's viewers ([plugin RPC](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugin_rpc.py); docs: `website/docs/developer-guide/plugins/index.md:2372-2440`):

- `ctx.register_rpc(name, handler)` serves `plugin.<plugin_id>.<name>`; the handler is called as `handler(params, *, session_id, **kwargs)` off the gateway loop in the owning profile, and its JSON return is the result. An exception answers error `4001`, reason `plugin_rpc_failed`.
- `ctx.emit_to_session(session_id, event, payload)` sends `plugin.<plugin_id>.<event>` to that session's viewers only and replays it on reconnect; it returns `False` when nobody views the session or the process holds none.
- Only a gateway that owns sessions serves them (others answer `-32601`; in `hermes chat`, cron or a turn-isolation child `emit_to_session` returns `False`). Detect `plugin-rpc-v1` in `runtime.describe` `capabilities` first; without it, assume no plugin RPC. Beyond the `session:control` capability and the session's own authorization, any client the gateway authenticated can call any plugin method with any params: check the params inside the handler.

A Desktop half that calls the gateway through the SDK goes through Desktop's client-side protocol layer, which rewrites some params; on a local gateway, for example, `session.create` always gets `source: 'gui'` (`apps/desktop/src/api/canonical-protocol.ts:556`).

For work originating elsewhere, persist results in a service/datastore reachable by the Desktop backend or use an explicit authenticated bridge. Do not pretend a Python module global is a cross-process bus.

## Socket fallback

At this snapshot, `ctx.socket` is a no-op on OAuth remote connections. Keep polling or another documented supported event path. Treat notification events as cache invalidation hints; retain a read endpoint for initial load, reconnection, missed events, and authoritative state.

