![perl](../assets/perl.png)

# Perl skills

Shared Perl knowledge, split by what kind of knowledge it is:

- **`getty-` prefixed** — prescribes something: a house convention chosen over other
  valid options, or the API of software Getty itself wrote. Follow it as given.
- **No prefix** — a reference: how a public module or protocol actually behaves. True
  for anyone using that technology, Getty or not.

`getty-perl-core` is the one to load first — it sets the conventions the others build
on. For a `dist.ini` under `[@Author::GETTY]`, load `perl-release-dist-ini` (the
generic mechanics) and `getty-perl-release-author-getty` (what the bundle adds)
together.

## House conventions

### [getty-perl-core](getty-perl-core/SKILL.md)

The base layer every other Perl skill assumes: module loading, `strict`/`warnings`,
which object system to reach for, singletons, subroutine shape, error handling with
`croak`, string and control-flow style, configuration from prefixed environment
variables, comment density, and the `Changes` file. DBIC result-class rules sit in
`references/dbic.md`, read when a class extends DBIx::Class.

Two sections carry more weight than the rest. **Methods, not bare subs** — inside a
class every helper is a method on `$self`, per-process caches are attributes on the
singleton rather than `my %CACHE` package variables, and no package-level state
survives unless it is a true constant. And the **cpanfile rules for Getty-authored
dependencies**, which exist because pinning a Getty module's `$VERSION` as a
requirement breaks in ways that are painful to unpick.

**Load when** editing any Perl code in a Getty project.

### [getty-perl-moo](getty-perl-moo/SKILL.md)

Moo classes and roles. The core principle: inheritance sparingly for stable "is-a"
contracts, roles heavily for horizontal reuse — when in doubt, role, not subclass.

House conventions come first (`with '...'` after the `use` lines and before `has`,
`is => 'lazy'` plus a separate `_build_*` for anything non-trivial, `ro` as the
default, `namespace::clean`), then short worked patterns: attribute override via
`+attr`, roles with `requires`, thin classes, `Import::Into` house-style import
modules, `handles` delegation, `Sub::HandlesVia` for native traits, method modifiers,
lifecycle hooks, `MooX::StrictConstructor`, role conflict resolution, parameterized
roles, and Moose interop. Whether to type attributes is `getty-perl-typing`'s call.

**Load when** writing classes or roles in a Moo distribution.

### [getty-perl-moose](getty-perl-moose/SKILL.md)

The same shape for Moose, and the same core principle — plus `make_immutable` on
every class, `lazy_build` or `lazy => 1` with a builder (Moose has no
`is => 'lazy'`), `namespace::autoclean`, and `Types::Standard` for types in new code
unless the dist already uses string types.

Short patterns, including the ones Moo does not have: `augment`/`inner` inverted
inheritance, `MooseX::Role::Parameterized`, native-trait delegation, and the full
constructor lifecycle (`BUILDARGS`, `BUILD`, `DEMOLISH`). The house convention worth calling out is **wrapping `has` when a shape
repeats**: many attributes sharing one pattern get a generator sub that calls `has`,
rather than the declaration copied N times.

**Load when** writing classes or roles in a Moose distribution.

### [perl-mojo](perl-mojo/SKILL.md)

`Mojo::Base` as an object system — attributes and their defaults, overriding an
inherited default, chainable accessors, composing roles, and lazy construction of
expensive members — plus the toolkit around it: `Mojo::UserAgent`, `Mojo::IOLoop`
and the `Mojo::*` helpers worth knowing, with the async patterns and conventions
that come with them.

**Load when** writing Mojolicious or `Mojo::Base` code.

### [getty-perl-typing](getty-perl-typing/SKILL.md)

Two decisions, in this order: does this project need a type system at all, and which
one is cheap enough here. Getting the order wrong is the common failure — pulling
`Type::Tiny` into a 200-line Moo distribution that had no shape problem to begin
with.

A table maps the situation to the tool: Moose means `Types::Standard` in new code, a dist already on string types keeps them; a small Moo distribution with simple shapes means no type system at all;
genuinely complex data in Moo means `Type::Tiny`; and the same domain type appearing
across many classes is what finally earns a `Type::Library`. Then where typing pays
— data crossing a boundary, public parameters, closed value sets — and where it does
not: an internal attribute your own lazy builder filled does not need a constraint
that cannot fail. Parameter validation is `Params::ValidationCompiler`.

**Load when** typing attributes or parameters, or deciding whether a project needs
types at all.

### [getty-perl-sugar](getty-perl-sugar/SKILL.md)

Declarative DSL sugar — keywords like `step 'Label' => key => sub { ... }` that only
register metadata, while one shared runner owns the execution policy. It starts from
the question whether a DSL is justified at all: a routine without reuse,
introspection or lifecycle policy stays a method.

The procedure separates three stages that tend to blur — registration, plan
compilation and binding, execution — and settles the decisions that go wrong in
practice: `with_meta` and an explicit owner for new Moose sugar, `goto &` only where
an existing keyword reads `caller`; owner collection across parent classes and roles
as a policy of its own, never Moose's role order; a key declared by two owners is a
composition error, found before the first body runs. Eighteen references carry the
depth, routed by a "read when" table in the skill: registry lifecycle, predicates, planning, results,
Futures, durable resume, attribute and form metadata, tool schemas, security,
testing. An executable reference implementation — a core without Moose, Moose
adapters on top, nine test files — shows the mechanism; it is not a module to
depend on.

**Load when** designing a new DSL or sugar layer — keywords on `Moose::Exporter`,
the registry behind them, the runner. Not for using or maintaining one that exists;
never preload it through an agent's `skills:`.

## Distribution and release

### [getty-perl-distribution](getty-perl-distribution/SKILL.md)

Creating a new CPAN distribution, or bringing an existing one in line. Resolves its
inputs first (dist name, module name, abstract; IRC only if wanted — author and
licence are fixed), then
reads **one** existing sibling dist closest in topic and matches its layout exactly —
copying from a real sibling beats a template, so the templates it ships are the
fallback for when no sibling fits.

Covers the `dist.ini` metadata block and why `author` carries the cpan.org address
while `copyright_holder` carries the everyday one, test file conventions, and the CI
workflow including the Alien/XS variant.

**Load when** creating a new CPAN distribution or polishing an existing one.

### [perl-release-dist-ini](perl-release-dist-ini/SKILL.md)

Generic Dist::Zilla reference that holds for any distribution regardless of author
bundle — telling a bundle section from a plugin section, what the common sections
mean, version configuration, prereqs and metadata.

Pairs with `getty-perl-release-author-getty`, which adds what one specific bundle
does on top.

**Load when** reading, editing or debugging any `dist.ini`.

### [getty-perl-release-author-getty](getty-perl-release-author-getty/SKILL.md)

What the `[@Author::GETTY]` bundle adds on top of plain Dist::Zilla: the required
metadata and the LICENSE file, every bundle option (feature toggles, Alien, Docker, run
hooks), the next-version convention with a `$VERSION` in every file, and the release
workflow. Ships to a CPAN distribution with the `getty-cpan-dist` bundle.

**Load when** a `dist.ini` contains `[@Author::GETTY]`.

### [getty-perl-pod](getty-perl-pod/SKILL.md)

POD in a distribution under `[@Author::GETTY]`: the `=attr`/`=method`/`=opt` shortcut
commands, the `# ABSTRACT` line, and the sections Pod::Weaver generates and a module
must therefore not write itself. Ships with the `getty-cpan-dist` bundle as well.

**Load when** writing or editing POD in such a distribution.

### [perl-par-binary-release](perl-par-binary-release/SKILL.md)

Shipping a standalone `PAR::Packer` binary in a dist's GitHub release, the way karr,
knarr and raider do. The workflow runs on `release: published` and on
`workflow_dispatch` with an optional `tag`; without a tag it is a probe run that keeps
Actions artifacts only. It builds in a pinned `perl:5.40-bookworm` container on x86_64
and aarch64, then packages the tarball and one checksums file.

Three scripts carry the substance: `build-binary.sh` turns the loaded module set into
`-M` options (with `PAR_VERBATIM=1`, `-I lib` and share directories via `-a`),
`verify-binary.sh` runs the binary from a fresh `PAR_GLOBAL_TEMP` under `env -i` and
compares it with `perl -Ilib`, and `check-binary-libs.sh` runs `ldd` over every packed
`.so` against a documented list. Tag values reach shell only through `env`. Two
references hold the workflow YAML and the script skeletons.

Under `[@Author::GETTY]` the bundle's `binary` keys and its shared `dzil-binary.yml`
workflow replace all of this; the hand-built pipeline is the fallback.

**Load when** a Perl dist should ship a standalone binary, or its `binary` keys,
`release-binaries` workflow or `pp` scripts need work.

## XS and C libraries

### [perl-xs](perl-xs/SKILL.md)

The Perl/C boundary. Leads with the framing that saves the most time — an `.xs` file
is C with a preprocessor in front of it, and the XS-specific part is only three
decisions: how a C pointer lives inside an SV, how it converts at the boundary, and
what one XSUB looks like inside.

The house answer to the first is `sv_magicext` with a per-type `MGVTBL`: `svt_free`
is a better destructor than a Perl `DESTROY` (it cannot be overridden, it survives
global destruction), and the vtable address doubles as the type check that turns a
hand-blessed hashref into a croak instead of a segfault. Four references carry the
depth: the typemap and its escaping rule, object lifetime including the refcount
chain a child owes its parent and the generation-counter pattern for libraries that
free your children behind your back, XSUB sections and the argument stack, and the
build/test side — `ppport.h`, reading generated C, and testing crashes in a forked
child so a regression fails instead of taking `prove` down.

**Load when** writing or debugging XS, a typemap, or a segfault at the Perl/C
boundary.

### [perl-alien](perl-alien/SKILL.md)

`Alien::Build` — providing a C library or tool to CPAN. One question at install
time: is a usable libfoo already here, and if not, how is one built?

Covers the `probe`/`sys`/`share` split and why `plugin 'PkgConfig'` should write the
first two, the `minimum_version` floor and why the comment explaining it matters more
than the number, bundling the source tarball for network-free installs, and the rule
that no path may be hardcoded because the build prefix is a staging directory. Two
references hold the rest: the alienfile in detail (interpolation, custom `build sub`,
`install_prop` vs `runtime_prop`, gather hooks, the plugin catalogue) and the
consumer side (XS and FFI, `cpanfile`, `Test::Alien`, forcing both install types).

Pairs with `perl-xs` — the Alien resolves the flags, the XS module links against
them.

**Load when** writing or debugging an alienfile, or consuming `cflags`/`libs` from
an Alien.

## Libraries and protocols

### [perl-io-async-future](perl-io-async-future/SKILL.md)

PEVANS-style async Perl. The framework is small; its lifetime rules are unforgiving.

The skill leads with the one rule behind most of the bugs: **retain every Future you
care about until it is ready.** A Future is a Perl object like any other — when the
last reference drops it is destroyed even though the operation is in flight, and the
symptom is usually a silent hang rather than an error. Then how to hold one without
leaking `$self`, the traps (`configure` chaining, an undef `loop` before `add`, the
Net::Async::HTTP hang) and the mental model: every async bug is either nobody held the
Future, somebody held it too tightly, or it was held and never released. Four
references carry the patterns: notifier skeleton with loops and tests, TCP connect
and reconnect, composition with timeouts and cancellation, `async`/`await`.

**Load when** writing async Perl — IO::Async, Future, Future::AsyncAwait,
`Net::Async::*`, or debugging a future lost to GC.

### [perl-mcp](perl-mcp/SKILL.md)

Building an MCP server in Perl with `MCP::Server`: server setup, tool definitions
and their input schemas, the handler signature and how to return results, CRUD tool
sets, Kubernetes and database integration patterns, async integration with
Langertha, and a section on writing tool descriptions the calling model can actually
route on.

**Load when** building an MCP server in Perl.
