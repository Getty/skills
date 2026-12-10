![development](../assets/development.png)

# Development skills

Engineering practice — disciplines that hold regardless of language or domain.
Where a skill documents a tool, the tool-specific groups (perl,
system-and-network-administration) own it; this group covers how to *do the work*,
not which tool to reach for.

## [feedback-loop-debugging](feedback-loop-debugging/SKILL.md)

A six-phase discipline for hard bugs, built on one claim: **the feedback loop is
the skill.** Given a fast, deterministic, agent-runnable pass/fail signal for the
bug, bisection and hypothesis-testing are mechanical. Without one, no amount of
staring at code helps — so the skill spends its weight on phase 1 and lists ten
ways to construct a loop, in escalating order from a failing test to a
human-in-the-loop script.

The remaining phases exist to stop the usual shortcuts: reproduce before
theorising, generate 3–5 *falsifiable* hypotheses before testing any of them (single
hypothesis generation anchors on the first plausible idea), instrument one variable
at a time with tagged debug output that can be grepped away afterwards, and write
the regression test before the fix — but only where a correct seam exists, because
a test at the wrong seam is false confidence. The post-mortem asks what would have
prevented the bug, deliberately *after* the fix is in.

For non-deterministic bugs the goal is stated as raising the reproduction rate, not
achieving a clean repro: a 50%-flake bug is debuggable, a 1% one is not.

**Load when** something is broken, throwing, failing or suddenly slow — before
proposing any fix.

## [getty-create-software](getty-create-software/SKILL.md)

Scaffolds a new project: detect the type from the signals present (a `Foo::Bar`
name or a `dist.ini` means Perl, `package.json` means Node, and so on), lay down
the structure and the right `.gitignore`, initialise git and make the first commit.

Ships `.gitignore` templates for Perl/Dist::Zilla, Node.js, Python, Go and a
generic one, plus a `claude.gitignore` block for repos that carry a `.claude/`
directory — merged into an existing file rather than overwriting custom patterns.
Perl distributions are routed onwards to `getty-perl-distribution`, which owns the
full CPAN scaffold.

The skill is deliberately conservative about guessing: an ambiguous type, an
existing `.gitignore` that would lose custom patterns, or missing author metadata
all stop and ask rather than inventing something.

**Load when** creating a new project or module — "create", "new", "scaffold",
"init" plus a name.

## [getty-developer-hub](getty-developer-hub/SKILL.md)

Getty's `<domain>-developer` hubs: a repo that coordinates a family of repos and holds
no product code — specs, briefs, findings, cross-repo tools and the karr board of
campaigns that belong to no single repo. Fixes the layout (`CLAUDE.md` sections,
`AREAS`, `docs/specs`, `docs/briefs`, `bin/`, `.claude/`), how a hub relates to the
admin of agent-construction-kit (peers, no admin on top), what belongs in the hub and
what in a product repo, the three ways of delegation (a headless run in the repo, a hub
agent on a finished brief, a bulk job over many repos with one approval in scope), the
rules every hub shares and what Getty adds when `/agent-setup` creates one (the private-forge
remote, `developer-fleet`, the register of all hubs).

**Load when** setting up or working in a `*-developer` hub, or when work across several
repos needs one place for specs, briefs and findings.

## [lua-engineering](lua-engineering/SKILL.md)

A routed knowledge base for Lua work against the actual runtime and host contract: PUC
Lua 5.1 through 5.5, LuaJIT and Luau distinctions, language semantics, tables and
metatables, modules and hot reload, coroutines and errors, C/C++ embedding and native
modules, garbage collection and performance, LuaRocks and tooling, sandboxing,
persistence, networking and event-driven simulation rules.

The skill starts by establishing the runtime contract — implementation, version, enabled
libraries, host restrictions — and loads only the references the task needs. Ships probe
and semantic-check scripts, a minimal C host and a rules example.

**Load when** writing, embedding, debugging, testing, profiling or deploying Lua code or
a Lua scripting API. Unreal integration belongs to `unreal-lua-engineering`.

