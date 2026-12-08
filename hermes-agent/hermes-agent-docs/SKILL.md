---
name: hermes-agent-docs
description: "Use when a question is how NousResearch Hermes Agent does something or where something lives in it — a config.yaml key, a hermes CLI command, a plugin, hook or tool contract, profiles, the gateway, Desktop or Dashboard — before answering from memory or guessing."
---

# Hermes Agent docs

Hermes Agent carries its documentation in its own repository: `website/docs/`, about 440
pages beside the code they describe. Read the copy that matches the build in question; the
online site is rebuilt from `main` and can describe features the installed release lacks.

## 1. Name the build

```bash
hermes --version
git -C <checkout> describe --tags --match 'v[0-9]*'
```

The first line names the version; the second, `Install directory: <path>`, is where the code
runs from. Forms of the first line:

| Install | First line |
|---|---|
| Source checkout, stable channel | `Hermes Agent v0.23.6 (2026.9.24) · stable · local a6d60eda2aa6` |
| Source checkout, between releases | `Hermes Agent v0.22.6+414.gad2b705 (2026.9.24) · …` (414 commits past the tag) |
| Desktop bundle | `Hermes Agent v0.23.6 · stable` (or `· canary`, `· commit-build · <sha>`) |

The date in parentheses is a source constant, not the build date. One commit can carry
several tags (`rc.5-v0.23.6`, `v0.23.6`); `--match 'v[0-9]*'` picks the release. A `hermes`
command may create a missing home: on a machine without one, set `HERMES_HOME` to a
throwaway directory first.

## 2. Find the docs

| Install | Checkout with `website/docs/` |
|---|---|
| `install.sh` (Linux, macOS, WSL) | `$HERMES_HOME/hermes-agent`, default `~/.hermes/hermes-agent` |
| `install.ps1` (Windows, also with `-IncludeDesktop`) | `%LOCALAPPDATA%\hermes\hermes-agent`, or `$HERMES_HOME\hermes-agent` |
| `install.sh --dir` / `HERMES_INSTALL_DIR`, `install.ps1 -InstallDir` | that directory |
| Desktop bundle: Microsoft Store, `.appinstaller` MSIX, macOS DMG, Linux AppImage | **none** |

A Desktop bundle runs a source snapshot inside the app package (`resources/agent-payload/`)
without `.git`, `website/`, `apps/` or tests. On such a machine, and where Hermes is not
installed, clone the docs at the release tag the build names:

```bash
git clone --depth 1 --filter=blob:none --sparse --branch v0.23.6 \
  https://github.com/NousResearch/hermes-agent.git hermes-docs
git -C hermes-docs sparse-checkout set website/docs   # about 22 MB
```

Add the source directories you need to the same `sparse-checkout set` call. The online
docs are `https://hermes-agent.nousresearch.com/docs/` (`/docs/llms.txt` is the page index,
`/docs/llms-full.txt` all pages in one file); use them only when the build is current `main`
or the question is not version-sensitive.

## 3. Search

```bash
rg -n -i 'approval transport' website/docs --glob '!user-guide/skills/**'
```

`user-guide/skills/` holds about 190 pages generated from the bundled skills; leave it out
unless the question is about one.

| Question | Folder |
|---|---|
| Install, update, platform support, official domains | `getting-started/` |
| What a feature does and how to configure it | `user-guide/features/`, `user-guide/configuration.md` |
| Which file holds what (`SOUL.md`, `config.yaml`, memories) | `user-guide/which-file-does-what.md` |
| Telegram, Slack, Discord and the other channels | `user-guide/messaging/` |
| Desktop app, profiles, sessions, Windows | `user-guide/desktop.md`, `profiles.md`, `windows-native.md` |
| Plugin, hook, middleware, provider or adapter contracts | `developer-guide/` (`plugins/index.md`, `desktop-plugin-sdk.md`) |
| How the code is laid out | `developer-guide/architecture.md` |
| CLI commands, slash commands, env vars, toolsets | `reference/` |
| Walkthroughs | `guides/` |

## 4. Anchors in the source tree

| Subject | Where |
|---|---|
| Plugin API (`PluginContext`), discovery, loader, manifest | `hermes_cli/plugins_context.py`, `plugins_discovery.py`, `plugins_loader.py`, `plugins_manifest.py`; hook names `hermes_cli/plugins.py` (`VALID_HOOKS`) |
| Bundled plugins and platform adapters | `plugins/`, `plugins/platforms/<name>/` |
| Tools and toolsets | `tools/` (`tools/registry.py`), `toolsets.py`, `agent/tool_executor.py` |
| Skills | bundled `skills/`, `optional-skills/`; loader `tools/skills_tool.py`, `agent/skill_utils.py` |
| Config | `$HERMES_HOME/config.yaml`; defaults `hermes_cli/config_defaults.py`; example `cli-config.yaml.example` |
| Profiles | `<root home>/profiles/<name>/`; code `hermes_cli/profiles.py` |
| Gateway | `gateway/` (`gateway/platforms/base.py`), `tui_gateway/` |
| Desktop | `apps/desktop/` (`electron/`, plugin SDK `src/sdk/`, `src/contrib/`) |
| Dashboard | frontend `web/`; server and plugin API `hermes_cli/web_server*.py` |

Most top-level directories carry an `AGENTS.md` that maps the directory.

## 5. The docs can lag the code

Before code relies on an interface — a `ctx.*` method, a hook's kwargs or return, a config
key, a wire field — open its definition in the source of the same build and cite it as
`file:line`. One case at v0.23.6: `developer-guide/plugins/index.md:1451` says plugin skills
are not listed in the system prompt's `<available_skills>`; `agent/prompt_builder.py:1198`
lists every skill an enabled plugin registered. Where the two disagree, the code is what
runs; say which one you followed.

Building a plugin, adapter, provider or Desktop/Dashboard extension: `hermes-plugin-engineering`.
