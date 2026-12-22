// Read-only bounded project inventory. No commands, installs, network, or source rewrites.
// Port of inventory_project.py: same JSON, same exit codes, same argparse lines (program name: the .js file).
import { type Dirent, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fail, parse, type Spec } from "./lib/argparse.js";
import { className, compare, dumps, fsDecode, fsEncode, osMessage, PyError, SPACE } from "./lib/python.js";

const SKIP = new Set([".git", "node_modules", "dist", "build", "coverage", ".next", ".cache", "__pycache__", ".venv", "vendor"]);
const LOCKS = new Set(["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"]);
const EXTS = new Set([".js", ".jsx", ".cjs", ".mjs", ".ts", ".tsx", ".html", ".json", ".yaml", ".yml"]);

// Python's \b and \s on str: Unicode word characters and Unicode white space, not JavaScript's ASCII \b.
const S = `[${SPACE}]`;
const BEFORE = "(?<![\\p{L}\\p{N}_])";
const AFTER = "(?![\\p{L}\\p{N}_])";
const PATTERNS: [string, RegExp][] = [
  ["node-integration-enabled", new RegExp(`nodeIntegration${S}*:${S}*true`, "u")],
  ["context-isolation-disabled", new RegExp(`contextIsolation${S}*:${S}*false`, "u")],
  ["sandbox-disabled", new RegExp(`(?:sandbox${S}*:${S}*false|--no-sandbox)`, "u")],
  ["web-security-disabled", new RegExp(`webSecurity${S}*:${S}*false`, "u")],
  ["html-injection-sink", /dangerouslySetInnerHTML/u],
  ["dynamic-eval", new RegExp(`${BEFORE}eval${S}*\\(`, "u")],
  ["generic-renderer-ipc-exposure", new RegExp(`exposeInMainWorld${S}*\\([^;]{0,300}${BEFORE}ipcRenderer${AFTER}`, "su")],
];

const LIMITS = [
  "Declared ranges are not resolved versions.",
  "Only bounded npm lockfile package entries are parsed; other lockfiles are identified, not resolved.",
  "No dependency installation, advisory lookup, license audit, runtime check, or complete static analysis was performed.",
  "Heuristics include comments/examples and can miss indirect configuration. No findings does not prove safety.",
  "Output contains project paths and dependency metadata; redact before sharing externally.",
];

export interface Report {
  project: string;
  manifests: unknown[];
  lockfiles: string[];
  resolved_from_npm_lock: unknown[];
  heuristic_findings: { file: string; line: number; signal: string; classification: string }[];
  errors: (string | { file: string; error: string })[];
  scan: { files_seen: number; files_read: number; oversized: number; symlinks_skipped: number; truncated: boolean };
  warnings: string[];
  limits: string[];
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (o: Json, k: string): unknown => (Object.hasOwn(o, k) ? o[k] : undefined);

/** Path.suffix: from the last dot, unless that dot is the first or the last character. */
const suffix = (name: string): string => {
  const i = name.lastIndexOf(".");
  return i > 0 && i < name.length - 1 ? name.slice(i) : "";
};

const IGNORED = new Set(["ENOENT", "ENOTDIR", "EBADF", "ELOOP"]);

/** DirEntry.is_dir() for a symlink, an unknown type or an entry that cannot be matched: stat follows links; a failed lookup is "no". */
function statDirectory(path: Buffer): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Directory or not, for one name of the walk, from the typed listing entry at the same position. */
export function isDirectory(entry: Dirent | undefined, rawName: Buffer, path: Buffer): boolean {
  // A name with U+FFFD may stand for other bytes, so only an exact one says that the entry is this file.
  if (entry && !entry.name.includes("\uFFFD") && Buffer.from(entry.name).equals(rawName)) {
    if (entry.isDirectory()) return true;
    if (entry.isFile() || entry.isFIFO() || entry.isSocket() || entry.isBlockDevice() || entry.isCharacterDevice()) return false;
  }
  return statDirectory(path);
}

const DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** Path.read_text(encoding="utf-8"): strict decoding that keeps a BOM, and universal newlines. */
function readText(path: Buffer): string {
  let text: string;
  try {
    text = DECODER.decode(readFileSync(path));
  } catch (e) {
    if (e instanceof TypeError) throw new PyError("UnicodeDecodeError", "invalid utf-8");
    throw e;
  }
  return text.replace(/\r\n?/g, "\n");
}

function loads(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new PyError("JSONDecodeError", "invalid JSON");
  }
}

const lines = (text: string, end: number): number => {
  let n = 1;
  for (let i = text.indexOf("\n"); i >= 0 && i < end; i = text.indexOf("\n", i + 1)) n++;
  return n;
};

/** Throws PyError("ValueError", ...) for a bad root or bounds, as Python's ValueError. */
export function inventory(project: string, maxFiles: number | bigint = 5000, maxBytes: number | bigint = 524288): Report {
  let root: string;
  try {
    root = realpathSync(resolve(project));
  } catch {
    root = resolve(project);
  }
  let isDir = false;
  try {
    isDir = statSync(root).isDirectory();
  } catch {}
  if (!isDir) throw new PyError("ValueError", "Project root must be a directory");
  const files = BigInt(maxFiles);
  const bytes = BigInt(maxBytes);
  if (!(files >= 1n && files <= 100000n) || !(bytes >= 1n && bytes <= 16_777_216n)) throw new PyError("ValueError", "Invalid scan bounds");
  const limitFiles = Number(files);
  const limitBytes = Number(bytes);
  const result: Report = {
    project: root,
    manifests: [],
    lockfiles: [],
    resolved_from_npm_lock: [],
    heuristic_findings: [],
    errors: [],
    scan: { files_seen: 0, files_read: 0, oversized: 0, symlinks_skipped: 0, truncated: false },
    warnings: [],
    limits: [],
  };

  const visit = (name: string, relative: string): void => {
    const path = fsEncode(`${root}/${relative}`);
    if (LOCKS.has(name)) result.lockfiles.push(relative);
    try {
      if (statSync(path).size > limitBytes) {
        result.scan.oversized++;
        return;
      }
      if (name === "bun.lockb") return;
      const text = readText(path);
      result.scan.files_read++;
      if (name === "package.json") {
        const data = loads(text);
        if (!isObject(data)) throw new PyError("ValueError", "Manifest is not an object");
        const deps: unknown[] = [];
        for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
          const values = own(data, section) ?? {};
          if (!isObject(values)) continue;
          for (const [pkg, version] of Object.entries(values).sort((a, b) => compare(a[0], b[0]))) {
            if (typeof version === "string") deps.push({ name: pkg, declared: version, section });
          }
        }
        const scripts = own(data, "scripts") ?? {};
        result.manifests.push({
          file: relative,
          name: own(data, "name") ?? null,
          packageManager: own(data, "packageManager") ?? null,
          engines: Object.hasOwn(data, "engines") ? data.engines : {},
          script_names: isObject(scripts) ? Object.keys(scripts).sort(compare) : [],
          dependencies: deps,
        });
      } else if (name === "package-lock.json" || name === "npm-shrinkwrap.json") {
        const data = loads(text);
        const packages = isObject(data) ? (own(data, "packages") ?? {}) : {};
        if (isObject(packages)) {
          for (const [packagePath, pkg] of Object.entries(packages)) {
            if (isObject(pkg) && typeof pkg.version === "string" && packagePath.includes("node_modules/")) {
              result.resolved_from_npm_lock.push({ lockfile: relative, package: packagePath.slice(packagePath.lastIndexOf("node_modules/") + "node_modules/".length), version: pkg.version });
            }
          }
        }
      }
      if (!LOCKS.has(name)) {
        for (const [label, pattern] of PATTERNS) {
          if (result.heuristic_findings.length >= 100) break;
          const match = pattern.exec(text);
          if (match) result.heuristic_findings.push({ file: relative, line: lines(text, match.index), signal: label, classification: "review-required; heuristic, possibly comment/test/false-positive" });
        }
      }
    } catch (error) {
      result.errors.push({ file: relative, error: className(error) });
    }
  };

  /** One os.walk step; true once the scan is truncated, which ends the whole walk. */
  const walk = (dir: string, relative: string): boolean => {
    let rawNames: Buffer[];
    let entries: string[];
    try {
      rawNames = readdirSync(fsEncode(dir), { encoding: "buffer" });
      entries = rawNames.map(fsDecode);
    } catch (error) {
      result.errors.push(osMessage(error, dir));
      return false;
    }
    // os.walk takes directory or file from the listing (d_type), following a symlink for its target; a lookup that
    // fails counts as "file". Bun ignores withFileTypes together with encoding "buffer", so the typed listing is
    // read separately and paired by position (see isDirectory).
    let typed: Dirent[] = [];
    try {
      typed = readdirSync(fsEncode(dir), { withFileTypes: true });
    } catch {}
    const dirs: string[] = [];
    const names: string[] = [];
    entries.forEach((name, i) => {
      (isDirectory(typed[i], rawNames[i] as Buffer, fsEncode(`${dir}/${name}`)) ? dirs : names).push(name);
    });
    // Path.is_symlink(): only ENOENT, ENOTDIR, EBADF and ELOOP count as "no"; any other error (EACCES in a
    // directory that is listable but not searchable) ends the whole run with exit 2, as in Python.
    const isLink = (name: string): boolean => {
      const path = `${dir}/${name}`;
      try {
        return lstatSync(fsEncode(path)).isSymbolicLink();
      } catch (error) {
        if (IGNORED.has((error as { code?: string }).code ?? "")) return false;
        throw new PyError("OSError", osMessage(error, path));
      }
    };
    const kept: string[] = [];
    for (const name of dirs.sort(compare)) {
      if (isLink(name)) result.scan.symlinks_skipped++;
      else if (!SKIP.has(name)) kept.push(name);
    }
    for (const name of names.sort(compare)) {
      if (isLink(name)) {
        result.scan.symlinks_skipped++;
        continue;
      }
      if (!LOCKS.has(name) && !EXTS.has(suffix(name))) continue;
      if (result.scan.files_seen >= limitFiles) {
        result.scan.truncated = true;
        break;
      }
      result.scan.files_seen++;
      visit(name, relative ? `${relative}/${name}` : name);
    }
    if (result.scan.truncated) return true;
    for (const name of kept) if (walk(`${dir}/${name}`, relative ? `${relative}/${name}` : name)) return true;
    return false;
  };
  walk(root, "");

  if (new Set(result.lockfiles.map((p) => p.slice(p.lastIndexOf("/") + 1))).size > 1) result.warnings.push("Multiple lockfile kinds found; inspect workspace ownership before selecting a package manager.");
  if (!result.manifests.length) result.warnings.push("No readable package manifest found within scan bounds.");
  result.limits = LIMITS;
  return result;
}

const spec = (prog: string): Spec => ({
  prog,
  description: "Read-only bounded project inventory. No commands, installs, network, or source rewrites.",
  positional: "project",
  options: [
    { flag: "--max-files", metavar: "MAX_FILES", int: true },
    { flag: "--max-bytes", metavar: "MAX_BYTES", int: true },
  ],
});

/** The command line: what to print where, and the exit code. */
export function run(args: string[], prog: string): { code: number; stdout: string; stderr: string } {
  const s = spec(prog);
  const parsed = parse(s, args);
  if (!("positional" in parsed)) return parsed;
  try {
    const report = inventory(parsed.positional, (parsed.values["--max-files"] as bigint | undefined) ?? 5000, (parsed.values["--max-bytes"] as bigint | undefined) ?? 524288);
    return { code: 0, stdout: `${dumps(report, false)}\n`, stderr: "" };
  } catch (error) {
    if (error instanceof PyError) return fail(s, error.message);
    if ((error as { code?: string }).code) return fail(s, osMessage(error, parsed.positional));
    throw error;
  }
}

if (import.meta.main) {
  const out = run(process.argv.slice(2), basename(process.argv[1] ?? "inventory_project.js"));
  process.stdout.write(out.stdout);
  process.stderr.write(out.stderr);
  process.exitCode = out.code;
}
