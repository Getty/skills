// @bun
// ts/skills.ts
import { homedir } from "os";
import { join as join5, resolve } from "path";

// ts/bump.ts
import { join as join2 } from "path";
import { writeFileSync } from "fs";

// ts/model.ts
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
var CLAUDE_MANIFEST = ".claude-plugin/plugin.json";
var CODEX_MANIFEST = ".codex-plugin/plugin.json";
function slurp(file) {
  return readFileSync(file, "utf8");
}
function isDir(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
function frontmatter(text) {
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  return m ? m[1] : undefined;
}
function frontValue(block, key) {
  const m = new RegExp(`^${key}:[ \\t]*(.*?)[ \\t]*$`, "m").exec(block);
  if (!m)
    return;
  let v = m[1] ?? "";
  if (/^".*"$/.test(v) || /^'.*'$/.test(v))
    v = v.slice(1, -1);
  return v;
}
function readManifest(root, file) {
  const full = join(root, file);
  if (!existsSync(full))
    return { file, data: undefined, error: "missing", skills: [] };
  try {
    const data = JSON.parse(slurp(full));
    const skills = Array.isArray(data?.skills) ? data.skills.filter((s) => typeof s === "string") : [];
    return { file, data, error: undefined, skills };
  } catch (e) {
    return { file, data: undefined, error: `not valid JSON (${e.message})`, skills: [] };
  }
}
function parseBundle(name, text) {
  const out = { name, skills: [], rules: [], bundles: [] };
  let key;
  const clean = (s) => s.trim().replace(/^(["'])(.*)\1$/, "$2");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "");
    const k = /^([a-z]+):\s*(.*)$/.exec(line);
    if (k) {
      key = k[1];
      const rest = (k[2] ?? "").trim();
      if (key === "skills" || key === "rules" || key === "bundles") {
        if (rest.startsWith("[")) {
          for (const item of rest.replace(/^\[|\]$/g, "").split(","))
            if (item.trim())
              out[key].push(clean(item));
          key = undefined;
        }
      }
      continue;
    }
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && (key === "skills" || key === "rules" || key === "bundles"))
      out[key].push(clean(item[1] ?? ""));
  }
  return out;
}
function loadRepo(root) {
  if (!existsSync(join(root, "README.md")) || !isDir(join(root, ".claude-plugin"))) {
    throw new Error(`${root} is not the skills repository (no README.md or .claude-plugin/)`);
  }
  const groups = [];
  const skills = [];
  const entries = readdirSync(root).filter((n) => !n.startsWith(".") && n !== "node_modules").sort();
  for (const g of entries) {
    if (!isDir(join(root, g)) || !existsSync(join(root, g, "README.md")))
      continue;
    groups.push(g);
    for (const s of readdirSync(join(root, g)).sort()) {
      const file = join(root, g, s, "SKILL.md");
      if (!existsSync(file))
        continue;
      const block = frontmatter(slurp(file));
      skills.push({
        group: g,
        name: s,
        path: `${g}/${s}`,
        frontName: block === undefined ? undefined : frontValue(block, "name"),
        description: block === undefined ? undefined : frontValue(block, "description"),
        links: statSync(file).nlink
      });
    }
  }
  const bundles = {};
  const bdir = join(root, "bundles");
  if (isDir(bdir)) {
    for (const f of readdirSync(bdir).sort()) {
      if (f.endsWith(".yaml"))
        bundles[f.slice(0, -5)] = parseBundle(f.slice(0, -5), slurp(join(bdir, f)));
    }
  }
  return {
    root,
    groups,
    skills,
    claude: readManifest(root, CLAUDE_MANIFEST),
    codex: readManifest(root, CODEX_MANIFEST),
    bundles
  };
}
function version(repo) {
  const v = repo.codex.data?.version;
  return typeof v === "string" ? v : undefined;
}

// ts/bump.ts
var VERSION = /^\d+\.\d+\.\d+$/;
function nextVersion(current, how) {
  if (VERSION.test(how))
    return how;
  const [maj, min, pat] = current.split(".").map(Number);
  if (how === "major")
    return `${maj + 1}.0.0`;
  if (how === "minor")
    return `${maj}.${min + 1}.0`;
  if (how === "patch")
    return `${maj}.${min}.${pat + 1}`;
  throw new Error(`bump takes major, minor, patch or X.Y.Z, not '${how}'`);
}
var newer = (a, b) => {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0;i < 3; i++)
    if (x[i] !== y[i])
      return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};
function stamp(date) {
  return date.toISOString().replace(/\.\d+Z$/, "Z").replace("T", " ");
}
function bump(repo, how, date, write) {
  const from = version(repo);
  if (from === undefined || !VERSION.test(from))
    throw new Error(`${CODEX_MANIFEST}: no X.Y.Z version to bump`);
  const to = nextVersion(from, how);
  if (!newer(to, from))
    throw new Error(`${to} is not newer than ${from}`);
  const manifestFile = join2(repo.root, CODEX_MANIFEST);
  const manifest = slurp(manifestFile);
  const hits = manifest.match(/^(\s*"version":\s*)"[^"]*"/gm) ?? [];
  if (hits.length !== 1)
    throw new Error(`${CODEX_MANIFEST}: expected one top-level "version" line, found ${hits.length}`);
  const manifestNext = manifest.replace(/^(\s*"version":\s*)"[^"]*"/m, `$1"${to}"`);
  const changesFile = join2(repo.root, "Changes");
  const changes = slurp(changesFile);
  const marker = /^\{\{\$NEXT\}\}[ \t]*$/m.exec(changes);
  if (!marker)
    throw new Error("Changes: no {{$NEXT}} line");
  const top = /^(\d+\.\d+\.\d+)[ \t]/m.exec(changes)?.[1];
  if (top !== from)
    throw new Error(`Changes: latest release is ${top ?? "(none)"}, ${CODEX_MANIFEST} says ${from}`);
  const after = changes.slice(marker.index + marker[0].length);
  const section = after.slice(0, after.search(/^\d+\.\d+\.\d+[ \t]/m));
  const entries = (section.match(/^\s+- /gm) ?? []).length;
  if (entries === 0)
    throw new Error("Changes: no entries under {{$NEXT}}, nothing to release");
  const line = `${to}    ${stamp(date)}`;
  const changesNext = changes.slice(0, marker.index + marker[0].length) + `

${line}` + after;
  if (write) {
    writeFileSync(manifestFile, manifestNext);
    writeFileSync(changesFile, changesNext);
  }
  return { from, to, stamp: line, entries };
}

// ts/check.ts
import { existsSync as existsSync2 } from "fs";
import { join as join3 } from "path";
var SKILLS_DOC = "docs/skills.md";
var esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function checkManifest(repo, m, out) {
  if (m.error) {
    out.push(`${m.file}: ${m.error}`);
    return;
  }
  if (!Array.isArray(m.data?.skills))
    out.push(`${m.file}: no "skills" array`);
  const seen = new Set;
  for (const entry of m.skills) {
    if (seen.has(entry))
      out.push(`${m.file}: lists '${entry}' twice`);
    seen.add(entry);
    if (!existsSync2(join3(repo.root, entry, "SKILL.md")))
      out.push(`${m.file}: lists '${entry}', which has no SKILL.md`);
  }
}
function check(repo) {
  const out = [];
  const root = slurp(join3(repo.root, "README.md"));
  const everyFile = join3(repo.root, SKILLS_DOC);
  const every = existsSync2(everyFile) ? slurp(everyFile) : "";
  const listed = {
    claude: new Set(repo.claude.skills),
    codex: new Set(repo.codex.skills)
  };
  for (const group of repo.groups) {
    const skills = repo.skills.filter((s) => s.group === group);
    const row = new RegExp(`^\\|\\s*\\[${esc(group)}\\]\\(${esc(group)}/README\\.md\\)\\s*\\|\\s*(\\d+)\\s*\\|`, "m").exec(root);
    if (!row)
      out.push(`README.md: no group table row for '${group}'`);
    else if (Number(row[1]) !== skills.length) {
      out.push(`README.md: group table says ${row[1]} for '${group}', found ${skills.length}`);
    }
    const groupReadme = slurp(join3(repo.root, group, "README.md"));
    for (const skill of skills) {
      const name = skill.name;
      if (!new RegExp(`^#{2,3}\\s+\\[${esc(name)}\\]\\(${esc(name)}/SKILL\\.md\\)`, "m").test(groupReadme)) {
        out.push(`${group}/README.md: no entry for '${name}'`);
      }
      if (!new RegExp(`\\[${esc(name)}\\]\\(\\.\\./${esc(group)}/${esc(name)}/SKILL\\.md\\)`).test(every)) {
        out.push(`${SKILLS_DOC}: '${name}' missing from the Every-skill table`);
      }
      if (!listed.claude.has(`./${group}/${name}`))
        out.push(`${repo.claude.file}: does not list '${group}/${name}'`);
      if (!listed.codex.has(`./${group}/${name}`))
        out.push(`${repo.codex.file}: does not list '${group}/${name}'`);
      if (skill.frontName === undefined || skill.frontName !== name) {
        out.push(`${group}/${name}/SKILL.md: frontmatter name '${skill.frontName ?? "(none)"}' does not match the directory`);
      }
      if (!skill.description)
        out.push(`${group}/${name}/SKILL.md: frontmatter has no description`);
      if (skill.links > 1) {
        out.push(`${group}/${name}/SKILL.md: link count ${skill.links}, a manage-skills hardlink survived (skill getty-skill-library, "Old pattern")`);
      }
    }
  }
  checkManifest(repo, repo.claude, out);
  checkManifest(repo, repo.codex, out);
  if (repo.claude.data && "version" in repo.claude.data) {
    out.push(`${repo.claude.file}: carries a version; the Claude Code plugin takes it from the commit (CLAUDE.md)`);
  }
  const v = version(repo);
  if (repo.codex.data && v === undefined)
    out.push(`${repo.codex.file}: no version`);
  if (v !== undefined) {
    const changes = existsSync2(join3(repo.root, "Changes")) ? slurp(join3(repo.root, "Changes")) : "";
    const top = /^(\d+\.\d+\.\d+)[ \t]/m.exec(changes)?.[1];
    if (top !== undefined && top !== v)
      out.push(`Changes: latest release is ${top}, ${repo.codex.file} says ${v}`);
  }
  return { problems: out, skills: repo.skills.length, groups: repo.groups.length };
}

// ts/consumers.ts
import { spawnSync } from "child_process";
import { existsSync as existsSync3, readdirSync as readdirSync2, statSync as statSync2 } from "fs";
import { join as join4 } from "path";
var SOURCE_URL = /github\.com[/:]Getty\/skills(?:\.git)?\/?$/i;
function git(dir, ...args) {
  const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout : undefined;
}
function configText(dir, origin) {
  if (!origin) {
    const file = join4(dir, ".claude/skilletor.json");
    return existsSync3(file) ? slurp(file) : undefined;
  }
  const head = git(dir, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")?.trim() ?? "origin/main";
  return git(dir, "show", `${head}:.claude/skilletor.json`);
}
var globRe = (p) => new RegExp(`^${p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
function parseSpec(raw, defaultType) {
  const at = raw.lastIndexOf("@");
  if (at < 1)
    return;
  let head = raw.slice(0, at);
  let type = defaultType;
  const colon = head.indexOf(":");
  if (colon > 0 && ["skill", "agent", "rule", "bundle"].includes(head.slice(0, colon))) {
    type = head.slice(0, colon);
    head = head.slice(colon + 1);
  }
  return { type, pattern: head, source: raw.slice(at + 1) };
}
function ruleNames(repo) {
  const dir = join4(repo.root, "rules");
  return existsSync3(dir) ? readdirSync2(dir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)) : [];
}
function expand(repo, c, spec, rules, trail) {
  const names = repo.skills.map((s) => s.name);
  const label = spec.pattern;
  const how = trail.length ? `bundle ${trail.join(" > ")}` : spec.pattern.includes("*") ? `pattern ${label}` : "direct";
  if (spec.type === "bundle") {
    const b = repo.bundles[spec.pattern];
    if (!b)
      return void c.missing.push(`bundle ${spec.pattern}`);
    if (trail.includes(b.name))
      return void c.warnings.push(`bundle cycle at ${b.name}`);
    const next = [...trail, b.name];
    for (const n of b.skills)
      expand(repo, c, { type: "skill", pattern: n, source: spec.source }, rules, next);
    for (const n of b.rules)
      expand(repo, c, { type: "rule", pattern: n, source: spec.source }, rules, next);
    for (const n of b.bundles)
      expand(repo, c, { type: "bundle", pattern: n, source: spec.source }, rules, next);
    return;
  }
  if (spec.type === "rule") {
    const hits = rules.filter((n) => globRe(spec.pattern).test(n));
    if (!hits.length)
      (spec.pattern.includes("*") ? c.warnings : c.missing).push(`rule ${spec.pattern}`);
    for (const h of hits)
      c.rules.add(h);
    return;
  }
  if (spec.type !== "skill")
    return;
  const hits = names.filter((n) => globRe(spec.pattern).test(n));
  if (!hits.length)
    (spec.pattern.includes("*") ? c.warnings : c.missing).push(`skill ${spec.pattern}`);
  for (const h of hits)
    if (!c.via.has(h))
      c.via.set(h, how);
}
function readConsumer(repo, name, text) {
  let cfg;
  try {
    cfg = JSON.parse(text);
  } catch {
    return;
  }
  const sources = cfg?.sources ?? {};
  const own = Object.entries(sources).find(([, s]) => typeof s?.git === "string" && SOURCE_URL.test(s.git));
  if (!own)
    return;
  const [source, def] = own;
  const c = {
    repo: name,
    ref: typeof def.ref === "string" ? def.ref : undefined,
    source,
    via: new Map,
    rules: new Set,
    missing: [],
    warnings: []
  };
  const rules = ruleNames(repo);
  const lists = [["skills", "skill"], ["bundles", "bundle"], ["rules", "rule"]];
  for (const [key, type] of lists) {
    for (const item of cfg?.install?.[key] ?? []) {
      const raw = typeof item === "string" ? item : typeof item?.[type] === "string" ? item[type] : undefined;
      if (raw === undefined)
        continue;
      const spec = parseSpec(raw, type);
      if (spec && spec.source === source)
        expand(repo, c, spec, rules, []);
    }
  }
  return c;
}
function scanConsumers(repo, devDir, origin) {
  const out = [];
  for (const name of readdirSync2(devDir).sort()) {
    const dir = join4(devDir, name);
    if (dir === repo.root || !existsSync3(join4(dir, ".git")))
      continue;
    try {
      if (!statSync2(dir).isDirectory())
        continue;
    } catch {
      continue;
    }
    const text = configText(dir, origin);
    const c = text === undefined ? undefined : readConsumer(repo, name, text);
    if (c)
      out.push(c);
  }
  return out;
}

// ts/skills.ts
var USAGE = `usage: skills <command> [options]

  check                          every skill in all its places; exit 1 on a problem
  list [--group G] [--json]      groups and skills with their path
  where <skill> [--origin]       group, path, listings and which repos install it
  bump <major|minor|patch|X.Y.Z> [--dry-run]
                                 version in .codex-plugin/plugin.json and Changes; no commit, no tag
  consumers [--origin]           which repos under the dev directory install what, at which ref

options:
  --root DIR   the skills checkout (default: the one this file sits in)
  --dev DIR    where the consumer repos live (default: $SKILLS_DEV_DIR or ~/dev)
  --origin     read origin/<default branch> of each repo, not its working tree`;

class Usage extends Error {
}
function parse(argv) {
  const flags = new Map;
  const rest = [];
  const valued = new Set(["--root", "--dev", "--group", "--date"]);
  for (let i = 0;i < argv.length; i++) {
    const a = argv[i];
    if (valued.has(a)) {
      const v = argv[++i];
      if (v === undefined)
        throw new Usage(`${a} needs a value`);
      flags.set(a, v);
    } else if (a.startsWith("--"))
      flags.set(a, true);
    else
      rest.push(a);
  }
  return { flags, rest };
}
var pad = (rows) => {
  if (!rows.length)
    return [];
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => (r[i] ?? "").length)));
  return rows.map((r) => r.map((c, i) => i === r.length - 1 ? c : c.padEnd(w[i])).join("  ").trimEnd());
};
function describe(c) {
  return `${c.via.size} skills${c.rules.size ? `, ${c.rules.size} rules` : ""}`;
}
function run(argv, out) {
  const { flags, rest } = parse(argv);
  const [cmd, ...args] = rest;
  if (!cmd || flags.has("--help")) {
    out(USAGE);
    return cmd ? 0 : 2;
  }
  const root = resolve(String(flags.get("--root") ?? join5(import.meta.dir, "..")));
  const dev = resolve(String(flags.get("--dev") ?? process.env.SKILLS_DEV_DIR ?? join5(homedir(), "dev")));
  const origin = flags.has("--origin");
  const repo = loadRepo(root);
  switch (cmd) {
    case "check": {
      const r = check(repo);
      for (const p of r.problems)
        out(p);
      if (r.problems.length) {
        out("");
        out(`${r.problems.length} problem${r.problems.length === 1 ? "" : "s"} in ${r.skills} skills across ${r.groups} groups`);
        return 1;
      }
      out(`all listings consistent: ${r.skills} skills across ${r.groups} groups`);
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
      for (const line of pad(skills.map((s) => [s.group, s.name, s.path + "/SKILL.md"])))
        out(line);
      return 0;
    }
    case "where": {
      const name = args[0];
      if (!name)
        throw new Usage("where needs a skill name");
      const s = repo.skills.find((k) => k.name === name);
      if (!s) {
        const near = repo.skills.filter((k) => k.name.includes(name)).slice(0, 5).map((k) => k.name);
        out(`no skill '${name}' in ${repo.root}${near.length ? `; similar: ${near.join(", ")}` : ""}`);
        return 1;
      }
      out(`${s.name}: ${s.path}/SKILL.md (group ${s.group}, version ${version(repo) ?? "-"})`);
      if (s.description)
        out(`  ${s.description}`);
      const inBundles = Object.values(repo.bundles).filter((b) => b.skills.includes(name)).map((b) => b.name);
      if (inBundles.length)
        out(`  in bundles: ${inBundles.join(", ")}`);
      const users = scanConsumers(repo, dev, origin).filter((c) => c.via.has(name));
      out(users.length ? "  installed by:" : "  installed by: no repo under " + dev);
      for (const line of pad(users.map((c) => ["   ", c.repo, c.ref ?? "(default branch)", c.via.get(name)])))
        out(line);
      return 0;
    }
    case "bump": {
      const how = args[0];
      if (!how)
        throw new Usage("bump needs major, minor, patch or X.Y.Z");
      const date = flags.has("--date") ? new Date(String(flags.get("--date"))) : new Date;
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
        const notes = [];
        if (c.ref === undefined)
          kinds.none++;
        else if (/^v?\d+\.\d+\.\d+$/.test(c.ref))
          kinds.tag++;
        else
          kinds.branch++;
        if (c.missing.length) {
          bad++;
          notes.push(`MISSING here: ${c.missing.join(", ")}`);
        }
        for (const w of c.warnings)
          notes.push(`matches nothing: ${w}`);
        rows.push([c.repo, c.ref ?? "-", describe(c), notes.join("; ")]);
      }
      for (const line of pad(rows))
        out(line);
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
    console.error(`skills: ${e.message}`);
    if (e instanceof Usage)
      console.error(USAGE);
    process.exit(e instanceof Usage ? 2 : 1);
  }
}
export {
  run
};
