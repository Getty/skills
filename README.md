![skills](assets/github.png)

# Getty/skills

**The skills that don't belong to any one project.**

Skills installed with [skilletor](https://github.com/Getty/skilletor) live in
whichever repo owns them — a Perl module keeps its Perl skill, a Kubernetes cluster repo
keeps its cluster skill. This repo holds the rest: knowledge that applies across many
projects and has no single home of its own.

**The rule: a skill lives here only as long as nothing else claims it.** The moment a
skill belongs to one specific project, it moves there and this repo drops the link.

## The groups

| Group | Skills | What it holds |
|---|---|---|
| [ai-engineering](ai-engineering/README.md) | 3 | Building and running systems on top of models — the AMD ROCm GPU stack, inference serving with vLLM, AI-assisted scraping and extraction with evidence-backed records |
| [authoring](authoring/README.md) | 5 | Skills about skills — writing them, mining them out of existing code, compressing them, the library's own rules, and the agent team that consumes them |
| [claude](claude/README.md) | 4 | Working with Claude itself — headless spawning, talking across running sessions, routing work across model tiers, building plugins for Claude Code |
| [codex](codex/README.md) | 3 | Working with Codex — non-interactive runs, reaching threads that already exist, building plugins |
| [compliance-and-governance](compliance-and-governance/README.md) | 14 | EU law for an AI platform as engineering work — GDPR, AI Act, data and IP, consumer and B2B contracts, billing and tax, accessibility, content safety, cybersecurity, with German overlays |
| [data-sources-and-standards](data-sources-and-standards/README.md) | 8 | Data that arrives from outside and the standards it is written in — Wikidata and OpenStreetMap, geodata formats, financial identifiers, XBRL and FIBO, GS1 EPCIS traceability, IPTC news exchange |
| [databases](databases/README.md) | 1 | Data stores themselves — PostgreSQL with pgvector and Apache AGE: schema, indexes, retrieval, consistency, recovery |
| [development](development/README.md) | 4 | Engineering practice independent of language — debugging discipline, project scaffolding, coordination hubs, Lua engineering |
| [game-development](game-development/README.md) | 6 | Games that bots and LLM agents can play, balanced by simulation — seat interface, policy leagues and ablation, economy flows, cost curves, payoff matrices, pathfinding and navigation, editable terrain, Unreal Engine Lua integration |
| [git](git/README.md) | 2 | How repositories are used, and how commit messages are written |
| [hermes-agent](hermes-agent/README.md) | 1 | NousResearch Hermes Agent — extending the agent, its messaging gateway, and the Desktop and Dashboard surfaces |
| [javascript](javascript/README.md) | 2 | React and Electron — renderer, library choice and React Flow; main/preload boundary, security, packaging and updates |
| [perl](perl/README.md) | 15 | House style, object systems including Mojo::Base, typing, DSL sugar, async, MCP, XS and Alien, release tooling, standalone PAR binaries |
| [rules-and-reasoning](rules-and-reasoning/README.md) | 9 | Logic an engine evaluates, one language per skill — DMN, FEEL and RUML decision models, Cedar, OPA/Rego and XACML authorization policies, CEL and JSON Logic expressions, PDDL planning |
| [semantic-web](semantic-web/README.md) | 7 | The W3C graph stack, one standard per skill — RDF, JSON-LD, OWL 2, SHACL, SPARQL, SKOS and PROV-O, independent of any store or library |
| [smart-home](smart-home/README.md) | 9 | Home Assistant with its automations and extensions, FRITZ!Box, radio networks, device families, ESPHome and MQTT, cameras and media |
| [social-media](social-media/README.md) | 2 | LinkedIn and Twitch — platform mechanics, content practice, and the DACH legal duties that have no US equivalent |
| [storytold-craft](storytold-craft/README.md) | 16 | Operating the Storytold Craft editors as an agent — one skill per application, its CLI and MCP server, plus an overview that routes between them |
| [system-and-network-administration](system-and-network-administration/README.md) | 18 | Machines, routers and switches, virtualization, directory services, hosting, storage, containers, Kubernetes, TLS and PKI, job queues, admin automation |

Each group README describes every skill in it: what it covers, and when to load it.

## Every skill

### [ai-engineering](ai-engineering/README.md)

| Skill | What it is |
|---|---|
| [ai-web-scraping](ai-engineering/ai-web-scraping/SKILL.md) | Websites into datasets or RAG corpora: acquisition and extraction chosen apart, field states, evidence spans, crawl policy |
| [rocm-engineering](ai-engineering/rocm-engineering/SKILL.md) | AMD GPU workloads on ROCm: support boundaries, install, HIP and CUDA porting, AI frameworks, multi-GPU, profiling |
| [vllm-operator](ai-engineering/vllm-operator/SKILL.md) | Running vLLM on small GPU hardware: capacity, caching, benchmarking, tuning |

### [authoring](authoring/README.md)

| Skill | What it is |
|---|---|
| [getty-agent-team](authoring/getty-agent-team/SKILL.md) | Getty's preset for the plugin agent-construction-kit: his answers, role skills, CPAN specifics and old names for a repo's agent team |
| [getty-skill-library](authoring/getty-skill-library/SKILL.md) | Where a skill lives, what it is named, and how an edit reaches its consumers |
| [skill-authoring](authoring/skill-authoring/SKILL.md) | Writing a SKILL.md that fires from its description and then gets followed |
| [skill-compressor](authoring/skill-compressor/SKILL.md) | Shrinking or merging skills without losing the rules that drive behaviour |
| [skill-mining](authoring/skill-mining/SKILL.md) | Deriving skill content from a codebase instead of inventing conventions |

### [claude](claude/README.md)

| Skill | What it is |
|---|---|
| [claude-code-plugin-engineering](claude/claude-code-plugin-engineering/SKILL.md) | Building a Claude Code plugin: picking the mechanism, hooks and mods, loading, distribution |
| [claude-cross-session](claude/claude-cross-session/SKILL.md) | One Claude session starting, watching and messaging another |
| [claude-headless](claude/claude-headless/SKILL.md) | Driving Claude Code as a subprocess: `-p`, JSON, permissions, the multi-turn channel |
| [model-routing](claude/model-routing/SKILL.md) | Choosing a model tier by the hardest dimension the work routinely hits |

### [codex](codex/README.md)

| Skill | What it is |
|---|---|
| [codex-cross-session](codex/codex-cross-session/SKILL.md) | Reaching an existing Codex thread: the queue, the daemon, `--remote` |
| [codex-headless](codex/codex-headless/SKILL.md) | `codex exec` non-interactively: JSONL events, sandboxes, resuming a thread |
| [codex-plugin-engineering](codex/codex-plugin-engineering/SKILL.md) | Building a Codex plugin: package formats, hooks, MCP, and what each host actually runs |

### [compliance-and-governance](compliance-and-governance/README.md)

| Skill | What it is |
|---|---|
| [eu-ai-act](compliance-and-governance/eu-ai-act/SKILL.md) | AI Act classification and duties per feature, actor and model version, on the 2026-amended timeline |
| [eu-ai-data-ip](compliance-and-governance/eu-ai-data-ip/SKILL.md) | Rights for training data, RAG sources, scraping, model weights and outputs, with German copyright overlay |
| [eu-platform-accessibility](compliance-and-governance/eu-platform-accessibility/SKILL.md) | EAA and BFSG scope, then complete user journeys tested with keyboard and screen reader |
| [eu-platform-agent-assurance](compliance-and-governance/eu-platform-agent-assurance/SKILL.md) | Compliance evidence, release gates and agent permissions for agent-built software |
| [eu-platform-billing-tax](compliance-and-governance/eu-platform-billing-tax/SKILL.md) | Metering, VAT and OSS, German e-invoicing, retention, credits and payment-regulation screening |
| [eu-platform-business-contracts](compliance-and-governance/eu-platform-business-contracts/SKILL.md) | B2B contracts in both directions: DPAs, SLAs, vendor terms, Data Act switching, promises as controls |
| [eu-platform-compliance](compliance-and-governance/eu-platform-compliance/SKILL.md) | The entry point: platform profile, applicability register, routing to the specialists |
| [eu-platform-consumer-commerce](compliance-and-governance/eu-platform-consumer-commerce/SKILL.md) | B2C checkout, pricing, withdrawal, cancellation and digital-product remedies, German adapter |
| [eu-platform-content-safety](compliance-and-governance/eu-platform-content-safety/SKILL.md) | DSA classification, notices and appeals, minors, government orders, German DDG and youth law |
| [eu-platform-cybersecurity](compliance-and-governance/eu-platform-cybersecurity/SKILL.md) | Security controls and evidence, NIS2/BSIG and CRA scope, incident reporting clocks |
| [eu-platform-data-governance](compliance-and-governance/eu-platform-data-governance/SKILL.md) | Data lifecycle: inventory, retention, deletion, RAG and training provenance, vendors and transfers |
| [eu-platform-privacy](compliance-and-governance/eu-platform-privacy/SKILL.md) | GDPR roles, lawful bases, DPIA, rights, automated decisions and breaches, BDSG overlay |
| [eu-platform-regulatory-watch](compliance-and-governance/eu-platform-regulatory-watch/SKILL.md) | Versioned legal source register and change-impact review, without self-installed monitoring |
| [eu-platform-tracking-marketing](compliance-and-governance/eu-platform-tracking-marketing/SKILL.md) | Cookies, SDKs, consent and direct marketing — device access, processing and contact kept apart |

### [data-sources-and-standards](data-sources-and-standards/README.md)

| Skill | What it is |
|---|---|
| [fibo-integration](data-sources-and-standards/fibo-integration/SKILL.md) | FIBO as a vocabulary of financial concepts: modules, IRIs, releases and imports, mappings, extensions |
| [financial-identifiers](data-sources-and-standards/financial-identifiers/SKILL.md) | LEI and GLEIF, ISIN, MIC, CFI, FISN, tickers — entity, instrument and listing identity kept apart |
| [geospatial-standards](data-sources-and-standards/geospatial-standards/SKILL.md) | Coordinate reference systems, Simple Features, GeoJSON, GeoPackage, GeoParquet, GeoSPARQL, OGC API Features |
| [gs1-epcis](data-sources-and-standards/gs1-epcis/SKILL.md) | EPCIS 2.x traceability events and the Core Business Vocabulary: identifiers, corrections, sensors, interfaces |
| [iptc-news-standards](data-sources-and-standards/iptc-news-standards/SKILL.md) | NewsML-G2, ninjs, NewsCodes and Media Topics: revisions, corrections, embargo, taxonomy mapping |
| [openstreetmap-data](data-sources-and-standards/openstreetmap-data/SKILL.md) | The OSM data model, extracts and updates, geometry assembly, service boundaries, ODbL obligations |
| [wikibase-data](data-sources-and-standards/wikibase-data/SKILL.md) | Wikidata and Wikibase: entity JSON, dumps and RDF, ranks, qualifiers and references, updates, reconciliation |
| [xbrl-reporting-standards](data-sources-and-standards/xbrl-reporting-standards/SKILL.md) | XBRL 2.1, Dimensions, Inline XBRL and OIM: facts and contexts, taxonomies, SEC and ESEF filing profiles |

### [databases](databases/README.md)

| Skill | What it is |
|---|---|
| [postgres-vector-graph](databases/postgres-vector-graph/SKILL.md) | PostgreSQL 18 with pgvector and Apache AGE: relational, vector and graph in one system |

### [development](development/README.md)

| Skill | What it is |
|---|---|
| [feedback-loop-debugging](development/feedback-loop-debugging/SKILL.md) | A six-phase discipline for hard bugs, built on a fast pass/fail signal |
| [getty-create-software](development/getty-create-software/SKILL.md) | Scaffolding a new project from the signals that reveal its type |
| [getty-developer-hub](development/getty-developer-hub/SKILL.md) | Coordination hubs for a family of repos: layout, hub vs. product repo, delegation (headless run, hub agent, bulk job), the register |
| [lua-engineering](development/lua-engineering/SKILL.md) | Lua 5.1–5.5, LuaJIT and Luau: semantics, embedding and the C API, modules and reload, sandboxing, performance, tooling |

### [game-development](game-development/README.md)

| Skill | What it is |
|---|---|
| [ai-playable-games](game-development/ai-playable-games/SKILL.md) | One seat protocol for humans, bots and LLM agents: views, orders, rejections, replay, untrusted player text |
| [game-balance-math](game-development/game-balance-math/SKILL.md) | Economy flow graphs, money loops, feedback loops, cost curves, payoff matrices |
| [game-pathfinding-navigation](game-development/game-pathfinding-navigation/SKILL.md) | Graphs, grids and navmeshes, A* and D* Lite, flow fields, local avoidance, multi-agent reservations, engine adapters |
| [polygon-terrain-simulation](game-development/polygon-terrain-simulation/SKILL.md) | Editable polygon terrain: generation and climate, layered materials, earthworks, water and erosion, persistence and streaming |
| [simulation-balancing](game-development/simulation-balancing/SKILL.md) | The sim as balance instrument: policy league, paired runs, sample sizes, mechanic ablation |
| [unreal-lua-engineering](game-development/unreal-lua-engineering/SKILL.md) | Lua gameplay in Unreal Engine 5.8: UnLua, sluaunreal, LuaMachine or a custom embedding, world-scoped states, networking, packaging, build evidence |

### [git](git/README.md)

| Skill | What it is |
|---|---|
| [getty-git-commit-style](git/getty-git-commit-style/SKILL.md) | The norm for every commit: summary imperative or `<component>: <what>`, never a type prefix, one body line per change, no signoff, and the `Changes` file every repo keeps: format, entries, version line |
| [getty-git-usage](git/getty-git-usage/SKILL.md) | Linear history: rebase over merge, `--force-with-lease` after it, stacked branches, commit early and often |

### [hermes-agent](hermes-agent/README.md)

| Skill | What it is |
|---|---|
| [hermes-plugin-engineering](hermes-agent/hermes-plugin-engineering/SKILL.md) | Extending Hermes Agent: tools, hooks, middleware, providers, gateway adapters, Desktop |

### [javascript](javascript/README.md)

| Skill | What it is |
|---|---|
| [electron-desktop-engineering](javascript/electron-desktop-engineering/SKILL.md) | Electron apps: process and trust boundaries, validated IPC, packaging, signing and updates |
| [react-ecosystem-engineering](javascript/react-ecosystem-engineering/SKILL.md) | React and its library ecosystem: state, SSR/RSC, forms, UI systems, React Flow, testing |

### [perl](perl/README.md)

| Skill | What it is |
|---|---|
| [getty-perl-core](perl/getty-perl-core/SKILL.md) | The base layer: module loading, object-system choice, errors, subroutine shape |
| [getty-perl-distribution](perl/getty-perl-distribution/SKILL.md) | Creating a CPAN distribution, or bringing an existing one to house standard |
| [getty-perl-moo](perl/getty-perl-moo/SKILL.md) | Moo classes and roles — roles for reuse, inheritance only for a stable is-a |
| [getty-perl-moose](perl/getty-perl-moose/SKILL.md) | The same shape in Moose, plus `make_immutable` on every class |
| [getty-perl-pod](perl/getty-perl-pod/SKILL.md) | POD under `[@Author::GETTY]`: the `=attr`/`=method`/`=opt` commands and what Pod::Weaver generates |
| [getty-perl-release-author-getty](perl/getty-perl-release-author-getty/SKILL.md) | What `[@Author::GETTY]` adds to a `dist.ini`: options, versioning, the release workflow |
| [getty-perl-sugar](perl/getty-perl-sugar/SKILL.md) | Designing a new DSL: registering keywords, a metadata registry, one shared runner |
| [getty-perl-typing](perl/getty-perl-typing/SKILL.md) | Whether a project needs a type system at all, and which one is cheap here |
| [perl-alien](perl/perl-alien/SKILL.md) | `Alien::Build`: providing a C library or tool through CPAN |
| [perl-io-async-future](perl/perl-io-async-future/SKILL.md) | PEVANS-style async Perl, and its unforgiving lifetime rules |
| [perl-mcp](perl/perl-mcp/SKILL.md) | Building an MCP server in Perl with `MCP::Server` |
| [perl-mojo](perl/perl-mojo/SKILL.md) | `Mojo::Base` as an object system, plus the `Mojo::*` toolkit around it |
| [perl-par-binary-release](perl/perl-par-binary-release/SKILL.md) | A standalone `PAR::Packer` binary in the GitHub release: workflow, build, verify, lib check |
| [perl-release-dist-ini](perl/perl-release-dist-ini/SKILL.md) | Dist::Zilla for any distribution, independent of the author bundle |
| [perl-xs](perl/perl-xs/SKILL.md) | The Perl/C boundary, and why an `.xs` file is C behind a preprocessor |

### [rules-and-reasoning](rules-and-reasoning/README.md)

| Skill | What it is |
|---|---|
| [cedar-engineering](rules-and-reasoning/cedar-engineering/SKILL.md) | Cedar authorization policies: permit and forbid, schemas, entities and hierarchies, templates, partial evaluation, Verified Permissions |
| [cel-engineering](rules-and-reasoning/cel-engineering/SKILL.md) | Common Expression Language: type environments, macros, errors and unknowns, cost limits, Kubernetes, Envoy and IAM hosts |
| [dmn-engineering](rules-and-reasoning/dmn-engineering/SKILL.md) | OMG DMN decision models: requirements graphs, decision tables and hit policies, boxed expressions, DMN XML, TCK conformance |
| [feel-engineering](rules-and-reasoning/feel-engineering/SKILL.md) | FEEL in and outside DMN: unary tests, Decimal128, null logic, contexts, temporal values, S-FEEL and B-FEEL, engine portability |
| [json-logic-engineering](rules-and-reasoning/json-logic-engineering/SKILL.md) | JSON Logic rule trees: var and missing values, truthiness, collection scope, custom operations, evaluator portability |
| [opa-rego-engineering](rules-and-reasoning/opa-rego-engineering/SKILL.md) | OPA and Rego: undefined and conflicts, v0/v1/v2, bundles and capabilities, Gatekeeper, Terraform plans, Wasm |
| [pddl-engineering](rules-and-reasoning/pddl-engineering/SKILL.md) | PDDL planning: STRIPS and ADL, numeric and temporal planning, planner choice, plan validation, execution and replanning |
| [ruml-engineering](rules-and-reasoning/ruml-engineering/SKILL.md) | RUML rulemaps for Law as Code: operators and evaluation modes, JSONata, modules, results, containers, validation |
| [xacml-engineering](rules-and-reasoning/xacml-engineering/SKILL.md) | XACML 3.0 access control: PDP, PEP, PAP and PIP, combining algorithms, the four decisions, obligations and advice, JSON Profile |

### [semantic-web](semantic-web/README.md)

| Skill | What it is |
|---|---|
| [jsonld-processing](semantic-web/jsonld-processing/SKILL.md) | JSON-LD 1.1: contexts, expansion, compaction, flattening, framing, RDF conversion, remote loading |
| [owl2-engineering](semantic-web/owl2-engineering/SKILL.md) | OWL 2 ontologies: axioms, restrictions, open-world semantics, profiles, imports, reasoning |
| [prov-o-provenance](semantic-web/prov-o-provenance/SKILL.md) | W3C PROV and PROV-O: entities, activities, agents, derivation, qualified relations, bundles |
| [rdf-linked-data](semantic-web/rdf-linked-data/SKILL.md) | The RDF data model and its serializations, RDFS, graph identity, Linked Data publication |
| [shacl-standards](semantic-web/shacl-standards/SKILL.md) | SHACL validation: shapes, targets, paths, Core constraints, SHACL-SPARQL, validation reports |
| [skos-vocabularies](semantic-web/skos-vocabularies/SKILL.md) | SKOS thesauri and taxonomies: labels, hierarchy, mappings, collections, SKOS-XL, migration |
| [sparql-querying](semantic-web/sparql-querying/SKILL.md) | SPARQL queries and updates: patterns, aggregates, property paths, datasets, federation, pagination |

### [smart-home](smart-home/README.md)

| Skill | What it is |
|---|---|
| [fritzbox-operator](smart-home/fritzbox-operator/SKILL.md) | FRITZ!Box APIs, HA integrations, DECT heating and buttons, presence, provider firmware, recovery |
| [home-assistant-automations](smart-home/home-assistant-automations/SKILL.md) | Automations as behaviour contracts: triggers, restart-safe timing, manual override, presence, Assist and MCP |
| [home-assistant-hacs](smart-home/home-assistant-hacs/SKILL.md) | HACS and community extensions: when to install, frontend debugging, updates and recovery |
| [home-assistant-operator](smart-home/home-assistant-operator/SKILL.md) | Running Home Assistant: install types, backups, registries, APIs, recorder, performance, integration development |
| [smart-home-architecture](smart-home/smart-home-architecture/SKILL.md) | The whole home: subsystems and control ownership, protocol and hub choice, purchasing, migration |
| [smart-home-devices](smart-home/smart-home-devices/SKILL.md) | Exact-model integration decisions for Hue, Shelly, Tuya, SONOFF, Aqara and other device families |
| [smart-home-esphome-mqtt](smart-home/smart-home-esphome-mqtt/SKILL.md) | ESPHome firmware and MQTT: boards, API and OTA, broker design, discovery, availability |
| [smart-home-radio](smart-home/smart-home-radio/SKILL.md) | Zigbee, ZHA, Zigbee2MQTT, Matter and Thread, BLE, Z-Wave — commissioning, diagnosis, migration |
| [smart-home-video-media](smart-home/smart-home-video-media/SKILL.md) | Cameras, NVRs, doorbells, go2rtc and Frigate, TVs and media players in Home Assistant |

### [social-media](social-media/README.md)

| Skill | What it is |
|---|---|
| [linkedin](social-media/linkedin/SKILL.md) | Formats, how distribution actually works, and the DACH legal duties |
| [twitch](social-media/twitch/SKILL.md) | Channel operation end to end: encoder, growth, chat, monetization, moderation |

### [storytold-craft](storytold-craft/README.md)

| Skill | What it is |
|---|---|
| [storytold-artcraft](storytold-craft/storytold-artcraft/SKILL.md) | ArtCraft's generative workflow and Rust client — an integration boundary, no operator CLI |
| [storytold-artcraftx](storytold-craft/storytold-artcraftx/SKILL.md) | The experimental ArtCraft-X Tauri app: its IPC boundary and development lifecycle |
| [storytold-cadcraft](storytold-craft/storytold-cadcraft/SKILL.md) | CADCraft drawings: geometry commands, units and layouts, DXF/DWG interchange |
| [storytold-craft](storytold-craft/storytold-craft/SKILL.md) | The overview: which product owns which task, and where the twelve CLIs differ |
| [storytold-craft-launcher](storytold-craft/storytold-craft-launcher/SKILL.md) | Installing, updating and locating the Craft applications |
| [storytold-deckcraft](storytold-craft/storytold-deckcraft/SKILL.md) | DeckCraft presentations: slides, shapes, layouts, export coverage |
| [storytold-designcraft](storytold-craft/storytold-designcraft/SKILL.md) | DesignCraft page layout: spreads, frames, threaded stories, publication export |
| [storytold-effectcraft](storytold-craft/storytold-effectcraft/SKILL.md) | EffectCraft motion graphics: compositions, keyframes, expressions, render jobs |
| [storytold-filmcraft](storytold-craft/storytold-filmcraft/SKILL.md) | FilmCraft timelines: media health, tick-based timing, export jobs |
| [storytold-gridcraft](storytold-craft/storytold-gridcraft/SKILL.md) | GridCraft spreadsheets: formulas, calculation oracles, round-trip fidelity |
| [storytold-lightcraft](storytold-craft/storytold-lightcraft/SKILL.md) | LightCraft photo catalogs: RAW development, originals and sidecars, exports |
| [storytold-pdfcraft](storytold-craft/storytold-pdfcraft/SKILL.md) | PdfCraft: reading, organizing, annotating, editing and securing existing PDFs |
| [storytold-photocraft](storytold-craft/storytold-photocraft/SKILL.md) | PhotoCraft layered raster images: PSD/PSB, masks, smart objects, exports |
| [storytold-soundcraft](storytold-craft/storytold-soundcraft/SKILL.md) | SoundCraft multitrack sessions: media, routing, automation, offline bounces |
| [storytold-vectorcraft](storytold-craft/storytold-vectorcraft/SKILL.md) | VectorCraft documents: object queries, live appearance, artboard export |
| [storytold-wordcraft](storytold-craft/storytold-wordcraft/SKILL.md) | WordCraft documents: styles, sections, tracked changes, export |

### [system-and-network-administration](system-and-network-administration/README.md)

| Skill | What it is |
|---|---|
| [cisco-ios-router](system-and-network-administration/cisco-ios-router/SKILL.md) | Classic IOS 15.x routers: ACLs, NAT, zone-based firewall, IP SLA failover, rollback safety net |
| [cisco-small-business-switch](system-and-network-administration/cisco-small-business-switch/SKILL.md) | Cisco SG/SF/CBS switches: the IOS look-alike CLI, general ports, system mode, firmware path |
| [docker](system-and-network-administration/docker/SKILL.md) | Docker images and Compose stacks: build, wiring, operation, recovery — routed by task |
| [docker-engine-api](system-and-network-administration/docker-engine-api/SKILL.md) | Writing a client that speaks the Engine HTTP API instead of shelling out to `docker` |
| [docker-registry](system-and-network-administration/docker-registry/SKILL.md) | Registries and pull-through caches: protocol, clients, mirror fallback, retention |
| [gearman](system-and-network-administration/gearman/SKILL.md) | Gearman job queues: server, clients and workers, persistence, protocol, retries and idempotency |
| [hetzner-operator](system-and-network-administration/hetzner-operator/SKILL.md) | Hetzner Cloud, Robot and managed hosting: networking, VPN access, storage, recovery, cost |
| [kubernetes-cilium-concepts](system-and-network-administration/kubernetes-cilium-concepts/SKILL.md) | Cilium replacing CNI, kube-proxy, policy, encryption and ingress at once |
| [kubernetes-concepts](system-and-network-administration/kubernetes-concepts/SKILL.md) | Where agents get Kubernetes wrong: selectors and ownership, networking, storage, RBAC, debugging order |
| [kubernetes-gpu](system-and-network-administration/kubernetes-gpu/SKILL.md) | The four layers that must line up before a pod can use a GPU |
| [kubernetes-rke2](system-and-network-administration/kubernetes-rke2/SKILL.md) | RKE2 and K3s as one topic, with the differences named where they exist |
| [mikrotik-routeros](system-and-network-administration/mikrotik-routeros/SKILL.md) | RouterOS 7: one CLI grammar, safe mode, firewall, NAT, bridge VLANs, failover, WireGuard |
| [network-device-ssh-cli](system-and-network-administration/network-device-ssh-cli/SKILL.md) | Scripted SSH to routers and switches: legacy algorithms, in-band logins, pagers, netcli.py |
| [proxmox-ve](system-and-network-administration/proxmox-ve/SKILL.md) | Proxmox VE and Backup Server: VMs and containers, storage, PBS jobs, bridges, upgrades |
| [rex](system-and-network-administration/rex/SKILL.md) | Perl Rex automation: Rexfiles, transports, idempotency, and operating it safely |
| [samba-active-directory](system-and-network-administration/samba-active-directory/SKILL.md) | Samba AD DCs and member file servers: provisioning, DNS, FSMO, SYSVOL, client joins, ACLs |
| [ssl-tls-pki](system-and-network-administration/ssl-tls-pki/SKILL.md) | TLS, public Web PKI, private CAs, ACME and mTLS — design, operation, debugging |
| [storage-engineering](system-and-network-administration/storage-engineering/SKILL.md) | Storage from the access contract and failure model: block, file, object, HA, DR, backup, Kubernetes, sizing |

## Moved to their owner

The getty-bun skills — `getty-bun`, `getty-bun-install` and `getty-bun-integration` —
live in [Getty/agent-bun-runtime](https://github.com/Getty/agent-bun-runtime) under
`skills/`, released with the runtime they describe. A project declares that source in
its `.claude/skilletor.json`; `ref` is an agent-bun-runtime release tag:

```json
{
  "sources": {
    "agent-bun-runtime": { "git": "https://github.com/Getty/agent-bun-runtime", "ref": "v0.3.0", "path": "skills" }
  },
  "install": { "skills": ["getty-bun-integration@agent-bun-runtime"] }
}
```

Then `skilletor trust agent-bun-runtime` (a project-declared source renders nothing
until trusted) and `skilletor sync --scope project`.

## Using this repo

An owner name on its own is enough — it resolves to that owner's `skills` repo:

```bash
skilletor add Getty --project       # github.com/Getty/skills, as source `getty`
skilletor available getty           # see what's on offer
skilletor install getty-perl-moo@getty getty-git-usage@getty --project
```

Keep the source a git URL, also with a checkout of this repo on the machine: a change
arrives after it is pushed. To try an unpushed change in one project, point the source
at the checkout in that project's `.claude/skilletor.local.json` (never committed),
sync, and remove the entry when done; it overrides the git source and installs the
checkout as it is, uncommitted files included:

```json
{ "sources": { "getty": { "local": "<checkout>" } } }
```

The same files also ship as a plugin for Claude Code (`.claude-plugin/`) and for
Codex (`.codex-plugin/`) — three distribution routes, one source of truth.

## House rules

Besides skills, the repo ships the rules every Getty repo with an agent team loads on
every turn — `rules/`, grouped by `bundles/`. A project declares one bundle in
`install.bundles` of its `skilletor.json`; its own `.claude/rules/<prefix>-rules.md` then
holds only what is true there.

| Rule | Holds |
|---|---|
| [engineering-discipline](rules/engineering-discipline.md) | How to think, change, test and report — for any coding agent |
| [agent-delegation](rules/agent-delegation.md) | The delegation lock: the main agent delegates, only team agents are spawned, only the release-manager (or the committer the project names) commits, the reviewer checks before done |
| [publish-gate](rules/publish-gate.md) | Nothing leaves the machine or speaks in the maintainer's name without a go-ahead |
| [getty-cpan-release](rules/getty-cpan-release.md) | CPAN distributions: what is safe to run, why the CPAN state never blocks |
| [board-karr](rules/board-karr.md) | Working the karr board: always in scope, serialized writes, cross-repo tickets |

| Bundle | Contents |
|---|---|
| [house](bundles/house.yaml) | engineering-discipline, agent-delegation, publish-gate |
| [getty-house](bundles/getty-house.yaml) | house + board-karr, and the skills getty-git-commit-style and getty-git-usage |
| [getty-cpan-dist](bundles/getty-cpan-dist.yaml) | getty-house + getty-cpan-release, and the skills getty-perl-pod and getty-perl-release-author-getty |

A change here reaches every consuming repo at its next sync — review it like a release.

## Naming

`getty-` prefixed skills **prescribe** — a house convention chosen over other valid
options, or the API of Getty's own software. Unprefixed skills are **reference** —
documentation of how a public tool or protocol behaves, equally true for anyone.
The full naming and placement rules are themselves a skill:
[getty-skill-library](authoring/getty-skill-library/SKILL.md).

## Adding a skill

Write it where it's used first. Only pull it in here once a second, unrelated project
needs the same knowledge — that's the signal it has outgrown a single home. The
workbench for that is the [authoring group](authoring/README.md): `skill-authoring`
for the content, `getty-skill-library` for placement, naming, and the way an edit
reaches its consumers.

A skill has to be listed in four places — its group README, the group table and the
skill table above, and both plugin manifests. `bin/skills check` holds them against
the directories and names what is missing, adds frontmatter, hardlink and manifest checks,
and exits non-zero, so it fits a hook or CI. The same tool lists the skills (`list`,
`where <skill>`), shows which repos install from here and at which ref (`consumers`) and
makes the release edit (`bump`, no commit, no tag). It is TypeScript on
[getty-bun](https://github.com/Getty/agent-bun-runtime): `bin/skills` runs the committed
bundle `dist/skills.js` through `bootstrap/getty-bun.sh`; CLAUDE.md has the details.

Consumers hold installed copies, not these files. Edit a skill here, and a consuming
project picks the change up at its next `skilletor sync`; an edit made to the installed
copy is overwritten by that same sync. `getty-skill-library` has the details.

## Licence

Copyright (c) 2026 Torsten Raudssus.

This is free software; you can redistribute it and/or modify it under the terms of the
[Artistic License 2.0](LICENSE) — the Perl licence, because that is where most of this
came from.
