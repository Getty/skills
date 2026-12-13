// The generic check for skill packages: what the self-checks shipped inside packages (validate_package.py,
// validate_bundle.py, verify.py, ...) verified, once, for every skill. `skills check` runs checkPackages;
// `skills rehash` brings the hashes of a package's own files in line after an intended edit.
//
// A skill with MANIFEST.json and/or SHA256SUMS is a package: each listed file must exist with the hash (and
// `bytes`, where the entry has it) given, and every file of the skill must be listed. Relative Markdown links
// are checked for every skill. Generated scripts (ts/scripts.ts) stay with build-scripts.
import { existsSync, lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve, sep } from "node:path";
import { type Repo, slurp } from "./model.js";
import { generatedFiles, removeManifestEntry, removeSums, setManifestHash, setSums, sha256 } from "./scripts.js";

const MANIFEST = "MANIFEST.json";
const SUMS = "SHA256SUMS";
/** Never part of a package's inventory: VCS data, bytecode caches, installed dependencies. */
const SKIPPED_DIRS = new Set(["__pycache__", ".git", ".pytest_cache", "node_modules"]);

interface Listed {
  sha256: string | undefined;
  bytes: number | undefined;
}

interface Listing {
  /** manifest file name, "MANIFEST.json" or "SHA256SUMS" */
  file: string;
  entries: Map<string, Listed>;
  /** paths the manifest says it does not cover (`excluded`) */
  excluded: Set<string>;
  /** paths listed more than once, and other faults of the listing itself */
  faults: string[];
}

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

/** A MANIFEST.json in any of the three shapes (see setManifestHash). Throws on JSON it cannot read. */
function parseManifest(text: string): Listing {
  const data = JSON.parse(text) as { files?: unknown; excluded?: unknown } | null;
  const files = data?.files;
  const out: Listing = { file: MANIFEST, entries: new Map(), excluded: new Set(), faults: [] };
  if (files === null || files === undefined || typeof files !== "object") {
    out.faults.push('no "files" list or map');
    return out;
  }
  if (Array.isArray(data?.excluded)) for (const x of data.excluded) if (typeof x === "string") out.excluded.add(x);
  const add = (path: string, sha: string | undefined, bytes: unknown) => {
    if (out.entries.has(path)) out.faults.push(`lists '${path}' twice`);
    out.entries.set(path, { sha256: sha, bytes: typeof bytes === "number" ? bytes : undefined });
  };
  if (Array.isArray(files)) {
    for (const e of files as Record<string, unknown>[]) {
      const path = str(e?.path);
      if (path === undefined) out.faults.push("an entry has no path");
      else add(path, str(e.sha256), e.bytes);
    }
  } else {
    for (const [path, v] of Object.entries(files)) {
      if (typeof v === "string") add(path, v, undefined);
      else add(path, str((v as Record<string, unknown> | null)?.sha256), (v as Record<string, unknown> | null)?.bytes);
    }
  }
  return out;
}

/** SHA256SUMS: "<hash>  <path>" lines (a `*` before the path marks binary mode). */
function parseSums(text: string): Listing {
  const out: Listing = { file: SUMS, entries: new Map(), excluded: new Set(), faults: [] };
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const m = /^([0-9a-fA-F]{64})[ \t]+\*?(.+)$/.exec(line);
    if (!m) out.faults.push(`line ${i + 1} is not '<sha256>  <path>'`);
    else {
      const path = m[2] as string;
      if (out.entries.has(path)) out.faults.push(`lists '${path}' twice`);
      out.entries.set(path, { sha256: m[1] as string, bytes: undefined });
    }
  });
  return out;
}

/** Every file of a skill, as paths relative to it (forward slashes), plus the symlinks it holds. */
function inventory(dir: string): { files: string[]; symlinks: string[] } {
  const files: string[] = [];
  const symlinks: string[] = [];
  const walk = (rel: string) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) symlinks.push(path);
      else if (e.isDirectory()) {
        if (!SKIPPED_DIRS.has(e.name)) walk(path);
      } else if (e.isFile() && !e.name.endsWith(".pyc")) files.push(path);
    }
  };
  walk("");
  return { files, symlinks };
}

/** The file names of a skill's manifests that exist. */
function manifestFiles(dir: string): string[] {
  return [MANIFEST, SUMS].filter((f) => existsSync(join(dir, f)));
}

function readListing(dir: string, file: string): Listing {
  const text = slurp(join(dir, file));
  return file === MANIFEST ? parseManifest(text) : parseSums(text);
}

/** A path as written in a manifest, safe to join under the skill: relative, forward slashes, no `..`. */
function safe(path: string): boolean {
  const p = posix.normalize(path);
  return !!path && !path.includes("\\") && !posix.isAbsolute(path) && p === path && p !== "." && p !== ".." && !p.startsWith("../");
}

const NOT_COVERED = new Set([MANIFEST, SUMS]);

/** Faults of one listing against the disk, one message each. `owned` are build-scripts' files, left out. */
function verify(dir: string, listing: Listing, files: string[], owned: (rel: string) => boolean): string[] {
  const out: string[] = [...listing.faults];
  for (const [path, want] of listing.entries) {
    if (!safe(path)) {
      out.push(`'${path}' is outside the skill or not a plain relative path`);
      continue;
    }
    if (owned(path)) continue;
    const full = join(dir, path);
    if (!existsSync(full) || !lstatSync(full).isFile()) {
      out.push(`${path}: listed but does not exist`);
      continue;
    }
    const text = readFileSync(full);
    if (want.sha256 === undefined) out.push(`${path}: the entry has no sha256`);
    else if (want.sha256 !== sha256(text)) out.push(`${path}: hash is ${want.sha256} in ${listing.file}, ${sha256(text)} in the file`);
    if (want.bytes !== undefined && want.bytes !== text.length) out.push(`${path}: bytes are ${want.bytes} in ${listing.file}, ${text.length} in the file`);
  }
  for (const path of files) {
    if (NOT_COVERED.has(path) || listing.excluded.has(path) || listing.entries.has(path) || owned(path)) continue;
    out.push(`${path}: file is in the skill but not listed in ${listing.file}`);
  }
  return out;
}

const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/** Relative link targets of a Markdown text: links and images, outside code fences and code spans. */
function linkTargets(text: string): string[] {
  const plain = text.replace(/^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1[^\n]*$/gm, "").replace(/`[^`\n]*`/g, "");
  const out: string[] = [];
  for (const m of plain.matchAll(/\[[^\]]*\]\(\s*(?:<([^>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
    const raw = (m[1] ?? m[2]) as string;
    if (SCHEME.test(raw) || raw.startsWith("#") || raw.startsWith("//")) continue;
    const path = raw.split(/[#?]/)[0] as string;
    if (!path) continue;
    try {
      out.push(decodeURIComponent(path));
    } catch {
      out.push(path);
    }
  }
  return out;
}

const PRIVATE_KEY = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/;

/** Every `*.json` parses; no file carries a private key (the repository is public). */
function checkContent(dir: string, skill: string, files: string[], out: string[]): void {
  for (const file of files) {
    const bytes = readFileSync(join(dir, file));
    if (file.endsWith(".json")) {
      try {
        JSON.parse(bytes.toString("utf8"));
      } catch (e) {
        out.push(`${skill}/${file}: not valid JSON (${(e as Error).message})`);
      }
    }
    if (PRIVATE_KEY.test(bytes.toString("latin1"))) out.push(`${skill}/${file}: contains a private key (-----BEGIN ... PRIVATE KEY-----)`);
  }
}

function checkLinks(dir: string, skill: string, files: string[], out: string[]): void {
  const root = resolve(dir);
  // a template's links are relative to where it is copied, not to the skill
  for (const file of files.filter((f) => f.endsWith(".md") && !f.startsWith("templates/"))) {
    for (const target of linkTargets(slurp(join(dir, file)))) {
      const to = resolve(root, dirname(file), target);
      if (to !== root && !to.startsWith(root + sep)) {
        if (existsSync(to)) out.push(`${skill}/${file}: relative link '${target}' leaves the skill; an installed copy does not have it`);
        else out.push(`${skill}/${file}: broken relative link '${target}'`);
      } else if (!existsSync(to)) out.push(`${skill}/${file}: broken relative link '${target}'`);
    }
  }
}

/** Every reference Markdown file must be reachable from SKILL.md through Markdown links. */
function checkReferenceReachability(dir: string, skill: string, files: string[], out: string[]): void {
  const root = resolve(dir);
  const markdown = new Set(files.filter((file) => file.endsWith(".md") && !file.startsWith("templates/")));
  const seen = new Set<string>();
  const pending = ["SKILL.md"];
  while (pending.length) {
    const file = pending.pop() as string;
    if (seen.has(file) || !markdown.has(file)) continue;
    seen.add(file);
    for (const target of linkTargets(slurp(join(dir, file)))) {
      const to = resolve(root, dirname(file), target);
      if (to === root || !to.startsWith(root + sep)) continue;
      const next = to.slice(root.length + 1).split(sep).join("/");
      if (markdown.has(next)) pending.push(next);
    }
  }
  for (const file of files) if (file.startsWith("references/") && file.endsWith(".md") && !seen.has(file)) out.push(`${skill}/${file}: unreachable reference; link it from SKILL.md`);
}

/** Packages (hashes and coverage) and relative links, for every skill. One line per problem. */
export function checkPackages(repo: Repo): string[] {
  const out: string[] = [];
  const generated = generatedFiles(repo);
  for (const s of repo.skills) {
    const dir = join(repo.root, s.path);
    const { files, symlinks } = inventory(dir);
    for (const l of symlinks) out.push(`${s.path}/${l}: is a symlink; skilletor installs no symlinks`);
    const owned = (rel: string) => generated.has(`${s.path}/${rel}`);
    for (const file of manifestFiles(dir)) {
      let listing: Listing;
      try {
        listing = readListing(dir, file);
      } catch (e) {
        void e; // reported below with every other JSON file
        continue;
      }
      for (const p of verify(dir, listing, files, owned)) out.push(`${s.path}/${file}: ${p}`);
    }
    checkContent(dir, s.path, files, out);
    checkLinks(dir, s.path, files, out);
    checkReferenceReachability(dir, s.path, files, out);
  }
  return out;
}

export interface Rehashed {
  /** One line per manifest written (or, in a dry run, that would be). */
  changes: string[];
  problems: string[];
}

/**
 * Sets every manifest of the named skills (and, with `all`, of every skill that has one) to what is on disk: stale hashes (and bytes) corrected, unlisted files
 * added, entries of vanished files removed. Generated scripts are left to build-scripts. Everything is read and
 * computed before anything is written: one problem and nothing changes.
 */
export function rehash(repo: Repo, names: string[], all: boolean, dryRun: boolean): Rehashed {
  const problems: string[] = [];
  const known = new Map(repo.skills.map((s) => [s.path, s]));
  const skills = new Set(names);
  for (const n of skills) {
    if (!known.has(n)) problems.push(`no skill '${n}'; skills are named <group>/<skill>`);
    else if (!manifestFiles(join(repo.root, n)).length) problems.push(`${n}: has no ${MANIFEST} or ${SUMS}`);
  }
  if (all) for (const s of repo.skills) if (manifestFiles(join(repo.root, s.path)).length) skills.add(s.path);
  if (problems.length) return { changes: [], problems };

  const generated = generatedFiles(repo);
  const writes = new Map<string, string>();
  for (const skill of skills) {
    const dir = join(repo.root, skill);
    const { files } = inventory(dir);
    const owned = (rel: string) => generated.has(`${skill}/${rel}`);
    for (const file of manifestFiles(dir)) {
      const rel = `${skill}/${file}`;
      try {
        const listing = readListing(dir, file);
        const text = slurp(join(dir, file));
        // a listing that is wrong in itself (twice, unsafe path) is for a human, not for a rewrite
        const own = [...listing.faults, ...[...listing.entries.keys()].filter((p) => !safe(p)).map((p) => `'${p}' is outside the skill or not a plain relative path`)];
        if (own.length) {
          problems.push(...own.map((p) => `${rel}: ${p}`));
          continue;
        }
        let next = text;
        const set = (path: string, content: Buffer) => {
          const out = file === MANIFEST ? setManifestHash(next, path, sha256(content), content.length) : setSums(next, path, sha256(content));
          if (out !== undefined) next = out;
        };
        const unset = (path: string) => {
          const out = file === MANIFEST ? removeManifestEntry(next, path) : removeSums(next, path);
          if (out !== undefined) next = out;
        };
        for (const path of listing.entries.keys()) if (!owned(path) && !existsSync(join(dir, path))) unset(path);
        for (const path of files) {
          if (owned(path) || NOT_COVERED.has(path) || (listing.excluded.has(path) && !listing.entries.has(path))) continue;
          set(path, readFileSync(join(dir, path)));
        }
        if (next !== text) writes.set(rel, next);
      } catch (e) {
        problems.push(`${rel}: ${(e as Error).message}`);
      }
    }
  }
  if (problems.length) return { changes: [], problems };
  if (!dryRun) for (const [rel, text] of writes) writeFileSync(join(repo.root, rel), text);
  return { changes: [...writes.keys()].map((rel) => `${dryRun ? "would update" : "update"} ${rel}`), problems: [] };
}
