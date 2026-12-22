![ai-engineering](../assets/ai-engineering.png)

# AI engineering skills

Building and running systems on top of models — the GPU stack they run on, serving
them, feeding them data, measuring what comes out. A skill belongs here when the model,
or the accelerator stack beneath it, is the subject of the engineering work. Skills
that only use a model elsewhere stay in their own domain: the agent harnesses in
[claude](../claude/README.md), [codex](../codex/README.md) and
[hermes-agent](../hermes-agent/README.md), AI law in
[compliance-and-governance](../compliance-and-governance/README.md), vector storage in
[databases](../databases/README.md), GPU nodes in Kubernetes in
[system-and-network-administration](../system-and-network-administration/README.md).

## [ai-web-scraping](ai-web-scraping/SKILL.md)

Turning websites into datasets or RAG corpora with the smallest pipeline that meets
the data contract. Acquisition (HTTP, browser, response capture, OCR) and extraction
(structured data, selectors, schema-constrained LLM) are chosen separately, and a
model's job is bounded: propose selectors once, interpret prose, or drive an
exceptional navigation — repeated structure runs on tested rules.

Every record carries explicit field states (`observed`, `absent`, `explicit_null`,
`unparseable`, `conflict`) and evidence bound to a hashed snapshot and its record
region, so a quote borrowed from the neighbouring product fails. References cover
Crawl4AI, Firecrawl, Scrapy, Crawlee, Scrapling, Playwright, Stagehand and browser-use,
plus crawl policy (RFC 9309 robots, retries, caching), prompt injection and SSRF,
evaluation against gold sets, and cost per accepted record. Ships an offline evidence
validator and evaluator with synthetic fixtures; no network or model calls.

**Load when** scraping, crawling or extracting from websites — especially with an LLM
in the loop — or when a scraper returns empty, partial, duplicated or invented records.

## [browser-machine](browser-machine/SKILL.md)

A real browser with its own profile per platform, on a machine apart from the human's
everyday browser (a VM, a separate OS user or a container), which the human logs into and
an agent attaches to over the DevTools protocol: Chrome DevTools MCP `--browser-url`,
Playwright MCP `--cdp-endpoint` or `connectOverCDP`. Before any setup it puts the
platform's terms in front of the human: LinkedIn, Meta, TikTok and YouTube forbid
automated access even with the user's own login, so the official way (API, export) comes
first and the human decides. Fixed rules: an own `--user-data-dir` (Chrome 136 ignores the
debug port on the default profile), the port on loopback only and an SSH tunnel for any
remote agent, login and 2FA by the human, no credentials with the agent, profiles never in
a project, publishing by the human. Default and alternative per OS in
`references/windows.md`, `macos.md` and `linux.md`, with check commands; Claude in Chrome,
Computer Use and the desktop app's built-in browser with their limits. Unattended use and
bot detection are marked unverified.

**Load when** an agent needs a logged-in session on a site without a usable API, when
setting up or checking such a browser machine, or when a debug port is ignored,
unreachable or open to the network.

## [ml-compute-sizing](ml-compute-sizing/SKILL.md)

How much VRAM, host RAM and disk a training or batch generation job needs, which NVIDIA
card covers it, how long it runs and what it costs: memory formulas, LoRA training for
SDXL, FLUX and similar with the levers against running out of memory, throughput per money
for image, audio and 3D batches, and two worked examples. Every number is labelled exact,
documented or estimate, and a short probe confirms the budget before the long run.

**Load when** sizing or pricing a training or generation job, choosing between 24, 32, 48
and 80 GB cards, or when training or diffusion runs out of GPU memory.

## [rocm-engineering](rocm-engineering/SKILL.md)

AMD GPU workloads on ROCm, from the support question to a measured result — Instinct,
Radeon and Ryzen APU graphics on Linux, Windows and WSL. Every claim carries a support
label (vendor validated, upstream supported, preview, community, unsupported,
unverified) for the exact intersection of hardware, OS and kernel, driver, ROCm release
and framework, kept apart from what was actually run on the machine. 28 references
cover installation and containers, PyTorch, JAX and ONNX, LLM inference (vLLM, SGLang,
llama.cpp, Ollama), diffusion and video, training, quantization and attention kernels,
HIP programming and CUDA migration, HPC libraries, RCCL and multi-GPU topology,
profiling, Kubernetes and partitioning, operations and upgrades. Ships an inventory
helper, PyTorch and RCCL smoke tests, a memory budget estimator, a HIP smoke program,
and stack and benchmark records. Researched against ROCm Core SDK 10.1.0 (2026-10-30).

**Load when** running or building anything on an AMD GPU, porting CUDA code to HIP,
choosing AMD hardware, or when a ROCm install, kernel or multi-GPU job fails or is slow.
For tuning vLLM itself, combine with vllm-operator.

## [vast-ai-operator](vast-ai-operator/SKILL.md)

Renting GPU machines on vast.ai without surprise bills: offer search and judging,
on-demand, interruptible and reserved instances, lifecycle and onstart scripts, volumes
and data transfer, billing, scoped API keys and a daily controlling routine. Anything that
spends money, destroys data or widens access waits for the user's approval of named ids
and a ceiling.

**Load when** renting, watching or cleaning up vast.ai instances, checking credit and
invoices, hunting idle or forgotten machines, or scoping a `vastai` API key.

## [vllm-operator](vllm-operator/SKILL.md)

Planning, installing, running, measuring and tuning vLLM on affordable hardware —
consumer GPUs, small workstations, DGX Spark, small rented GPU servers (1-4 GPUs).
`SKILL.md` is a router and workflow: it points at the matching one of 28 numbered
references (engine fundamentals, memory capacity, prefix/KV caching and offload,
scheduling under load, benchmarking, metrics and tracing, quantization, multi-GPU,
deployment security, troubleshooting, recipes) instead of dumping them into context.
Ships measurement scripts (capacity, cost, bench sweep, stream probe, metrics
inventory), config templates (nginx, Prometheus, OTel, KV offload) and experiment
templates. Optimises correct answers within a latency budget per euro, not headline
tokens/s, and refuses to invent GPU benchmark numbers.

**Load when** serving an LLM with vLLM, sizing GPU memory or context, diagnosing TTFT/ITL
or OOM, or deciding on multi-GPU.
