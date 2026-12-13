// @bun
// ts/skills.ts
import { homedir } from "os";
import { join as join9, resolve as resolve3 } from "path";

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
import { existsSync as existsSync5 } from "fs";
import { join as join6 } from "path";

// ts/packages.ts
import { existsSync as existsSync3, lstatSync, readdirSync as readdirSync3, readFileSync as readFileSync2, writeFileSync as writeFileSync3 } from "fs";
import { dirname, join as join4, posix, resolve, sep } from "path";

// ts/scripts.ts
import { spawnSync } from "child_process";
import { createHash } from "crypto";
import { existsSync as existsSync2, mkdirSync, mkdtempSync, readdirSync as readdirSync2, rmdirSync, rmSync, writeFileSync as writeFileSync2 } from "fs";
import { tmpdir } from "os";
import { extname, join as join3 } from "path";
var SRC_DIR = "script-src";
var MAPPING = `${SRC_DIR}/scripts.json`;
var GENERATED = /^\/\/ Generated from script-src\/([^ ]+)\.ts by bin\/skills build-scripts /;
var NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
var KEYS = new Set(["skills", "summary", "usage", "usedBy"]);
var RUNNERS = { ".py": "python3", ".pl": "perl", ".sh": "bash" };
var oneLine = (v) => typeof v === "string" && v.trim() !== "" && !/[\r\n]/.test(v);
function plan(repo) {
  const problems = [];
  const targets = [];
  const pages = new Map;
  const page = (skill) => {
    let p = pages.get(skill);
    if (!p)
      pages.set(skill, p = { skill, own: [], used: [], external: [] });
    return p;
  };
  const stop = (...p) => ({ targets, pages: [], problems: p });
  const file = join3(repo.root, MAPPING);
  if (!existsSync2(file))
    return stop(`${MAPPING}: missing; an empty mapping is {"scripts": {}}`);
  let data;
  try {
    data = JSON.parse(slurp(file));
  } catch (e) {
    return stop(`${MAPPING}: not valid JSON (${e.message})`);
  }
  const top = data;
  const scripts = top?.scripts;
  if (scripts === null || typeof scripts !== "object" || Array.isArray(scripts))
    return stop(`${MAPPING}: no "scripts" object`);
  for (const k of Object.keys(top))
    if (k !== "scripts" && k !== "external")
      problems.push(`${MAPPING}: unknown key '${k}'`);
  const known = new Set(repo.skills.map((s) => s.path));
  for (const [name, entry] of Object.entries(scripts)) {
    const e = entry !== null && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
    const skills = e.skills;
    if (!NAME.test(name)) {
      problems.push(`${MAPPING}: '${name}' is not a script name (letters, digits, - and _)`);
      continue;
    }
    if (!Array.isArray(skills) || !skills.length || !skills.every((s) => typeof s === "string")) {
      problems.push(`${MAPPING}: '${name}' needs "skills": a list of "<group>/<skill>"`);
      continue;
    }
    for (const k of Object.keys(e))
      if (!KEYS.has(k))
        problems.push(`${MAPPING}: '${name}' has an unknown key '${k}'`);
    if (!existsSync2(join3(repo.root, SRC_DIR, `${name}.ts`)))
      problems.push(`${MAPPING}: '${name}' has no source ${SRC_DIR}/${name}.ts`);
    if (!oneLine(e.summary))
      problems.push(`${MAPPING}: '${name}' needs "summary": one line`);
    const summary = typeof e.summary === "string" ? e.summary.trim() : "";
    if (e.usage !== undefined && !oneLine(e.usage))
      problems.push(`${MAPPING}: '${name}' needs "usage" as one line, the argument part (or none)`);
    const usage = oneLine(e.usage) ? e.usage.trim() : undefined;
    const own = [...new Set(skills)];
    for (const skill of own) {
      if (!known.has(skill))
        problems.push(`${MAPPING}: '${name}' targets '${skill}', which is no skill`);
      else {
        targets.push({ name, skill, file: `${skill}/scripts/${name}.js` });
        page(skill).own.push({ name, summary, usage });
      }
    }
    if (e.usedBy !== undefined) {
      const by = e.usedBy;
      if (!Array.isArray(by) || !by.length || !by.every((s) => typeof s === "string"))
        problems.push(`${MAPPING}: '${name}' needs "usedBy" as a list of "<group>/<skill>"`);
      else if (own.length !== 1)
        problems.push(`${MAPPING}: '${name}' has "usedBy" but ${own.length} target skills; usedBy needs exactly one, the core skill`);
      else {
        for (const u of new Set(by)) {
          if (!known.has(u))
            problems.push(`${MAPPING}: '${name}' is used by '${u}', which is no skill`);
          else if (own.includes(u))
            problems.push(`${MAPPING}: '${name}' is used by '${u}', which is also a target`);
          else if (u.split("/")[0] !== own[0].split("/")[0])
            problems.push(`${MAPPING}: '${name}' is used by '${u}', which is not in the group of its core skill '${own[0]}'`);
          else
            page(u).used.push({ name, summary, usage, core: own[0].split("/").pop() });
        }
      }
    }
  }
  const external = top?.external;
  if (external !== undefined) {
    if (external === null || typeof external !== "object" || Array.isArray(external))
      problems.push(`${MAPPING}: "external" must be an object of "<group>/<skill>": [...]`);
    else {
      for (const [skill, list] of Object.entries(external)) {
        if (!known.has(skill)) {
          problems.push(`${MAPPING}: external names '${skill}', which is no skill`);
          continue;
        }
        if (!Array.isArray(list) || !list.length) {
          problems.push(`${MAPPING}: external '${skill}' needs a list of {"path", "summary", "requires"}`);
          continue;
        }
        for (const item of list) {
          const x = item !== null && typeof item === "object" && !Array.isArray(item) ? item : {};
          const at = typeof x.path === "string" ? x.path : "";
          const who = `${MAPPING}: external '${skill}' ${at ? `'${at}'` : "entry"}`;
          const bad = Object.keys(x).filter((k) => k !== "path" && k !== "summary" && k !== "requires");
          if (bad.length)
            problems.push(`${who} has an unknown key '${bad[0]}'`);
          if (!/^scripts\/[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(at) || at.split("/").includes(".."))
            problems.push(`${who} needs "path": scripts/<file> inside the skill`);
          else if (!existsSync2(join3(repo.root, skill, at)))
            problems.push(`${who}: no such file`);
          else if (!RUNNERS[extname(at)])
            problems.push(`${who}: no command known for '${extname(at) || at}' (${Object.keys(RUNNERS).join(", ")})`);
          if (!oneLine(x.summary))
            problems.push(`${who} needs "summary": one line`);
          if (!oneLine(x.requires))
            problems.push(`${who} needs "requires": one line, what must be installed`);
          if (at && oneLine(x.summary) && oneLine(x.requires))
            page(skill).external.push({ path: at, summary: x.summary.trim(), requires: x.requires.trim() });
        }
      }
    }
  }
  const by = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  for (const p of pages.values()) {
    p.own.sort((a, b) => by(a.name, b.name));
    p.used.sort((a, b) => by(a.core, b.core) || by(a.name, b.name));
    p.external.sort((a, b) => by(a.path, b.path));
  }
  return { targets, pages: [...pages.values()].sort((a, b) => by(a.skill, b.skill)), problems };
}
function pinnedBun(repo) {
  const file = join3(repo.root, "package.json");
  if (!existsSync2(file))
    throw new Error("no package.json, so no pinned Bun (gettyBun.bunVersion)");
  const v = JSON.parse(slurp(file)).gettyBun?.bunVersion;
  if (typeof v !== "string" || !v)
    throw new Error("package.json has no gettyBun.bunVersion");
  return v;
}
var DROPPED = ["BUN_OPTIONS", "BUN_INSPECT_PRELOAD", "BUN_INSPECT", "BUN_INSPECT_CONNECT_TO", "NODE_PATH", "NODE_COMPILE_CACHE", "BUN_INTERNAL_WEBVIEW_HOST"];
function bundle(repo, name, pin) {
  const dir = mkdtempSync(join3(tmpdir(), "skills-bun-"));
  try {
    const empty = join3(dir, "bunfig.toml");
    writeFileSync2(empty, "");
    const env = { ...process.env };
    for (const k of DROPPED)
      delete env[k];
    const r = spawnSync(process.execPath, ["--no-install", `--config=${empty}`, "--no-env-file", "build", `${SRC_DIR}/${name}.ts`, "--target=bun"], {
      cwd: repo.root,
      env,
      encoding: "utf8",
      windowsHide: true,
      maxBuffer: 256 * 1024 * 1024
    });
    if (r.status !== 0)
      throw new Error(`bun build ${SRC_DIR}/${name}.ts failed: ${(r.stderr || r.stdout || String(r.error)).trim()}`);
    const text = r.stdout;
    const nl = text.indexOf(`
`);
    if (!text.startsWith(`// @bun
`))
      throw new Error(`bun build ${SRC_DIR}/${name}.ts: output does not start with the // @bun pragma`);
    const header = `// Generated from ${SRC_DIR}/${name}.ts by bin/skills build-scripts (Bun ${pin}). Do not edit here; edit the source and rebuild.`;
    return `${text.slice(0, nl + 1)}${header}
${text.slice(nl + 1)}`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
var sha256 = (text) => createHash("sha256").update(text).digest("hex");
function slot(paths, path) {
  const i = paths.findIndex((p) => p > path);
  return i < 0 ? paths.length : i;
}
function setManifestHash(text, rel, hash, bytes) {
  const data = JSON.parse(text);
  const files = data.files;
  if (files === null || typeof files !== "object")
    throw new Error('no "files" list or map');
  if (Array.isArray(files)) {
    const entries = files;
    const at = entries.findIndex((e) => e.path === rel);
    if (at >= 0) {
      const e = entries[at];
      if (e.sha256 === hash && (!("bytes" in e) || e.bytes === bytes))
        return;
      e.sha256 = hash;
      if ("bytes" in e)
        e.bytes = bytes;
    } else {
      const first = entries[0];
      const e = {};
      for (const k of first ? Object.keys(first) : ["path", "sha256", "bytes"])
        e[k] = k === "path" ? rel : k === "sha256" ? hash : k === "bytes" ? bytes : undefined;
      for (const k of Object.keys(e))
        if (e[k] === undefined)
          delete e[k];
      entries.splice(slot(entries.map((x) => String(x.path)), rel), 0, e);
    }
  } else {
    const map = files;
    const cur = map[rel];
    const objects = Object.values(map).some((v) => typeof v === "object" && v !== null);
    if (typeof cur === "string" ? cur === hash : cur !== undefined && cur.sha256 === hash && (!("bytes" in cur) || cur.bytes === bytes))
      return;
    const value = objects ? cur !== undefined && typeof cur === "object" ? { ...cur, sha256: hash, ..."bytes" in cur ? { bytes } : {} } : { bytes, sha256: hash } : hash;
    if (cur !== undefined)
      map[rel] = value;
    else {
      const keys = Object.keys(map);
      const at = slot(keys, rel);
      const next = {};
      keys.slice(0, at).forEach((k) => next[k] = map[k]);
      next[rel] = value;
      keys.slice(at).forEach((k) => next[k] = map[k]);
      data.files = next;
    }
  }
  return JSON.stringify(data, null, 2) + `
`;
}
function setSums(text, rel, hash) {
  const lines = text.split(`
`);
  if (lines[lines.length - 1] === "")
    lines.pop();
  const pathOf = (l) => /^[0-9a-fA-F]+[ \t]+\*?(.*)$/.exec(l)?.[1] ?? "";
  const at = lines.findIndex((l) => pathOf(l) === rel);
  if (at >= 0) {
    const line = `${hash}${/^[0-9a-fA-F]+([ \t]+\*?)/.exec(lines[at])?.[1] ?? "  "}${rel}`;
    if (lines[at] === line)
      return;
    lines[at] = line;
  } else
    lines.splice(slot(lines.map(pathOf), rel), 0, `${hash}  ${rel}`);
  return lines.join(`
`) + `
`;
}
function removeManifestEntry(text, rel) {
  const data = JSON.parse(text);
  const files = data.files;
  if (files === null || typeof files !== "object")
    throw new Error('no "files" list or map');
  if (Array.isArray(files)) {
    const at = files.findIndex((e) => e.path === rel);
    if (at < 0)
      return;
    files.splice(at, 1);
  } else {
    if (!(rel in files))
      return;
    delete files[rel];
  }
  return JSON.stringify(data, null, 2) + `
`;
}
function removeSums(text, rel) {
  const lines = text.split(`
`);
  if (lines[lines.length - 1] === "")
    lines.pop();
  const keep = lines.filter((l) => (/^[0-9a-fA-F]+[ \t]+\*?(.*)$/.exec(l)?.[1] ?? "") !== rel);
  return keep.length === lines.length ? undefined : keep.join(`
`) + (keep.length ? `
` : "");
}
function manifestsOf(repo, skill) {
  const out = [];
  if (existsSync2(join3(repo.root, skill, "MANIFEST.json")))
    out.push({ file: "MANIFEST.json", set: setManifestHash, remove: removeManifestEntry });
  if (existsSync2(join3(repo.root, skill, "SHA256SUMS")))
    out.push({ file: "SHA256SUMS", set: (t, r, h) => setSums(t, r, h), remove: removeSums });
  return out;
}
var TEMPLATE = `${SRC_DIR}/scripts.md.tmpl`;
var PAGE = "references/scripts.md";
var PAGE_MARK = /^<!-- Generated by bin\/skills build-scripts from script-src\/[^ ]+; do not edit\. -->$/;
function fill(template, vars) {
  const block = /\{\{#(\w+)\}\}\n((?:(?!\{\{#)[\s\S])*?)\{\{\/\1\}\}\n/g;
  let text = template;
  for (let before = "";before !== text; ) {
    before = text;
    text = text.replace(block, (_, k, body) => vars[k] ? body : "");
  }
  if (/\{\{[#/]\w*\}\}/.test(text))
    throw new Error(`${TEMPLATE}: unbalanced block`);
  return text.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    const v = vars[k];
    if (v === undefined)
      throw new Error(`${TEMPLATE}: unknown placeholder {{${k}}}`);
    return v;
  });
}
function renderPage(template, p, bun) {
  const list = (lines) => lines.join(`
`);
  const out = fill(template, {
    skill: p.skill.split("/").pop(),
    bun,
    getty: p.own.length || p.used.length ? "x" : "",
    usedonly: p.used.length && !p.own.length ? "x" : "",
    own: list(p.own.map((o) => `- \`getty-bun scripts/${o.name}.js ${o.usage ?? "[args\u2026]"}\`: ${o.summary}`)),
    used: list(p.used.map((u) => `- \`getty-bun ../${u.core}/scripts/${u.name}.js ${u.usage ?? "[args\u2026]"}\`: ${u.summary} (skill \`${u.core}\`)`)),
    external: list(p.external.map((x) => `- \`${RUNNERS[extname(x.path)]} ${x.path} [args\u2026]\`: ${x.summary}
  Needs: ${x.requires}`))
  });
  return out.replace(/\n+$/, "") + `
`;
}
var PAGE_LINK = /\]\((?:\.\/)?references\/scripts\.md(?:#[^)\s]*)?(?:\s+"[^"]*")?\)|^ {0,3}\[[^\]]+\]:\s*<?(?:\.\/)?references\/scripts\.md(?:#\S*)?>?\s*$/m;
var withoutCode = (md) => md.replace(/^ {0,3}(`{3,}|~{3,})[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm, "").replace(/(`+)[\s\S]*?\1/g, "");
var isPage = (path) => existsSync2(path) && PAGE_MARK.test(slurp(path).split(`
`)[0] ?? "");
function pagesOf(repo, pl) {
  const problems = [];
  const pages = [];
  if (pl.pages.length) {
    const tfile = join3(repo.root, TEMPLATE);
    if (!existsSync2(tfile))
      problems.push(`${TEMPLATE}: missing; every skill with scripts gets its page from it`);
    else {
      for (const p of pl.pages) {
        const file = `${p.skill}/${PAGE}`;
        try {
          const abs = join3(repo.root, file);
          pages.push({ skill: p.skill, file, text: renderPage(slurp(tfile), p, p.own.length || p.used.length ? pinnedBun(repo) : ""), inTheWay: existsSync2(abs) && !isPage(abs) });
        } catch (e) {
          problems.push(e.message);
          break;
        }
      }
    }
  }
  const planned = new Set(pl.pages.map((p) => p.skill));
  const orphans = [];
  for (const s of repo.skills) {
    if (!planned.has(s.path) && isPage(join3(repo.root, s.path, PAGE)))
      orphans.push({ skill: s.path, file: `${s.path}/${PAGE}`, from: "scripts.md" });
  }
  return { pages, orphans, problems };
}
function fresh(repo, targets) {
  const built = new Map;
  const problems = [];
  if (!targets.length)
    return { built, problems };
  let pin;
  try {
    pin = pinnedBun(repo);
  } catch (e) {
    return { built, problems: [`${e.message}`] };
  }
  if (process.versions.bun !== pin)
    return { built, problems: [`running Bun ${process.versions.bun ?? "(not Bun)"}, package.json pins ${pin}: bundles are built with the pinned Bun only`] };
  for (const name of new Set(targets.map((t) => t.name))) {
    try {
      built.set(name, bundle(repo, name, pin));
    } catch (e) {
      problems.push(e.message);
    }
  }
  return { built, problems };
}
function orphans(repo, targets) {
  const mapped = new Set(targets.map((t) => t.file));
  const out = [];
  for (const s of repo.skills) {
    const dir = join3(repo.root, s.path, "scripts");
    if (!existsSync2(dir))
      continue;
    for (const f of readdirSync2(dir).sort()) {
      if (!f.endsWith(".js") || mapped.has(`${s.path}/scripts/${f}`))
        continue;
      const m = GENERATED.exec(slurp(join3(dir, f)).split(`
`)[1] ?? "");
      if (m)
        out.push({ skill: s.path, file: `${s.path}/scripts/${f}`, from: m[1] });
    }
  }
  return out;
}
function generatedFiles(repo) {
  const pl = plan(repo);
  const { pages, orphans: pageOrphans } = pagesOf(repo, pl);
  return new Set([
    ...pl.targets.map((t) => t.file),
    ...orphans(repo, pl.targets).map((o) => o.file),
    ...pages.filter((p) => !p.inTheWay).map((p) => p.file),
    ...pageOrphans.map((o) => o.file)
  ]);
}
function buildScripts(repo, dryRun) {
  const pl = plan(repo);
  const { targets, problems } = pl;
  if (problems.length)
    return { changes: [], problems };
  const { pages, orphans: pageOrphans, problems: unpaged } = pagesOf(repo, pl);
  for (const p of pages)
    if (p.inTheWay)
      unpaged.push(`${p.file}: a hand-written file is in the way; move it aside, build-scripts never overwrites it`);
  if (unpaged.length)
    return { changes: [], problems: unpaged };
  const { built, problems: failed } = fresh(repo, targets);
  if (failed.length)
    return { changes: [], problems: failed };
  const writes = new Map;
  const removals = [];
  const changes = [];
  const errors = [];
  const current = (rel) => writes.get(rel) ?? slurp(join3(repo.root, rel));
  const edit = (rel, apply) => {
    try {
      const out = apply(current(rel));
      if (out !== undefined)
        writes.set(rel, out);
    } catch (e) {
      errors.push(`${rel}: ${e.message}`);
    }
  };
  const note = (what, rel) => changes.push(`${dryRun ? "would " : ""}${what} ${rel}`);
  for (const t of targets) {
    const text = built.get(t.name);
    const file = join3(repo.root, t.file);
    const had = existsSync2(file);
    if (!had || slurp(file) !== text) {
      writes.set(t.file, text);
      note(had ? "update" : "write", t.file);
    }
    for (const m of manifestsOf(repo, t.skill)) {
      const rel = `${t.skill}/${m.file}`;
      const before = writes.has(rel);
      edit(rel, (x) => m.set(x, `scripts/${t.name}.js`, sha256(text), Buffer.byteLength(text)));
      if (!before && writes.has(rel))
        note("update", rel);
    }
  }
  for (const p of pages) {
    const file = join3(repo.root, p.file);
    const had = existsSync2(file);
    if (!had || slurp(file) !== p.text) {
      writes.set(p.file, p.text);
      note(had ? "update" : "write", p.file);
    }
    for (const m of manifestsOf(repo, p.skill)) {
      const rel = `${p.skill}/${m.file}`;
      const before = writes.has(rel);
      edit(rel, (x) => m.set(x, PAGE, sha256(p.text), Buffer.byteLength(p.text)));
      if (!before && writes.has(rel))
        note("update", rel);
    }
  }
  for (const o of [...orphans(repo, targets), ...pageOrphans]) {
    removals.push(o.file);
    note("remove", o.file);
    for (const m of manifestsOf(repo, o.skill)) {
      const rel = `${o.skill}/${m.file}`;
      const before = writes.has(rel);
      edit(rel, (x) => m.remove(x, o.file.slice(o.skill.length + 1)));
      if (!before && writes.has(rel))
        note("update", rel);
    }
  }
  if (errors.length)
    return { changes: [], problems: errors };
  if (!dryRun) {
    for (const [rel, text] of writes) {
      mkdirSync(join3(repo.root, rel, ".."), { recursive: true });
      writeFileSync2(join3(repo.root, rel), text);
    }
    for (const rel of removals) {
      rmSync(join3(repo.root, rel));
      const dir = join3(repo.root, rel, "..");
      if (!readdirSync2(dir).length)
        rmdirSync(dir);
    }
  }
  return { changes, problems: [] };
}
function checkScripts(repo) {
  const pl = plan(repo);
  const { targets, problems } = pl;
  const out = [...problems];
  const names = new Set(targets.map((t) => t.name));
  for (const o of orphans(repo, targets)) {
    out.push(`${o.file}: generated from ${SRC_DIR}/${o.from}.ts, which no mapping in ${MAPPING} builds into ${o.skill}`);
  }
  const srcDir = join3(repo.root, SRC_DIR);
  if (existsSync2(srcDir)) {
    for (const f of readdirSync2(srcDir).sort()) {
      if (/\.ts$/.test(f) && !/\.(test|d)\.ts$/.test(f) && !names.has(f.slice(0, -3)) && !problems.length)
        out.push(`${SRC_DIR}/${f}: not in ${MAPPING}`);
    }
  }
  if (problems.length)
    return out;
  out.push(...checkPages(repo, pl));
  const { built, problems: failed } = fresh(repo, targets);
  out.push(...failed);
  for (const t of targets) {
    const want = built.get(t.name);
    const file = join3(repo.root, t.file);
    if (!existsSync2(file))
      out.push(`${t.file}: missing; run bin/skills build-scripts`);
    else if (want !== undefined && slurp(file) !== want)
      out.push(`${t.file}: differs from a fresh build of ${SRC_DIR}/${t.name}.ts; run bin/skills build-scripts`);
    if (want !== undefined && existsSync2(file)) {
      for (const m of manifestsOf(repo, t.skill)) {
        const rel = `${t.skill}/${m.file}`;
        let stale;
        try {
          stale = m.set(slurp(join3(repo.root, rel)), `scripts/${t.name}.js`, sha256(want), Buffer.byteLength(want)) !== undefined;
        } catch (e) {
          out.push(`${rel}: ${e.message}`);
          continue;
        }
        if (stale)
          out.push(`${rel}: hash of scripts/${t.name}.js is not current; run bin/skills build-scripts`);
      }
    }
  }
  const own = new Set(targets.map((t) => t.skill));
  const callers = pl.pages.filter((p) => p.used.length && !own.has(p.skill)).map((p) => p.skill);
  for (const skill of [...own, ...callers]) {
    const block = frontmatter(slurp(join3(repo.root, skill, "SKILL.md")));
    if (!block || !frontValue(block, "compatibility"))
      out.push(`${skill}/SKILL.md: ${own.has(skill) ? "has generated scripts" : "calls a script from its core skill"} but no compatibility field in the frontmatter`);
  }
  return out;
}
function checkPages(repo, pl) {
  const out = [];
  const { pages, orphans: pageOrphans, problems } = pagesOf(repo, pl);
  out.push(...problems);
  for (const p of pages) {
    const abs = join3(repo.root, p.file);
    if (p.inTheWay)
      out.push(`${p.file}: a hand-written file is in the way of the generated page; move it aside, then run bin/skills build-scripts`);
    else if (!existsSync2(abs))
      out.push(`${p.file}: missing; run bin/skills build-scripts`);
    else {
      if (slurp(abs) !== p.text)
        out.push(`${p.file}: differs from a fresh render of ${TEMPLATE}; run bin/skills build-scripts`);
      for (const m of manifestsOf(repo, p.skill)) {
        const rel = `${p.skill}/${m.file}`;
        try {
          if (m.set(slurp(join3(repo.root, rel)), PAGE, sha256(p.text), Buffer.byteLength(p.text)) !== undefined)
            out.push(`${rel}: hash of ${PAGE} is not current; run bin/skills build-scripts`);
        } catch (e) {
          out.push(`${rel}: ${e.message}`);
        }
      }
    }
    if (!PAGE_LINK.test(withoutCode(slurp(join3(repo.root, p.skill, "SKILL.md")))))
      out.push(`${p.skill}/SKILL.md: has scripts but does not point to ${PAGE}`);
  }
  for (const o of pageOrphans)
    out.push(`${o.file}: generated page, but ${MAPPING} maps no script to ${o.skill}; run bin/skills build-scripts`);
  return out;
}

// ts/packages.ts
var MANIFEST = "MANIFEST.json";
var SUMS = "SHA256SUMS";
var SKIPPED_DIRS = new Set(["__pycache__", ".git", ".pytest_cache", "node_modules"]);
function str(v) {
  return typeof v === "string" ? v : undefined;
}
function parseManifest(text) {
  const data = JSON.parse(text);
  const files = data?.files;
  const out = { file: MANIFEST, entries: new Map, excluded: new Set, faults: [] };
  if (files === null || files === undefined || typeof files !== "object") {
    out.faults.push('no "files" list or map');
    return out;
  }
  if (Array.isArray(data?.excluded)) {
    for (const x of data.excluded)
      if (typeof x === "string")
        out.excluded.add(x);
  }
  const add = (path, sha, bytes) => {
    if (out.entries.has(path))
      out.faults.push(`lists '${path}' twice`);
    out.entries.set(path, { sha256: sha, bytes: typeof bytes === "number" ? bytes : undefined });
  };
  if (Array.isArray(files)) {
    for (const e of files) {
      const path = str(e?.path);
      if (path === undefined)
        out.faults.push("an entry has no path");
      else
        add(path, str(e.sha256), e.bytes);
    }
  } else {
    for (const [path, v] of Object.entries(files)) {
      if (typeof v === "string")
        add(path, v, undefined);
      else
        add(path, str(v?.sha256), v?.bytes);
    }
  }
  return out;
}
function parseSums(text) {
  const out = { file: SUMS, entries: new Map, excluded: new Set, faults: [] };
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim())
      return;
    const m = /^([0-9a-fA-F]{64})[ \t]+\*?(.+)$/.exec(line);
    if (!m)
      out.faults.push(`line ${i + 1} is not '<sha256>  <path>'`);
    else {
      const path = m[2];
      if (out.entries.has(path))
        out.faults.push(`lists '${path}' twice`);
      out.entries.set(path, { sha256: m[1], bytes: undefined });
    }
  });
  return out;
}
function inventory(dir) {
  const files = [];
  const symlinks = [];
  const walk = (rel) => {
    for (const e of readdirSync3(join4(dir, rel), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink())
        symlinks.push(path);
      else if (e.isDirectory()) {
        if (!SKIPPED_DIRS.has(e.name))
          walk(path);
      } else if (e.isFile() && !e.name.endsWith(".pyc"))
        files.push(path);
    }
  };
  walk("");
  return { files, symlinks };
}
function manifestFiles(dir) {
  return [MANIFEST, SUMS].filter((f) => existsSync3(join4(dir, f)));
}
function readListing(dir, file) {
  const text = slurp(join4(dir, file));
  return file === MANIFEST ? parseManifest(text) : parseSums(text);
}
function safe(path) {
  const p = posix.normalize(path);
  return !!path && !path.includes("\\") && !posix.isAbsolute(path) && p === path && p !== "." && p !== ".." && !p.startsWith("../");
}
var NOT_COVERED = new Set([MANIFEST, SUMS]);
function verify(dir, listing, files, owned) {
  const out = [...listing.faults];
  for (const [path, want] of listing.entries) {
    if (!safe(path)) {
      out.push(`'${path}' is outside the skill or not a plain relative path`);
      continue;
    }
    if (owned(path))
      continue;
    const full = join4(dir, path);
    if (!existsSync3(full) || !lstatSync(full).isFile()) {
      out.push(`${path}: listed but does not exist`);
      continue;
    }
    const text = readFileSync2(full);
    if (want.sha256 === undefined)
      out.push(`${path}: the entry has no sha256`);
    else if (want.sha256 !== sha256(text))
      out.push(`${path}: hash is ${want.sha256} in ${listing.file}, ${sha256(text)} in the file`);
    if (want.bytes !== undefined && want.bytes !== text.length)
      out.push(`${path}: bytes are ${want.bytes} in ${listing.file}, ${text.length} in the file`);
  }
  for (const path of files) {
    if (NOT_COVERED.has(path) || listing.excluded.has(path) || listing.entries.has(path) || owned(path))
      continue;
    out.push(`${path}: file is in the skill but not listed in ${listing.file}`);
  }
  return out;
}
var SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
function linkTargets(text) {
  const plain = text.replace(/^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1[^\n]*$/gm, "").replace(/`[^`\n]*`/g, "");
  const out = [];
  for (const m of plain.matchAll(/\[[^\]]*\]\(\s*(?:<([^>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
    const raw = m[1] ?? m[2];
    if (SCHEME.test(raw) || raw.startsWith("#") || raw.startsWith("//"))
      continue;
    const path = raw.split(/[#?]/)[0];
    if (!path)
      continue;
    try {
      out.push(decodeURIComponent(path));
    } catch {
      out.push(path);
    }
  }
  return out;
}
var PRIVATE_KEY = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/;
function checkContent(dir, skill, files, out) {
  for (const file of files) {
    const bytes = readFileSync2(join4(dir, file));
    if (file.endsWith(".json")) {
      try {
        JSON.parse(bytes.toString("utf8"));
      } catch (e) {
        out.push(`${skill}/${file}: not valid JSON (${e.message})`);
      }
    }
    if (PRIVATE_KEY.test(bytes.toString("latin1")))
      out.push(`${skill}/${file}: contains a private key (-----BEGIN ... PRIVATE KEY-----)`);
  }
}
function checkLinks(dir, skill, files, out) {
  const root = resolve(dir);
  for (const file of files.filter((f) => f.endsWith(".md") && !f.startsWith("templates/"))) {
    for (const target of linkTargets(slurp(join4(dir, file)))) {
      const to = resolve(root, dirname(file), target);
      if (to !== root && !to.startsWith(root + sep)) {
        if (existsSync3(to))
          out.push(`${skill}/${file}: relative link '${target}' leaves the skill; an installed copy does not have it`);
        else
          out.push(`${skill}/${file}: broken relative link '${target}'`);
      } else if (!existsSync3(to))
        out.push(`${skill}/${file}: broken relative link '${target}'`);
    }
  }
}
function checkReferenceReachability(dir, skill, files, out) {
  const root = resolve(dir);
  const markdown = new Set(files.filter((file) => file.endsWith(".md") && !file.startsWith("templates/")));
  const seen = new Set;
  const pending = ["SKILL.md"];
  while (pending.length) {
    const file = pending.pop();
    if (seen.has(file) || !markdown.has(file))
      continue;
    seen.add(file);
    for (const target of linkTargets(slurp(join4(dir, file)))) {
      const to = resolve(root, dirname(file), target);
      if (to === root || !to.startsWith(root + sep))
        continue;
      const next = to.slice(root.length + 1).split(sep).join("/");
      if (markdown.has(next))
        pending.push(next);
    }
  }
  for (const file of files)
    if (file.startsWith("references/") && file.endsWith(".md") && !seen.has(file))
      out.push(`${skill}/${file}: unreachable reference; link it from SKILL.md`);
}
function checkPackages(repo) {
  const out = [];
  const generated = generatedFiles(repo);
  for (const s of repo.skills) {
    const dir = join4(repo.root, s.path);
    const { files, symlinks } = inventory(dir);
    for (const l of symlinks)
      out.push(`${s.path}/${l}: is a symlink; skilletor installs no symlinks`);
    const owned = (rel) => generated.has(`${s.path}/${rel}`);
    for (const file of manifestFiles(dir)) {
      let listing;
      try {
        listing = readListing(dir, file);
      } catch (e) {
        continue;
      }
      for (const p of verify(dir, listing, files, owned))
        out.push(`${s.path}/${file}: ${p}`);
    }
    checkContent(dir, s.path, files, out);
    checkLinks(dir, s.path, files, out);
    checkReferenceReachability(dir, s.path, files, out);
  }
  return out;
}
function rehash(repo, names, all, dryRun) {
  const problems = [];
  const known = new Map(repo.skills.map((s) => [s.path, s]));
  const skills = new Set(names);
  for (const n of skills) {
    if (!known.has(n))
      problems.push(`no skill '${n}'; skills are named <group>/<skill>`);
    else if (!manifestFiles(join4(repo.root, n)).length)
      problems.push(`${n}: has no ${MANIFEST} or ${SUMS}`);
  }
  if (all) {
    for (const s of repo.skills)
      if (manifestFiles(join4(repo.root, s.path)).length)
        skills.add(s.path);
  }
  if (problems.length)
    return { changes: [], problems };
  const generated = generatedFiles(repo);
  const writes = new Map;
  for (const skill of skills) {
    const dir = join4(repo.root, skill);
    const { files } = inventory(dir);
    const owned = (rel) => generated.has(`${skill}/${rel}`);
    for (const file of manifestFiles(dir)) {
      const rel = `${skill}/${file}`;
      try {
        const listing = readListing(dir, file);
        const text = slurp(join4(dir, file));
        const own = [...listing.faults, ...[...listing.entries.keys()].filter((p) => !safe(p)).map((p) => `'${p}' is outside the skill or not a plain relative path`)];
        if (own.length) {
          problems.push(...own.map((p) => `${rel}: ${p}`));
          continue;
        }
        let next = text;
        const set = (path, content) => {
          const out = file === MANIFEST ? setManifestHash(next, path, sha256(content), content.length) : setSums(next, path, sha256(content));
          if (out !== undefined)
            next = out;
        };
        const unset = (path) => {
          const out = file === MANIFEST ? removeManifestEntry(next, path) : removeSums(next, path);
          if (out !== undefined)
            next = out;
        };
        for (const path of listing.entries.keys())
          if (!owned(path) && !existsSync3(join4(dir, path)))
            unset(path);
        for (const path of files) {
          if (owned(path) || NOT_COVERED.has(path) || listing.excluded.has(path) && !listing.entries.has(path))
            continue;
          set(path, readFileSync2(join4(dir, path)));
        }
        if (next !== text)
          writes.set(rel, next);
      } catch (e) {
        problems.push(`${rel}: ${e.message}`);
      }
    }
  }
  if (problems.length)
    return { changes: [], problems };
  if (!dryRun)
    for (const [rel, text] of writes)
      writeFileSync3(join4(repo.root, rel), text);
  return { changes: [...writes.keys()].map((rel) => `${dryRun ? "would update" : "update"} ${rel}`), problems: [] };
}

// ts/storytold.ts
import { existsSync as existsSync4, lstatSync as lstatSync2, readdirSync as readdirSync4, readFileSync as readFileSync3 } from "fs";
import { dirname as dirname2, extname as extname2, join as join5, relative, resolve as resolve2, sep as sep2 } from "path";
var GROUP = "storytold-craft";
var REQUIRED = [
  "SKILL.md",
  "README.md",
  "VALIDATION.md",
  "LICENSE.md",
  "MANIFEST.json",
  "references/sources.md",
  "assets/runtime-profile.json",
  "assets/sources.json",
  "tests/evaluation-cases.json"
];
var BINARY_SUFFIXES = new Set([".ttf", ".otf", ".woff", ".woff2", ".ttc", ".exe", ".dll", ".so", ".dylib"]);
var SCHEME2 = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isFile(path) {
  try {
    return lstatSync2(path).isFile();
  } catch {
    return false;
  }
}
function isWithin(path, root) {
  return path === root || path.startsWith(root + sep2);
}
function rel(root, path) {
  return relative(root, path).split(sep2).join("/");
}
function json(path) {
  try {
    return JSON.parse(readFileSync3(path, "utf8"));
  } catch {
    return;
  }
}
function wordCount(text) {
  const words = text.trim().split(/\s+/);
  return words[0] ? words.length : 0;
}
function sourceIds(value, label, out) {
  if (!isRecord(value) || !Array.isArray(value.sources)) {
    out.push(`${label}: sources ledger has no sources array`);
    return new Set;
  }
  const ids = new Set;
  for (const source of value.sources) {
    if (!isRecord(source) || !("id" in source)) {
      out.push(`${label}: source ledger entry has no id`);
      continue;
    }
    ids.add(source.id);
  }
  return ids;
}
function checkProfile(skill, dir, out) {
  const label = `${GROUP}/${skill}`;
  const profile = json(join5(dir, "assets/runtime-profile.json"));
  const sources = json(join5(dir, "assets/sources.json"));
  if (profile === undefined || sources === undefined)
    return;
  const ids = sourceIds(sources, label, out);
  if (!isRecord(profile)) {
    out.push(`${label}: runtime profile is not a JSON object`);
    return;
  }
  if (!Array.isArray(profile.source_ids)) {
    out.push(`${label}: runtime profile has no source_ids array`);
  } else {
    for (const id of profile.source_ids) {
      if (!ids.has(id))
        out.push(`${label}: runtime profile references unknown source '${String(id)}'`);
    }
  }
  if (!profile.operator_cli_verified)
    return;
  const recipePath = join5(dir, "assets/cli-example.json");
  if (!isFile(recipePath)) {
    out.push(`${label}: missing assets/cli-example.json for an operator-verified CLI`);
    return;
  }
  const recipe = json(recipePath);
  if (!isRecord(recipe)) {
    out.push(`${label}: cli example is not a JSON object`);
    return;
  }
  if (!Array.isArray(recipe.steps) || !recipe.steps.length) {
    out.push(`${label}: cli example has no steps`);
  } else {
    recipe.steps.forEach((step, i) => {
      if (!isRecord(step) || !Array.isArray(step.argv) || !step.argv.length || step.argv.some((arg) => typeof arg !== "string")) {
        out.push(`${label}: cli example step ${i + 1} has no non-empty string argv`);
      }
    });
  }
  if (!Array.isArray(recipe.source_ids)) {
    out.push(`${label}: cli example has no source_ids array`);
  } else {
    for (const id of recipe.source_ids) {
      if (!ids.has(id))
        out.push(`${label}: cli example references unknown source '${String(id)}'`);
    }
  }
}
function checkEvaluations(skill, dir, out) {
  const label = `${GROUP}/${skill}`;
  const cases = json(join5(dir, "tests/evaluation-cases.json"));
  if (!isRecord(cases))
    return;
  if (cases.status !== "not_run_with_real_agent")
    out.push(`${label}: evaluation status must be 'not_run_with_real_agent'`);
  if (!Array.isArray(cases.cases)) {
    out.push(`${label}: evaluation cases has no cases array`);
    return;
  }
  const seen = new Set;
  for (const [index, testCase] of cases.cases.entries()) {
    if (!isRecord(testCase)) {
      out.push(`${label}: evaluation case is not a JSON object`);
      continue;
    }
    if (!("id" in testCase)) {
      out.push(`${label}: evaluation case ${index + 1} has no id`);
      continue;
    }
    const id = testCase.id;
    if (seen.has(id))
      out.push(`${label}: duplicate evaluation case '${String(id)}'`);
    seen.add(id);
    for (const key of ["prompt", "must_demonstrate", "must_not"]) {
      if (!testCase[key])
        out.push(`${label}: evaluation case '${String(id)}' has an empty ${key}`);
    }
  }
}
function checkSkill(root, skill, out) {
  const dir = join5(root, GROUP, skill);
  const label = `${GROUP}/${skill}`;
  for (const file of REQUIRED)
    if (!isFile(join5(dir, file)))
      out.push(`${label}: missing ${file}`);
  const skillFile = join5(dir, "SKILL.md");
  if (isFile(skillFile)) {
    const text = slurp(skillFile);
    const block = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
    const frontmatter = block && /^name: ([a-z0-9-]+)\r?\ndescription: ([^\r\n]+)(?:\r?\n|$)/.exec(block[1]);
    if (!frontmatter)
      out.push(`${label}/SKILL.md: frontmatter must begin with name and description`);
    else {
      if (frontmatter[1] !== skill)
        out.push(`${label}/SKILL.md: frontmatter name '${frontmatter[1]}' does not match the directory`);
      try {
        const description = JSON.parse(frontmatter[2]);
        if (typeof description !== "string" || !description.trim())
          throw new Error("empty");
      } catch {
        out.push(`${label}/SKILL.md: frontmatter description must be a non-empty JSON string`);
      }
    }
    const words = wordCount(text);
    if (words > 650)
      out.push(`${label}/SKILL.md: ${words} words exceeds 650-word ceiling`);
  }
  const references = join5(dir, "references");
  if (existsSync4(references)) {
    for (const entry of readdirSync4(references).sort()) {
      if (!entry.endsWith(".md") || entry === "scripts.md")
        continue;
      const file = join5(references, entry);
      if (isFile(file) && !slurp(file).includes("**Read when:**"))
        out.push(`${label}/references/${entry}: no Read when routing`);
    }
  }
  checkProfile(skill, dir, out);
  checkEvaluations(skill, dir, out);
}
function ownerOf(path, root, skills) {
  return skills.find((skill) => isWithin(path, join5(root, skill)));
}
function checkMarkdown(root, file, skills, out) {
  const text = slurp(file).replace(/```[\s\S]*?```/g, "");
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const raw = match[1];
    if (SCHEME2.test(raw))
      continue;
    const target = raw.split("#", 1)[0];
    if (!target)
      continue;
    const resolved = resolve2(dirname2(file), target);
    const label = `${GROUP}/${rel(root, file)}`;
    const allowedSharedAsset = file === join5(root, "README.md") && isWithin(resolved, join5(dirname2(root), "assets")) && existsSync4(resolved);
    if (!isWithin(resolved, root) && !allowedSharedAsset) {
      out.push(`${label}: local link escapes collection: ${raw}`);
      continue;
    }
    if (!existsSync4(resolved))
      out.push(`${label}: broken local link: ${raw}`);
    const owner = ownerOf(file, root, skills);
    if (owner && !isWithin(resolved, join5(root, owner)))
      out.push(`${label}: cross-skill dependency: ${raw}`);
  }
}
function walk(root, dir, skills, out) {
  for (const entry of readdirSync4(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = join5(dir, entry.name);
    const label = `${GROUP}/${rel(root, file)}`;
    if (entry.isSymbolicLink()) {
      out.push(`${label}: symlink not allowed`);
      continue;
    }
    if (entry.isDirectory()) {
      walk(root, file, skills, out);
      continue;
    }
    if (!entry.isFile())
      continue;
    const extension = extname2(entry.name).toLowerCase();
    if (BINARY_SUFFIXES.has(extension))
      out.push(`${label}: font or application binary must not be bundled`);
    const inSkill = ownerOf(file, root, skills) !== undefined;
    if (extension === ".json" && !inSkill && json(file) === undefined)
      out.push(`${label}: not valid JSON`);
    if (extension === ".jsonl") {
      const lines = readFileSync3(file, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (line.trim() && !line.trimStart().startsWith("#") && jsonText(line) === undefined)
          out.push(`${label}: line ${i + 1} is not valid JSON`);
      });
    }
    if (extension === ".md")
      checkMarkdown(root, file, skills, out);
  }
}
function jsonText(text) {
  try {
    return JSON.parse(text);
  } catch {
    return;
  }
}
function countManifests(dir) {
  let count = 0;
  for (const entry of readdirSync4(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink())
      continue;
    const path = join5(dir, entry.name);
    if (entry.isDirectory())
      count += countManifests(path);
    else if (entry.isFile() && entry.name === "MANIFEST.json")
      count++;
  }
  return count;
}
function checkStorytoldCollection(repo) {
  if (!repo.groups.includes(GROUP))
    return [];
  const root = join5(repo.root, GROUP);
  const skills = readdirSync4(root).filter((entry) => entry.startsWith("storytold-")).filter((entry) => {
    try {
      return lstatSync2(join5(root, entry)).isDirectory();
    } catch {
      return false;
    }
  }).sort();
  const out = [];
  if (skills.length !== 16)
    out.push(`${GROUP}: expected 16 skill directories, found ${skills.length}`);
  const manifests = countManifests(root);
  if (manifests !== 16)
    out.push(`${GROUP}: expected 16 independent skill manifests, found ${manifests}`);
  for (const skill of skills)
    checkSkill(repo.root, skill, out);
  walk(root, root, skills, out);
  return out;
}

// ts/check.ts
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
    if (!existsSync5(join6(repo.root, entry, "SKILL.md")))
      out.push(`${m.file}: lists '${entry}', which has no SKILL.md`);
  }
}
function check(repo) {
  const out = [];
  const root = slurp(join6(repo.root, "README.md"));
  const everyFile = join6(repo.root, SKILLS_DOC);
  const every = existsSync5(everyFile) ? slurp(everyFile) : "";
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
    const groupReadme = slurp(join6(repo.root, group, "README.md"));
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
    const changes = existsSync5(join6(repo.root, "Changes")) ? slurp(join6(repo.root, "Changes")) : "";
    const top = /^(\d+\.\d+\.\d+)[ \t]/m.exec(changes)?.[1];
    if (top !== undefined && top !== v)
      out.push(`Changes: latest release is ${top}, ${repo.codex.file} says ${v}`);
  }
  out.push(...checkScripts(repo));
  out.push(...checkStorytoldCollection(repo));
  out.push(...checkPackages(repo));
  return { problems: out, skills: repo.skills.length, groups: repo.groups.length };
}

// ts/consumers.ts
import { spawnSync as spawnSync2 } from "child_process";
import { existsSync as existsSync6, readdirSync as readdirSync5, statSync as statSync2 } from "fs";
import { join as join7 } from "path";
var SOURCE_URL = /github\.com[/:]Getty\/skills(?:\.git)?\/?$/i;
function git(dir, ...args) {
  const r = spawnSync2("git", ["-C", dir, ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout : undefined;
}
function configText(dir, origin) {
  if (!origin) {
    const file = join7(dir, ".claude/skilletor.json");
    return existsSync6(file) ? slurp(file) : undefined;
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
  const dir = join7(repo.root, "rules");
  return existsSync6(dir) ? readdirSync5(dir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)) : [];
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
  for (const name of readdirSync5(devDir).sort()) {
    const dir = join7(devDir, name);
    if (dir === repo.root || !existsSync6(join7(dir, ".git")))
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

// ts/launcher-pin.ts
import { readFileSync as readFileSync4 } from "fs";
import { join as join8 } from "path";
var PIN = /^# >>> getty-bun pin: generated, do not edit >>>\r?\n# version ([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)\r?$/m;
function compareLauncherPin(packagePin, installer) {
  const latest = PIN.exec(installer)?.[1];
  if (latest === undefined)
    return "::warning::could not read a Bun pin from the downloaded agent-bun-runtime installer";
  if (latest === packagePin)
    return `latest launcher Bun pin ${latest} matches package.json`;
  return `::warning::latest agent-bun-runtime launcher pins Bun ${latest}, but package.json pins ${packagePin}`;
}
function checkLauncherPin(root, installerPath) {
  let packagePin;
  try {
    packagePin = JSON.parse(readFileSync4(join8(root, "package.json"), "utf8"))?.gettyBun?.bunVersion;
  } catch {
    return "::warning::could not read gettyBun.bunVersion from package.json";
  }
  if (typeof packagePin !== "string")
    return "::warning::could not read gettyBun.bunVersion from package.json";
  try {
    return compareLauncherPin(packagePin, readFileSync4(installerPath, "utf8"));
  } catch {
    return "::warning::could not read the downloaded agent-bun-runtime installer";
  }
}

// ts/skills.ts
var USAGE = `usage: skills <command> [options]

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
  const root = resolve3(String(flags.get("--root") ?? join9(import.meta.dir, "..")));
  const dev = resolve3(String(flags.get("--dev") ?? process.env.SKILLS_DEV_DIR ?? join9(homedir(), "dev")));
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
    case "check-launcher-pin": {
      if (args.length !== 1)
        throw new Usage("check-launcher-pin needs the downloaded installer file");
      out(checkLauncherPin(root, args[0]));
      return 0;
    }
    case "build-scripts": {
      const dry = flags.has("--dry-run");
      const r = buildScripts(repo, dry);
      for (const p of r.problems)
        out(p);
      if (r.problems.length)
        return 1;
      for (const c of r.changes)
        out(c);
      if (!r.changes.length)
        out("nothing to change: every script copy and manifest hash is current");
      return 0;
    }
    case "rehash": {
      if (!args.length && !flags.has("--all"))
        throw new Usage("rehash needs <group>/<skill> or --all");
      const r = rehash(repo, args, flags.has("--all"), flags.has("--dry-run"));
      for (const p of r.problems)
        out(p);
      if (r.problems.length)
        return 1;
      for (const c of r.changes)
        out(c);
      if (!r.changes.length)
        out("nothing to change: every hash in the manifests is current");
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
