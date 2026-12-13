// bin/skills: the manager of Getty/skills. Runs on getty-bun (bin/skills -> bootstrap/getty-bun.sh
// run dist/skills.js); `bun build --target=bun` bundles this file into dist/skills.js.
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { bump } from "./bump.js";
import { check } from "./check.js";
import { type Consumer, scanConsumers } from "./consumers.js";
import { checkLauncherPin } from "./launcher-pin.js";
import { loadRepo, version } from "./model.js";
import { rehash } from "./packages.js";
import { buildScripts } from "./scripts.js";

const USAGE = `usage: skills <command> [options]

  check                          every skill in all its places; exit 1 on a problem
  check-launcher-pin FILE        compare package.json's Bun pin with a downloaded agent-bun-runtime installer;
                                 prints a GitHub Actions warning on drift or unreadable input, exits 0
  build-scripts [--dry-run]      bundle script-src/<name>.ts into <skill>/scripts/<name>.js as script-src/scripts.json maps
                                 them, and set the hashes in MANIFEST.json and SHA256SUMS. Also removes orphan
                                 generated copies (those with the generated header) and their manifest entries.
                                 Needs the pinned Bun once anything is mapped. --dry-run writes and removes nothing
  rehash <group>/<skill>... | --all [--dry-run]
                                 set MANIFEST.json / SHA256SUMS of a package to what is on disk after an intended edit:
                                 stale hashes (and bytes) corrected, new files added, entries of vanished files removed.
                                 Generated scripts stay with build-scripts. Writes all or nothing; --dry-run writes nothing
  list [--group G] [--json]      groups and skills with their path
  where <skill> [--origin]       group, path, listings and which repos install it
  bump <major|minor|patch|X.Y.Z> [--dry-run]
                                 version in .codex-plugin/plugin.json and Changes; no commit, no tag
  consumers [--origin]           which repos under the dev directory install what, at which ref

options:
  --root DIR   the skills checkout (default: the one this file sits in)
  --dev DIR    where the consumer repos live (default: $SKILLS_DEV_DIR or ~/dev)
  --origin     read origin/<default branch> of each repo, not its working tree`;

class Usage extends Error {}

function parse(argv: string[]) {
  const flags = new Map<string, string | true>();
  const rest: string[] = [];
  const valued = new Set(["--root", "--dev", "--group", "--date"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (valued.has(a)) {
      const v = argv[++i];
      if (v === undefined) throw new Usage(`${a} needs a value`);
      flags.set(a, v);
    } else if (a.startsWith("--")) flags.set(a, true);
    else rest.push(a);
  }
  return { flags, rest };
}

const pad = (rows: string[][]) => {
  if (!rows.length) return [];
  const w = rows[0]!.map((_, i) => Math.max(...rows.map((r) => (r[i] ?? "").length)));
  return rows.map((r) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i]!))).join("  ").trimEnd());
};

function describe(c: Consumer): string {
  return `${c.via.size} skills${c.rules.size ? `, ${c.rules.size} rules` : ""}`;
}

export function run(argv: string[], out: (line: string) => void): number {
  const { flags, rest } = parse(argv);
  const [cmd, ...args] = rest;
  if (!cmd || flags.has("--help")) {
    out(USAGE);
    return cmd ? 0 : 2;
  }
  const root = resolve(String(flags.get("--root") ?? join(import.meta.dir, "..")));
  const dev = resolve(String(flags.get("--dev") ?? process.env.SKILLS_DEV_DIR ?? join(homedir(), "dev")));
  const origin = flags.has("--origin");
  const repo = loadRepo(root);

  switch (cmd) {
    case "check": {
      const r = check(repo);
      for (const p of r.problems) out(p);
      if (r.problems.length) {
        out("");
        out(`${r.problems.length} problem${r.problems.length === 1 ? "" : "s"} in ${r.skills} skills across ${r.groups} groups`);
        return 1;
      }
      out(`all listings consistent: ${r.skills} skills across ${r.groups} groups`);
      return 0;
    }
    case "check-launcher-pin": {
      if (args.length !== 1) throw new Usage("check-launcher-pin needs the downloaded installer file");
      out(checkLauncherPin(root, args[0] as string));
      return 0;
    }
    case "build-scripts": {
      const dry = flags.has("--dry-run");
      const r = buildScripts(repo, dry);
      for (const p of r.problems) out(p);
      if (r.problems.length) return 1;
      for (const c of r.changes) out(c);
      if (!r.changes.length) out("nothing to change: every script copy and manifest hash is current");
      return 0;
    }
    case "rehash": {
      if (!args.length && !flags.has("--all")) throw new Usage("rehash needs <group>/<skill> or --all");
      const r = rehash(repo, args, flags.has("--all"), flags.has("--dry-run"));
      for (const p of r.problems) out(p);
      if (r.problems.length) return 1;
      for (const c of r.changes) out(c);
      if (!r.changes.length) out("nothing to change: every hash in the manifests is current");
      return 0;
    }
    case "list": {
      const only = flags.get("--group");
      const skills = repo.skills.filter((s) => only === undefined || s.group === only);
      if (flags.has("--json")) {
        out(JSON.stringify({ version: version(repo) ?? null, skills: skills.map((s) => ({ group: s.group, name: s.name, path: s.path })) }, null, 2));
        return 0;
      }
      if (only !== undefined && !skills.length) {
        out(`no group '${only}'; groups: ${repo.groups.join(", ")}`);
        return 1;
      }
      out(`skills ${version(repo) ?? "(no version)"}: ${skills.length} skills in ${new Set(skills.map((s) => s.group)).size} groups`);
      for (const line of pad(skills.map((s) => [s.group, s.name, s.path + "/SKILL.md"]))) out(line);
      return 0;
    }
    case "where": {
      const name = args[0];
      if (!name) throw new Usage("where needs a skill name");
      const s = repo.skills.find((k) => k.name === name);
      if (!s) {
        const near = repo.skills.filter((k) => k.name.includes(name)).slice(0, 5).map((k) => k.name);
        out(`no skill '${name}' in ${repo.root}${near.length ? `; similar: ${near.join(", ")}` : ""}`);
        return 1;
      }
      out(`${s.name}: ${s.path}/SKILL.md (group ${s.group}, version ${version(repo) ?? "-"})`);
      if (s.description) out(`  ${s.description}`);
      const inBundles = Object.values(repo.bundles).filter((b) => b.skills.includes(name)).map((b) => b.name);
      if (inBundles.length) out(`  in bundles: ${inBundles.join(", ")}`);
      const users = scanConsumers(repo, dev, origin).filter((c) => c.via.has(name));
      out(users.length ? "  installed by:" : "  installed by: no repo under " + dev);
      for (const line of pad(users.map((c) => ["   ", c.repo, c.ref ?? "(default branch)", c.via.get(name)!]))) out(line);
      return 0;
    }
    case "bump": {
      const how = args[0];
      if (!how) throw new Usage("bump needs major, minor, patch or X.Y.Z");
      const date = flags.has("--date") ? new Date(String(flags.get("--date"))) : new Date();
      const dry = flags.has("--dry-run");
      const r = bump(repo, how, date, !dry);
      out(`${dry ? "would bump" : "bumped"} ${r.from} -> ${r.to} (${r.entries} Changes entr${r.entries === 1 ? "y" : "ies"})`);
      out(`  .codex-plugin/plugin.json: "version": "${r.to}"`);
      out(`  Changes: ${r.stamp}`);
      out(`not committed, not tagged: commit message "Release ${r.to}", tag v${r.to} when the hub says so`);
      return 0;
    }
    case "consumers": {
      const list = scanConsumers(repo, dev, origin);
      if (!list.length) {
        out(`no repo under ${dev} installs from Getty/skills`);
        return 0;
      }
      out(`${list.length} repos under ${dev} (${origin ? "origin" : "working tree"}); this repo is ${version(repo) ?? "unversioned"}`);
      const rows = [["repo", "ref", "installs", "notes"]];
      let bad = 0;
      const kinds = { tag: 0, branch: 0, none: 0 };
      for (const c of list) {
        const notes: string[] = [];
        if (c.ref === undefined) kinds.none++;
        else if (/^v?\d+\.\d+\.\d+$/.test(c.ref)) kinds.tag++;
        else kinds.branch++;
        if (c.missing.length) {
          bad++;
          notes.push(`MISSING here: ${c.missing.join(", ")}`);
        }
        for (const w of c.warnings) notes.push(`matches nothing: ${w}`);
        rows.push([c.repo, c.ref ?? "-", describe(c), notes.join("; ")]);
      }
      for (const line of pad(rows)) out(line);
      out(`${kinds.tag} pin a tag, ${kinds.branch} a branch, ${kinds.none} follow the default branch; ${bad} name something this repository lacks`);
      return bad ? 1 : 0;
    }
    default:
      throw new Usage(`unknown command '${cmd}'`);
  }
}

if (import.meta.main) {
  try {
    process.exit(run(process.argv.slice(2), (l) => console.log(l)));
  } catch (e) {
    console.error(`skills: ${(e as Error).message}`);
    if (e instanceof Usage) console.error(USAGE);
    process.exit(e instanceof Usage ? 2 : 1);
  }
}
