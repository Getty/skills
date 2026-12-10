# Sources and compatibility

Reviewed: **2026-12-08, Europe/Berlin**, against the source of Hermes Agent **v0.23.6**.

## Evidence baseline

Pinned Hermes source: tag `v0.23.6` = [a6d60eda2aa6d0bf59189a79647ca8e35600a141](https://github.com/NousResearch/hermes-agent/commit/a6d60eda2aa6d0bf59189a79647ca8e35600a141), commit dated 2026-12-01, release published 2026-12-02. The previous baseline was `158fd638da1629c8e62caf9ade1515d162def8ab` (a `main` commit of 2026-10-03), 31 790 commits earlier. This pin is a reference baseline, not a required user version.

Claims were read in source at the pin and in the `website/docs/` of the same tag. No live Hermes agent, production gateway, Telegram bot or Desktop binary was operated for this review, and nothing ran on Windows. Code examples are original, narrowly scoped illustrations of the contracts read. Check every host or API claim on the user's target build. Later additions that were run on a real v0.23.6, on Linux and Windows 11, say "executed" and name the run (hccs, the `hermes-claude-code-sessions` plugin, 2026-12-08: install scan, skill index clip, tool contract test).

## Documentation

The references link the online docs (`https://hermes-agent.nousresearch.com/docs/…`). That site is rebuilt from `main`, so it can be newer than the target build. Read the same page under `website/docs/` of the target's own checkout or a clone at its release tag; skill `hermes-agent-docs` shows where that copy lives and how to search it. A link `…/docs/developer-guide/plugins` is the file `website/docs/developer-guide/plugins/index.md`; other links map to `<path>.md`.

The portable package format is specified outside Hermes at [Agent Plugins](https://agent-plugins.org/); check the Hermes loader for the subset it implements.

## Pinned source registry

Use the same commit for related files rather than mixing revisions.

| Source path | Reason to inspect |
| --- | --- |
| [hermes_cli/plugins_context.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_context.py) | `PluginContext`: every `ctx.*` registrar and facade, `register_tool`, `call_mcp`, `inject_message`, native handlers |
| [hermes_cli/plugins.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins.py) | `VALID_HOOKS` (accepted hook names, also the shell-hook allow-list), hook firing |
| [hermes_cli/plugins_content.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_content.py) | `register_skill` and other content registrars |
| [hermes_cli/plugins_injection.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_injection.py) | Injection routing: REPL, TUI/Desktop slot, gateway key, `origin`, keyless |
| [hermes_cli/plugin_rpc.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugin_rpc.py) | `register_rpc`, `emit_to_session` |
| [hermes_cli/plugins_manifest.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_manifest.py) | Manifest fields, kinds, additive metadata |
| [hermes_cli/plugins_discovery.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_discovery.py) | Sources, precedence, `plugins.enabled`/`disabled` gate |
| [hermes_cli/plugins_loader.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_loader.py) | Import, `register(ctx)`, `requires_hermes` gate, portable packages |
| [hermes_cli/plugins_state.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_state.py) | Scoped settings, durable JSON, locking |
| [hermes_cli/middleware.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/middleware.py) | Execution-chain error and single-use behavior |
| [hermes_cli/plugin_capabilities.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugin_capabilities.py) | Declared capability IDs and their legacy gates |
| [hermes_cli/platform_actions.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/platform_actions.py) | Narrow verbs, supported platforms, process/profile gates |
| [hermes_cli/plugin_events.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugin_events.py) | Event validation and per-process delivery |
| [tools/registry.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/tools/registry.py) | Tool dispatch, context kwargs filtered by handler signature |
| [agent/tool_executor.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/agent/tool_executor.py) | Tool deadlines, worker threads, interrupt grace |
| [gateway/session.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/gateway/session.py) | Canonical session key and persistence boundary |
| [gateway/platforms/event.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/gateway/platforms/event.py) | MessageEvent and source metadata |
| [gateway/platforms/base.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/gateway/platforms/base.py) | Adapter lifecycle and native handler wiring |
| [plugins/platforms/telegram/adapter.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/plugins/platforms/telegram/adapter.py) | Telegram implementation; every adapter lives under `plugins/platforms/` |
| [gateway/outbound/send.py](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/gateway/outbound/send.py) | Host outbound helpers; `send_message` deliberately not model-callable (moved from `tools/send_message_tool.py`) |
| [Desktop contribution context](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/src/contrib/plugin.ts) | Native PluginContext and plugin interface |
| [Desktop contribution types](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/src/contrib/types.ts) | Contribution fields and nonreactive `when` semantics |
| [Desktop runtime loader](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/src/contrib/runtime-loader.ts) | Local load, import allowlist, enablement, error isolation |
| [Desktop SDK exports](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/src/sdk/index.ts) | Public import inventory, `host` |
| [Desktop root reconciliation](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/electron/desktop-plugins-root.ts) | App-level local root and unified copies |
| [Desktop plugin API client](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/src/api/plugins.ts) | Connection/profile REST and OAuth socket limitation |
| [Desktop canonical protocol](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/apps/desktop/src/api/canonical-protocol.ts) | Client-side rewriting of gateway calls (e.g. `session.create` `source` forced to `gui`) |

## Known moving boundaries

- `PluginContext` moved out of `hermes_cli/plugins.py` into `hermes_cli/plugins_context.py` and mixin modules; `plugins.py` keeps the hook set. A link or import to the old place finds the hooks, not the registrars.
- Internal import paths are not contract. The Sep 2026 split into `<stem>_<topic>` modules (PR #102117) ended its compatibility layer on 2026-09-14; a plugin importing an old path fails with `ImportError`, shown in `hermes plugins list` (`website/docs/developer-guide/plugins/index.md:303-308`). Use `ctx`.
- Overview pages contain stale hook counts. Use `VALID_HOOKS` and the event catalog; do not hardcode a count.
- The docs can trail the code inside one release: `developer-guide/plugins/index.md:1451` says plugin skills stay out of `<available_skills>`, while `agent/prompt_builder.py:1198` lists every skill an enabled plugin registered.
- Native and portable MCP examples can use different historical name spellings. Discover actual names from the target host.
- Desktop `when()` is not an independent reactive subscription, and disabled module inventory may still evaluate ESM before skipping registration.
- `broadcast_plugin_event` reaches the clients attached to the calling process (`tui_gateway/server.py:620-636`); a messaging-only gateway, `hermes chat` or cron delivers nothing. Its docstring still names `hermes gateway run` as a no-op although a local Desktop attaches to that gateway's `/api/ws`. OAuth remote plugin sockets need a fallback.
- Plugin RPC methods and session-scoped plugin events (`ctx.register_rpc`, `ctx.emit_to_session`) arrived after v0.22.6; detect them through `plugin-rpc-v1` in `runtime.describe`.
- Manifest schema version, advisory API metadata, package version, backend version, Desktop build, and portable-spec version are separate.

## Refresh procedure

Capture the user's target versions (skill `hermes-agent-docs`, step 1). Read the relevant docs at that tag, resolve the immutable source revision, compare the actual interfaces with `file:line`, then run a behavioral test on each requested surface. Update only changed references and their support evidence; preserve old-state compatibility notes.

Treat this skill's recommendations as engineering judgment unless explicitly tied to an upstream contract. Do not convert an untested inference or a source-only capability into a deployed support guarantee.
