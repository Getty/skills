![skills](assets/github.png)

# Getty/skills

**The skills that don't belong to any one project.**

Skills for agents in Claude Code and Codex: knowledge that applies across many projects
and has no single home of its own. A skill lives here only as long as nothing else
claims it — the moment it belongs to one specific project, it moves there.

## Install

With [skilletor](https://github.com/Getty/skilletor), add this repo as a source of your
project:

```bash
skilletor add getty https://github.com/Getty/skills.git --project
```

Or take every skill at once, as the plugin `skills` from
[Getty's marketplace](https://github.com/Getty/marketplace):

```
/plugin marketplace add https://github.com/Getty/marketplace.git          # Claude Code
/plugin install skills@getty

codex plugin marketplace add https://github.com/Getty/marketplace.git     # Codex
codex plugin add skills@getty
```

## First run

List the skills, then install the ones the project needs:

```bash
skilletor available getty           # see what's on offer
skilletor install getty-perl-moo@getty getty-git-usage@getty --project
```

## More

- [Every skill, one line each](docs/skills.md)
- [Installing in detail](docs/installing.md) — owner-name short form, trying an
  unpushed change, the three distribution routes, the getty-bun skills
- [House rules](docs/house-rules.md) — the rules and bundles a repo with an agent team loads
- [Contributing](docs/contributing.md) — naming, adding a skill, the `bin/skills` manager

## What's in it

| Group | Skills | What it holds |
|---|---|---|
| [ai-engineering](ai-engineering/README.md) | 6 | Building and running systems on top of models — the AMD ROCm GPU stack, inference serving with vLLM, sizing GPU jobs and renting GPUs on vast.ai, AI-assisted scraping and extraction with evidence-backed records, a browser machine for logged-in sessions |
| [authoring](authoring/README.md) | 5 | Skills about skills — writing them, mining them out of existing code, compressing them, the library's own rules, and the agent team that consumes them |
| [claude](claude/README.md) | 5 | Working with Claude itself — headless spawning, talking across running sessions, sessions on a Windows host, routing work across model tiers, building plugins for Claude Code |
| [codex](codex/README.md) | 3 | Working with Codex — non-interactive runs, reaching threads that already exist, building plugins |
| [compliance-and-governance](compliance-and-governance/README.md) | 14 | EU law for an AI platform as engineering work — GDPR, AI Act, data and IP, consumer and B2B contracts, billing and tax, accessibility, content safety, cybersecurity, with German overlays |
| [data-sources-and-standards](data-sources-and-standards/README.md) | 8 | Data that arrives from outside and the standards it is written in — Wikidata and OpenStreetMap, geodata formats, financial identifiers, XBRL and FIBO, GS1 EPCIS traceability, IPTC news exchange |
| [databases](databases/README.md) | 1 | Data stores themselves — PostgreSQL with pgvector and Apache AGE: schema, indexes, retrieval, consistency, recovery |
| [development](development/README.md) | 3 | Engineering practice independent of language — debugging discipline, project scaffolding, Lua engineering |
| [game-development](game-development/README.md) | 7 | Games that bots and LLM agents can play, balanced by simulation — seat interface, policy leagues and ablation, economy flows, cost curves, payoff matrices, pathfinding and navigation, editable terrain, Unreal Engine Lua integration, Spine 2D skeletal animation |
| [git](git/README.md) | 2 | How repositories are used, and how commit messages are written |
| [hermes-agent](hermes-agent/README.md) | 2 | NousResearch Hermes Agent — finding its docs and source for the running build, and extending the agent, its messaging gateway, and the Desktop and Dashboard surfaces |
| [javascript](javascript/README.md) | 2 | React and Electron — renderer, library choice and React Flow; main/preload boundary, security, packaging and updates |
| [perl](perl/README.md) | 15 | House style, object systems including Mojo::Base, typing, DSL sugar, async, MCP, XS and Alien, release tooling, standalone PAR binaries |
| [rules-and-reasoning](rules-and-reasoning/README.md) | 9 | Logic an engine evaluates, one language per skill — DMN, FEEL and RUML decision models, Cedar, OPA/Rego and XACML authorization policies, CEL and JSON Logic expressions, PDDL planning |
| [semantic-web](semantic-web/README.md) | 7 | The W3C graph stack, one standard per skill — RDF, JSON-LD, OWL 2, SHACL, SPARQL, SKOS and PROV-O, independent of any store or library |
| [smart-home](smart-home/README.md) | 9 | Home Assistant with its automations and extensions, FRITZ!Box, radio networks, device families, ESPHome and MQTT, cameras and media |
| [social-media](social-media/README.md) | 2 | LinkedIn and Twitch — platform mechanics, content practice, and the DACH legal duties that have no US equivalent |
| [storytold-craft](storytold-craft/README.md) | 16 | Operating the Storytold Craft editors as an agent — one skill per application, its CLI and MCP server, plus an overview that routes between them |
| [system-and-network-administration](system-and-network-administration/README.md) | 19 | Machines, routers and switches, virtualization, directory services, hosting, storage, containers, Kubernetes, TLS and PKI, job queues, admin automation |
| [web](web/README.md) | 2 | Hugo itself — configuration, templates, Pipes, modules and migrations — and Getty's Hugo-site Docker, layout, CI and deployment conventions |

Each group README describes every skill in it: what it covers, and when to load it.

## Licence

Copyright (c) 2026 Torsten Raudssus.

This is free software; you can redistribute it and/or modify it under the terms of the
[Artistic License 2.0](LICENSE) — the Perl licence, because that is where most of this
came from.
