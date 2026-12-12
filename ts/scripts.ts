// The script port's build: every script is one source, script-src/<name>.ts, bundled with the pinned
// Bun into <group>/<skill>/scripts/<name>.js of each skill that script-src/scripts.json maps it to.
// `skills build-scripts` writes the copies and their manifest hashes; `skills check` compares them.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { frontmatter, frontValue, type Repo, slurp } from "./model.js";

export const SRC_DIR = "script-src";
export const MAPPING = `${SRC_DIR}/scripts.json`;

/** What a generated script says in its second line (the first stays Bun's `// @bun` pragma). */
const GENERATED = /^\/\/ Generated from script-src\/([^ ]+)\.ts by bin\/skills build-scripts /;

export interface Target {
  name: string;
  /** "<group>/<skill>" */
  skill: string;
  /** repo-relative path of the copy, "<group>/<skill>/scripts/<name>.js" */
  file: string;
}

/** A script that stays in its own language: it is not built, only listed on the page. */
export interface External {
  /** "scripts/<file>" inside the skill */
  path: string;
  summary: string;
  requires: string;
}

export interface Own {
  name: string;
  summary: string;
  /** the argument part of the command line, shown in place of "[args…]" */
  usage?: string | undefined;
}

export interface Used extends Own {
  /** the name of the core skill that carries the script, found beside this skill */
  core: string;
}

/** What one skill's references/scripts.md says. */
export interface PageData {
  skill: string;
  own: Own[];
  used: Used[];
  external: External[];
}

export interface Plan {
  targets: Target[];
  pages: PageData[];
  problems: string[];
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const KEYS = new Set(["skills", "summary", "usage", "usedBy"]);
const RUNNERS: Record<string, string> = { ".py": "python3", ".pl": "perl", ".sh": "bash" };
const oneLine = (v: unknown): v is string => typeof v === "string" && v.trim() !== "" && !/[\r\n]/.test(v);

/** The mapping, validated against the skills and the sources that exist. A missing file is a problem: it must
 *  never read as "nothing is mapped", or build-scripts would remove every generated copy as an orphan. */
export function plan(repo: Repo): Plan {
  const problems: string[] = [];
  const targets: Target[] = [];
  const pages = new Map<string, PageData>();
  const page = (skill: string): PageData => {
    let p = pages.get(skill);
    if (!p) pages.set(skill, (p = { skill, own: [], used: [], external: [] }));
    return p;
  };
  const stop = (...p: string[]): Plan => ({ targets, pages: [], problems: p });
  const file = join(repo.root, MAPPING);
  if (!existsSync(file)) return stop(`${MAPPING}: missing; an empty mapping is {"scripts": {}}`);
  let data: unknown;
  try {
    data = JSON.parse(slurp(file));
  } catch (e) {
    return stop(`${MAPPING}: not valid JSON (${(e as Error).message})`);
  }
  const top = data as { scripts?: unknown; external?: unknown } | null;
  const scripts = top?.scripts;
  if (scripts === null || typeof scripts !== "object" || Array.isArray(scripts)) return stop(`${MAPPING}: no "scripts" object`);
  for (const k of Object.keys(top as object)) if (k !== "scripts" && k !== "external") problems.push(`${MAPPING}: unknown key '${k}'`);
  const known = new Set(repo.skills.map((s) => s.path));
  for (const [name, entry] of Object.entries(scripts as Record<string, unknown>)) {
    const e = (entry !== null && typeof entry === "object" && !Array.isArray(entry) ? entry : {}) as { skills?: unknown; summary?: unknown; usage?: unknown; usedBy?: unknown };
    const skills = e.skills;
    if (!NAME.test(name)) {
      problems.push(`${MAPPING}: '${name}' is not a script name (letters, digits, - and _)`);
      continue;
    }
    if (!Array.isArray(skills) || !skills.length || !skills.every((s) => typeof s === "string")) {
      problems.push(`${MAPPING}: '${name}' needs "skills": a list of "<group>/<skill>"`);
      continue;
    }
    for (const k of Object.keys(e)) if (!KEYS.has(k)) problems.push(`${MAPPING}: '${name}' has an unknown key '${k}'`);
    if (!existsSync(join(repo.root, SRC_DIR, `${name}.ts`))) problems.push(`${MAPPING}: '${name}' has no source ${SRC_DIR}/${name}.ts`);
    if (!oneLine(e.summary)) problems.push(`${MAPPING}: '${name}' needs "summary": one line`);
    const summary = typeof e.summary === "string" ? e.summary.trim() : "";
    if (e.usage !== undefined && !oneLine(e.usage)) problems.push(`${MAPPING}: '${name}' needs "usage" as one line, the argument part (or none)`);
    const usage = oneLine(e.usage) ? e.usage.trim() : undefined;
    const own = [...new Set(skills as string[])];
    for (const skill of own) {
      if (!known.has(skill)) problems.push(`${MAPPING}: '${name}' targets '${skill}', which is no skill`);
      else {
        targets.push({ name, skill, file: `${skill}/scripts/${name}.js` });
        page(skill).own.push({ name, summary, usage });
      }
    }
    if (e.usedBy !== undefined) {
      const by = e.usedBy;
      if (!Array.isArray(by) || !by.length || !by.every((s) => typeof s === "string")) problems.push(`${MAPPING}: '${name}' needs "usedBy" as a list of "<group>/<skill>"`);
      else if (own.length !== 1) problems.push(`${MAPPING}: '${name}' has "usedBy" but ${own.length} target skills; usedBy needs exactly one, the core skill`);
      else {
        for (const u of new Set(by as string[])) {
          if (!known.has(u)) problems.push(`${MAPPING}: '${name}' is used by '${u}', which is no skill`);
          else if (own.includes(u)) problems.push(`${MAPPING}: '${name}' is used by '${u}', which is also a target`);
          else if (u.split("/")[0] !== (own[0] as string).split("/")[0]) problems.push(`${MAPPING}: '${name}' is used by '${u}', which is not in the group of its core skill '${own[0]}'`);
          else page(u).used.push({ name, summary, usage, core: (own[0] as string).split("/").pop() as string });
        }
      }
    }
  }
  const external = top?.external;
  if (external !== undefined) {
    if (external === null || typeof external !== "object" || Array.isArray(external)) problems.push(`${MAPPING}: "external" must be an object of "<group>/<skill>": [...]`);
    else {
      for (const [skill, list] of Object.entries(external as Record<string, unknown>)) {
        if (!known.has(skill)) {
          problems.push(`${MAPPING}: external names '${skill}', which is no skill`);
          continue;
        }
        if (!Array.isArray(list) || !list.length) {
          problems.push(`${MAPPING}: external '${skill}' needs a list of {"path", "summary", "requires"}`);
          continue;
        }
        for (const item of list as unknown[]) {
          const x = (item !== null && typeof item === "object" && !Array.isArray(item) ? item : {}) as { path?: unknown; summary?: unknown; requires?: unknown };
          const at = typeof x.path === "string" ? x.path : "";
          const who = `${MAPPING}: external '${skill}' ${at ? `'${at}'` : "entry"}`;
          const bad = Object.keys(x).filter((k) => k !== "path" && k !== "summary" && k !== "requires");
          if (bad.length) problems.push(`${who} has an unknown key '${bad[0]}'`);
          if (!/^scripts\/[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(at) || at.split("/").includes("..")) problems.push(`${who} needs "path": scripts/<file> inside the skill`);
          else if (!existsSync(join(repo.root, skill, at))) problems.push(`${who}: no such file`);
          else if (!RUNNERS[extname(at)]) problems.push(`${who}: no command known for '${extname(at) || at}' (${Object.keys(RUNNERS).join(", ")})`);
          if (!oneLine(x.summary)) problems.push(`${who} needs "summary": one line`);
          if (!oneLine(x.requires)) problems.push(`${who} needs "requires": one line, what must be installed`);
          if (at && oneLine(x.summary) && oneLine(x.requires)) page(skill).external.push({ path: at, summary: x.summary.trim(), requires: x.requires.trim() });
        }
      }
    }
  }
  const by = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  for (const p of pages.values()) {
    p.own.sort((a, b) => by(a.name, b.name));
    p.used.sort((a, b) => by(a.core, b.core) || by(a.name, b.name));
    p.external.sort((a, b) => by(a.path, b.path));
  }
  return { targets, pages: [...pages.values()].sort((a, b) => by(a.skill, b.skill)), problems };
}

/** The Bun version package.json pins (`gettyBun.bunVersion`). */
export function pinnedBun(repo: Repo): string {
  const file = join(repo.root, "package.json");
  if (!existsSync(file)) throw new Error("no package.json, so no pinned Bun (gettyBun.bunVersion)");
  const v = (JSON.parse(slurp(file)) as { gettyBun?: { bunVersion?: unknown } }).gettyBun?.bunVersion;
  if (typeof v !== "string" || !v) throw new Error("package.json has no gettyBun.bunVersion");
  return v;
}

const DROPPED = ["BUN_OPTIONS", "BUN_INSPECT_PRELOAD", "BUN_INSPECT", "BUN_INSPECT_CONNECT_TO", "NODE_PATH", "NODE_COMPILE_CACHE", "BUN_INTERNAL_WEBVIEW_HOST"];

/** One bundle, with the generated-from header after the `// @bun` pragma. Bun runs from the repo root on a
 *  relative path, so the `// script-src/...` comments Bun writes carry no absolute path. */
export function bundle(repo: Repo, name: string, pin: string): string {
  const dir = mkdtempSync(join(tmpdir(), "skills-bun-"));
  try {
    const empty = join(dir, "bunfig.toml");
    writeFileSync(empty, "");
    const env = { ...process.env };
    for (const k of DROPPED) delete env[k];
    const r = spawnSync(process.execPath, ["--no-install", `--config=${empty}`, "--no-env-file", "build", `${SRC_DIR}/${name}.ts`, "--target=bun"], {
      cwd: repo.root,
      env,
      encoding: "utf8",
      windowsHide: true,
      maxBuffer: 256 * 1024 * 1024,
    });
    if (r.status !== 0) throw new Error(`bun build ${SRC_DIR}/${name}.ts failed: ${(r.stderr || r.stdout || String(r.error)).trim()}`);
    const text = r.stdout;
    const nl = text.indexOf("\n");
    if (!text.startsWith("// @bun\n")) throw new Error(`bun build ${SRC_DIR}/${name}.ts: output does not start with the // @bun pragma`);
    const header = `// Generated from ${SRC_DIR}/${name}.ts by bin/skills build-scripts (Bun ${pin}). Do not edit here; edit the source and rebuild.`;
    return `${text.slice(0, nl + 1)}${header}\n${text.slice(nl + 1)}`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const sha256 = (text: string | Uint8Array): string => createHash("sha256").update(text).digest("hex");

/** Where a path goes among sorted paths: before the first one that sorts after it. */
function slot(paths: string[], path: string): number {
  const i = paths.findIndex((p) => p > path);
  return i < 0 ? paths.length : i;
}

interface Entry {
  path?: string;
  sha256?: string;
  bytes?: number;
  [k: string]: unknown;
}

/**
 * MANIFEST.json with the hash of `rel` set, or undefined when it already says so. The shapes that exist:
 * `files` as a map path -> hash, a map path -> {bytes, sha256}, or an array of {path, sha256, bytes}.
 * A new entry copies the key order of the first one and lands in path order. Throws on any other shape.
 */
export function setManifestHash(text: string, rel: string, hash: string, bytes: number): string | undefined {
  const data = JSON.parse(text) as { files?: unknown };
  const files = data.files;
  if (files === null || typeof files !== "object") throw new Error('no "files" list or map');
  if (Array.isArray(files)) {
    const entries = files as Entry[];
    const at = entries.findIndex((e) => e.path === rel);
    if (at >= 0) {
      const e = entries[at] as Entry;
      if (e.sha256 === hash && (!("bytes" in e) || e.bytes === bytes)) return undefined;
      e.sha256 = hash;
      if ("bytes" in e) e.bytes = bytes;
    } else {
      const first = entries[0];
      const e: Entry = {};
      for (const k of first ? Object.keys(first) : ["path", "sha256", "bytes"]) e[k] = k === "path" ? rel : k === "sha256" ? hash : k === "bytes" ? bytes : undefined;
      for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
      entries.splice(slot(entries.map((x) => String(x.path)), rel), 0, e);
    }
  } else {
    const map = files as Record<string, string | Entry>;
    const cur = map[rel];
    const objects = Object.values(map).some((v) => typeof v === "object" && v !== null);
    if (typeof cur === "string" ? cur === hash : cur !== undefined && cur.sha256 === hash && (!("bytes" in cur) || cur.bytes === bytes)) return undefined;
    const value: string | Entry = objects ? (cur !== undefined && typeof cur === "object" ? { ...cur, sha256: hash, ..."bytes" in cur ? { bytes } : {} } : { bytes, sha256: hash }) : hash;
    if (cur !== undefined) map[rel] = value;
    else {
      const keys = Object.keys(map);
      const at = slot(keys, rel);
      const next: Record<string, string | Entry> = {};
      keys.slice(0, at).forEach((k) => (next[k] = map[k] as string | Entry));
      next[rel] = value;
      keys.slice(at).forEach((k) => (next[k] = map[k] as string | Entry));
      data.files = next;
    }
  }
  return JSON.stringify(data, null, 2) + "\n";
}

/** SHA256SUMS ("<hash>  <path>" lines) with the hash of `rel` set, undefined when it already says so. */
export function setSums(text: string, rel: string, hash: string): string | undefined {
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  const pathOf = (l: string) => /^[0-9a-fA-F]+[ \t]+\*?(.*)$/.exec(l)?.[1] ?? "";
  const at = lines.findIndex((l) => pathOf(l) === rel);
  if (at >= 0) {
    // keep the separator of the line, a `*` binary marker included
    const line = `${hash}${/^[0-9a-fA-F]+([ \t]+\*?)/.exec(lines[at] as string)?.[1] ?? "  "}${rel}`;
    if (lines[at] === line) return undefined;
    lines[at] = line;
  } else lines.splice(slot(lines.map(pathOf), rel), 0, `${hash}  ${rel}`);
  return lines.join("\n") + "\n";
}

/** MANIFEST.json without the entry for `rel`, undefined when it has none. Same shapes as setManifestHash. */
export function removeManifestEntry(text: string, rel: string): string | undefined {
  const data = JSON.parse(text) as { files?: unknown };
  const files = data.files;
  if (files === null || typeof files !== "object") throw new Error('no "files" list or map');
  if (Array.isArray(files)) {
    const at = (files as Entry[]).findIndex((e) => e.path === rel);
    if (at < 0) return undefined;
    files.splice(at, 1);
  } else {
    if (!(rel in files)) return undefined;
    delete (files as Record<string, unknown>)[rel];
  }
  return JSON.stringify(data, null, 2) + "\n";
}

/** SHA256SUMS without the line for `rel`, undefined when it has none. */
export function removeSums(text: string, rel: string): string | undefined {
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  const keep = lines.filter((l) => (/^[0-9a-fA-F]+[ \t]+\*?(.*)$/.exec(l)?.[1] ?? "") !== rel);
  return keep.length === lines.length ? undefined : keep.join("\n") + (keep.length ? "\n" : "");
}

/** The manifests of one skill that carry file hashes, as [file name, setter]. */
function manifestsOf(repo: Repo, skill: string) {
  const out: { file: string; set: (text: string, rel: string, hash: string, bytes: number) => string | undefined; remove: (text: string, rel: string) => string | undefined }[] = [];
  if (existsSync(join(repo.root, skill, "MANIFEST.json"))) out.push({ file: "MANIFEST.json", set: setManifestHash, remove: removeManifestEntry });
  if (existsSync(join(repo.root, skill, "SHA256SUMS"))) out.push({ file: "SHA256SUMS", set: (t, r, h) => setSums(t, r, h), remove: removeSums });
  return out;
}

export const TEMPLATE = `${SRC_DIR}/scripts.md.tmpl`;
const PAGE = "references/scripts.md";
/** The first line of every generated page; a page without it is hand-written and never touched. */
const PAGE_MARK = /^<!-- Generated by bin\/skills build-scripts from script-src\/[^ ]+; do not edit\. -->$/;

/** The template with `{{name}}` filled and each `{{#name}}...{{/name}}` block kept only when `name` is not empty. */
export function fill(template: string, vars: Record<string, string>): string {
  // blocks first, innermost out, on the template alone: only the structure is read, never a filled-in value
  const block = /\{\{#(\w+)\}\}\n((?:(?!\{\{#)[\s\S])*?)\{\{\/\1\}\}\n/g;
  let text = template;
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(block, (_, k: string, body: string) => (vars[k] ? body : ""));
  }
  if (/\{\{[#/]\w*\}\}/.test(text)) throw new Error(`${TEMPLATE}: unbalanced block`);
  // one pass: a value is never scanned again
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    const v = vars[k];
    if (v === undefined) throw new Error(`${TEMPLATE}: unknown placeholder {{${k}}}`);
    return v;
  });
}

/** One page, LF, ending in one newline; lists are sorted by plan(). */
export function renderPage(template: string, p: PageData, bun: string): string {
  const list = (lines: string[]) => lines.join("\n");
  const out = fill(template, {
    skill: p.skill.split("/").pop() as string,
    bun,
    getty: p.own.length || p.used.length ? "x" : "",
    usedonly: p.used.length && !p.own.length ? "x" : "",
    own: list(p.own.map((o) => `- \`getty-bun scripts/${o.name}.js ${o.usage ?? "[args…]"}\`: ${o.summary}`)),
    used: list(p.used.map((u) => `- \`getty-bun ../${u.core}/scripts/${u.name}.js ${u.usage ?? "[args…]"}\`: ${u.summary} (skill \`${u.core}\`)`)),
    external: list(p.external.map((x) => `- \`${RUNNERS[extname(x.path)]} ${x.path} [args…]\`: ${x.summary}\n  Needs: ${x.requires}`)),
  });
  return out.replace(/\n+$/, "") + "\n";
}

interface PageFile {
  skill: string;
  /** repo-relative path */
  file: string;
  text: string;
  /** a file is there that is not generated */
  inTheWay: boolean;
}

/** A Markdown link to the page: inline `](references/scripts.md)` (anchor allowed) or a `[x]: references/scripts.md` definition. */
const PAGE_LINK = /\]\((?:\.\/)?references\/scripts\.md(?:#[^)\s]*)?(?:\s+"[^"]*")?\)|^ {0,3}\[[^\]]+\]:\s*<?(?:\.\/)?references\/scripts\.md(?:#\S*)?>?\s*$/m;

/** Markdown without fenced blocks and inline code spans: a link in code is no link. */
const withoutCode = (md: string): string => md.replace(/^ {0,3}(`{3,}|~{3,})[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm, "").replace(/(`+)[\s\S]*?\1/g, "");

const isPage = (path: string): boolean => existsSync(path) && PAGE_MARK.test(slurp(path).split("\n")[0] ?? "");

/** Every page the plan calls for, rendered, and the generated pages no plan calls for. */
function pagesOf(repo: Repo, pl: Plan): { pages: PageFile[]; orphans: Orphan[]; problems: string[] } {
  const problems: string[] = [];
  const pages: PageFile[] = [];
  if (pl.pages.length) {
    const tfile = join(repo.root, TEMPLATE);
    if (!existsSync(tfile)) problems.push(`${TEMPLATE}: missing; every skill with scripts gets its page from it`);
    else {
      for (const p of pl.pages) {
        const file = `${p.skill}/${PAGE}`;
        try {
          const abs = join(repo.root, file);
          pages.push({ skill: p.skill, file, text: renderPage(slurp(tfile), p, p.own.length || p.used.length ? pinnedBun(repo) : ""), inTheWay: existsSync(abs) && !isPage(abs) });
        } catch (e) {
          problems.push((e as Error).message);
          break;
        }
      }
    }
  }
  const planned = new Set(pl.pages.map((p) => p.skill));
  const orphans: Orphan[] = [];
  for (const s of repo.skills) {
    if (!planned.has(s.path) && isPage(join(repo.root, s.path, PAGE))) orphans.push({ skill: s.path, file: `${s.path}/${PAGE}`, from: "scripts.md" });
  }
  return { pages, orphans, problems };
}

/** Fresh bundle of every mapped script (one build each), or the reason one cannot be made. */
function fresh(repo: Repo, targets: Target[]): { built: Map<string, string>; problems: string[] } {
  const built = new Map<string, string>();
  const problems: string[] = [];
  // the pin matters only for what is mapped: an empty mapping needs no Bun, so no pin
  if (!targets.length) return { built, problems };
  let pin: string;
  try {
    pin = pinnedBun(repo);
  } catch (e) {
    return { built, problems: [`${(e as Error).message}`] };
  }
  if (process.versions.bun !== pin) return { built, problems: [`running Bun ${process.versions.bun ?? "(not Bun)"}, package.json pins ${pin}: bundles are built with the pinned Bun only`] };
  for (const name of new Set(targets.map((t) => t.name))) {
    try {
      built.set(name, bundle(repo, name, pin));
    } catch (e) {
      problems.push((e as Error).message);
    }
  }
  return { built, problems };
}

export interface Built {
  /** One line per file written or removed (or, in a dry run, that would be). */
  changes: string[];
  problems: string[];
}

interface Orphan {
  skill: string;
  /** repo-relative path of the copy */
  file: string;
  /** its source name, from the header */
  from: string;
}

/** Generated copies (by their header, never by name) that the mapping does not build into that skill. */
function orphans(repo: Repo, targets: Target[]): Orphan[] {
  const mapped = new Set(targets.map((t) => t.file));
  const out: Orphan[] = [];
  for (const s of repo.skills) {
    const dir = join(repo.root, s.path, "scripts");
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).sort()) {
      if (!f.endsWith(".js") || mapped.has(`${s.path}/scripts/${f}`)) continue;
      const m = GENERATED.exec(slurp(join(dir, f)).split("\n")[1] ?? "");
      if (m) out.push({ skill: s.path, file: `${s.path}/scripts/${f}`, from: m[1] as string });
    }
  }
  return out;
}

/** Repo-relative paths of the generated copies build-scripts owns: the ones it builds and the orphans it removes.
 *  The package check leaves their hashes and listing to it, so the two never report one fault twice. */
export function generatedFiles(repo: Repo): Set<string> {
  const pl = plan(repo);
  const { pages, orphans: pageOrphans } = pagesOf(repo, pl);
  return new Set([
    ...pl.targets.map((t) => t.file),
    ...orphans(repo, pl.targets).map((o) => o.file),
    ...pages.filter((p) => !p.inTheWay).map((p) => p.file),
    ...pageOrphans.map((o) => o.file),
  ]);
}

/**
 * Everything is decided before anything is written: the mapping, the pin, every bundle, and every
 * manifest the build touches (read and parsed). One failure and nothing changes on disk.
 */
export function buildScripts(repo: Repo, dryRun: boolean): Built {
  const pl = plan(repo);
  const { targets, problems } = pl;
  if (problems.length) return { changes: [], problems };
  const { pages, orphans: pageOrphans, problems: unpaged } = pagesOf(repo, pl);
  for (const p of pages) if (p.inTheWay) unpaged.push(`${p.file}: a hand-written file is in the way; move it aside, build-scripts never overwrites it`);
  if (unpaged.length) return { changes: [], problems: unpaged };
  const { built, problems: failed } = fresh(repo, targets);
  if (failed.length) return { changes: [], problems: failed };

  const writes = new Map<string, string>();
  const removals: string[] = [];
  const changes: string[] = [];
  const errors: string[] = [];
  const current = (rel: string) => writes.get(rel) ?? slurp(join(repo.root, rel));
  const edit = (rel: string, apply: (text: string) => string | undefined) => {
    try {
      const out = apply(current(rel));
      if (out !== undefined) writes.set(rel, out);
    } catch (e) {
      errors.push(`${rel}: ${(e as Error).message}`);
    }
  };
  const note = (what: string, rel: string) => changes.push(`${dryRun ? "would " : ""}${what} ${rel}`);

  for (const t of targets) {
    const text = built.get(t.name) as string;
    const file = join(repo.root, t.file);
    const had = existsSync(file);
    if (!had || slurp(file) !== text) {
      writes.set(t.file, text);
      note(had ? "update" : "write", t.file);
    }
    for (const m of manifestsOf(repo, t.skill)) {
      const rel = `${t.skill}/${m.file}`;
      const before = writes.has(rel);
      edit(rel, (x) => m.set(x, `scripts/${t.name}.js`, sha256(text), Buffer.byteLength(text)));
      if (!before && writes.has(rel)) note("update", rel);
    }
  }
  for (const p of pages) {
    const file = join(repo.root, p.file);
    const had = existsSync(file);
    if (!had || slurp(file) !== p.text) {
      writes.set(p.file, p.text);
      note(had ? "update" : "write", p.file);
    }
    for (const m of manifestsOf(repo, p.skill)) {
      const rel = `${p.skill}/${m.file}`;
      const before = writes.has(rel);
      edit(rel, (x) => m.set(x, PAGE, sha256(p.text), Buffer.byteLength(p.text)));
      if (!before && writes.has(rel)) note("update", rel);
    }
  }
  for (const o of [...orphans(repo, targets), ...pageOrphans]) {
    removals.push(o.file);
    note("remove", o.file);
    for (const m of manifestsOf(repo, o.skill)) {
      const rel = `${o.skill}/${m.file}`;
      const before = writes.has(rel);
      edit(rel, (x) => m.remove(x, o.file.slice(o.skill.length + 1)));
      if (!before && writes.has(rel)) note("update", rel);
    }
  }
  if (errors.length) return { changes: [], problems: errors };
  if (!dryRun) {
    for (const [rel, text] of writes) {
      mkdirSync(join(repo.root, rel, ".."), { recursive: true });
      writeFileSync(join(repo.root, rel), text);
    }
    for (const rel of removals) {
      rmSync(join(repo.root, rel));
      const dir = join(repo.root, rel, "..");
      if (!readdirSync(dir).length) rmdirSync(dir);
    }
  }
  return { changes, problems: [] };
}

export function checkScripts(repo: Repo): string[] {
  const pl = plan(repo);
  const { targets, problems } = pl;
  const out = [...problems];
  const names = new Set(targets.map((t) => t.name));

  // orphans: a generated header in a skill the mapping does not build that script into
  for (const o of orphans(repo, targets)) {
    out.push(`${o.file}: generated from ${SRC_DIR}/${o.from}.ts, which no mapping in ${MAPPING} builds into ${o.skill}`);
  }
  // sources nobody maps
  const srcDir = join(repo.root, SRC_DIR);
  if (existsSync(srcDir)) {
    for (const f of readdirSync(srcDir).sort()) {
      if (/\.ts$/.test(f) && !/\.(test|d)\.ts$/.test(f) && !names.has(f.slice(0, -3)) && !problems.length) out.push(`${SRC_DIR}/${f}: not in ${MAPPING}`);
    }
  }
  if (problems.length) return out;
  out.push(...checkPages(repo, pl));

  const { built, problems: failed } = fresh(repo, targets);
  out.push(...failed);
  for (const t of targets) {
    const want = built.get(t.name);
    const file = join(repo.root, t.file);
    if (!existsSync(file)) out.push(`${t.file}: missing; run bin/skills build-scripts`);
    else if (want !== undefined && slurp(file) !== want) out.push(`${t.file}: differs from a fresh build of ${SRC_DIR}/${t.name}.ts; run bin/skills build-scripts`);
    if (want !== undefined && existsSync(file)) {
      for (const m of manifestsOf(repo, t.skill)) {
        const rel = `${t.skill}/${m.file}`;
        let stale: boolean;
        try {
          stale = m.set(slurp(join(repo.root, rel)), `scripts/${t.name}.js`, sha256(want), Buffer.byteLength(want)) !== undefined;
        } catch (e) {
          out.push(`${rel}: ${(e as Error).message}`);
          continue;
        }
        if (stale) out.push(`${rel}: hash of scripts/${t.name}.js is not current; run bin/skills build-scripts`);
      }
    }
  }
  // a skill with generated scripts says what it needs
  const own = new Set(targets.map((t) => t.skill));
  const callers = pl.pages.filter((p) => p.used.length && !own.has(p.skill)).map((p) => p.skill);
  for (const skill of [...own, ...callers]) {
    const block = frontmatter(slurp(join(repo.root, skill, "SKILL.md")));
    if (!block || !frontValue(block, "compatibility")) out.push(`${skill}/SKILL.md: ${own.has(skill) ? "has generated scripts" : "calls a script from its core skill"} but no compatibility field in the frontmatter`);
  }
  return out;
}

/** The generated pages: current, not in the way of a hand-written file, no orphans, linked from SKILL.md. */
function checkPages(repo: Repo, pl: Plan): string[] {
  const out: string[] = [];
  const { pages, orphans: pageOrphans, problems } = pagesOf(repo, pl);
  out.push(...problems);
  for (const p of pages) {
    const abs = join(repo.root, p.file);
    if (p.inTheWay) out.push(`${p.file}: a hand-written file is in the way of the generated page; move it aside, then run bin/skills build-scripts`);
    else if (!existsSync(abs)) out.push(`${p.file}: missing; run bin/skills build-scripts`);
    else {
      if (slurp(abs) !== p.text) out.push(`${p.file}: differs from a fresh render of ${TEMPLATE}; run bin/skills build-scripts`);
      for (const m of manifestsOf(repo, p.skill)) {
        const rel = `${p.skill}/${m.file}`;
        try {
          if (m.set(slurp(join(repo.root, rel)), PAGE, sha256(p.text), Buffer.byteLength(p.text)) !== undefined) out.push(`${rel}: hash of ${PAGE} is not current; run bin/skills build-scripts`);
        } catch (e) {
          out.push(`${rel}: ${(e as Error).message}`);
        }
      }
    }
    if (!PAGE_LINK.test(withoutCode(slurp(join(repo.root, p.skill, "SKILL.md"))))) out.push(`${p.skill}/SKILL.md: has scripts but does not point to ${PAGE}`);
  }
  for (const o of pageOrphans) out.push(`${o.file}: generated page, but ${MAPPING} maps no script to ${o.skill}; run bin/skills build-scripts`);
  return out;
}
