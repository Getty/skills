// The script port's build: every script is one source, script-src/<name>.ts, bundled with the pinned
// Bun into <group>/<skill>/scripts/<name>.js of each skill that script-src/scripts.json maps it to.
// `skills build-scripts` writes the copies and their manifest hashes; `skills check` compares them.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

export interface Plan {
  targets: Target[];
  problems: string[];
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** The mapping, validated against the skills and the sources that exist. A missing file is a problem: it must
 *  never read as "nothing is mapped", or build-scripts would remove every generated copy as an orphan. */
export function plan(repo: Repo): Plan {
  const problems: string[] = [];
  const targets: Target[] = [];
  const file = join(repo.root, MAPPING);
  if (!existsSync(file)) return { targets, problems: [`${MAPPING}: missing; an empty mapping is {"scripts": {}}`] };
  let data: unknown;
  try {
    data = JSON.parse(slurp(file));
  } catch (e) {
    return { targets, problems: [`${MAPPING}: not valid JSON (${(e as Error).message})`] };
  }
  const scripts = (data as { scripts?: unknown } | null)?.scripts;
  if (scripts === null || typeof scripts !== "object" || Array.isArray(scripts)) {
    return { targets, problems: [`${MAPPING}: no "scripts" object`] };
  }
  const known = new Set(repo.skills.map((s) => s.path));
  for (const [name, entry] of Object.entries(scripts as Record<string, unknown>)) {
    const skills = (entry as { skills?: unknown } | null)?.skills;
    if (!NAME.test(name)) {
      problems.push(`${MAPPING}: '${name}' is not a script name (letters, digits, - and _)`);
      continue;
    }
    if (!Array.isArray(skills) || !skills.length || !skills.every((s) => typeof s === "string")) {
      problems.push(`${MAPPING}: '${name}' needs "skills": a list of "<group>/<skill>"`);
      continue;
    }
    if (!existsSync(join(repo.root, SRC_DIR, `${name}.ts`))) problems.push(`${MAPPING}: '${name}' has no source ${SRC_DIR}/${name}.ts`);
    for (const skill of new Set(skills as string[])) {
      if (!known.has(skill)) problems.push(`${MAPPING}: '${name}' targets '${skill}', which is no skill`);
      else targets.push({ name, skill, file: `${skill}/scripts/${name}.js` });
    }
  }
  return { targets, problems };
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
  const { targets } = plan(repo);
  return new Set([...targets.map((t) => t.file), ...orphans(repo, targets).map((o) => o.file)]);
}

/**
 * Everything is decided before anything is written: the mapping, the pin, every bundle, and every
 * manifest the build touches (read and parsed). One failure and nothing changes on disk.
 */
export function buildScripts(repo: Repo, dryRun: boolean): Built {
  const { targets, problems } = plan(repo);
  if (problems.length) return { changes: [], problems };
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
  for (const o of orphans(repo, targets)) {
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
    for (const rel of removals) rmSync(join(repo.root, rel));
  }
  return { changes, problems: [] };
}

export function checkScripts(repo: Repo): string[] {
  const { targets, problems } = plan(repo);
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
  for (const skill of new Set(targets.map((t) => t.skill))) {
    const block = frontmatter(slurp(join(repo.root, skill, "SKILL.md")));
    if (!block || !frontValue(block, "compatibility")) out.push(`${skill}/SKILL.md: has generated scripts but no compatibility field in the frontmatter`);
  }
  return out;
}
