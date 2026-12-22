// @bun
// Generated from script-src/inventory_project.ts by bin/skills build-scripts (Bun 1.4.5). Do not edit here; edit the source and rebuild.
// script-src/inventory_project.ts
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from "fs";
import { basename, resolve } from "path";

// script-src/lib/argparse.ts
var WIDTH = 78;
function pyRepr(s) {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === q || ch === "\\")
      out += `\\${ch}`;
    else if (ch === `
`)
      out += "\\n";
    else if (ch === "\r")
      out += "\\r";
    else if (ch === "\t")
      out += "\\t";
    else if (c < 32 || c === 127)
      out += `\\x${c.toString(16).padStart(2, "0")}`;
    else
      out += ch;
  }
  return out + q;
}
function lines(parts, indent, prefix) {
  const out = [];
  let line = [];
  let len = prefix !== undefined ? prefix.length - 1 : indent.length - 1;
  for (const part of parts) {
    if (len + 1 + part.length > WIDTH && line.length) {
      out.push(indent + line.join(" "));
      line = [];
      len = indent.length - 1;
    }
    line.push(part);
    len += part.length + 1;
  }
  if (line.length)
    out.push(indent + line.join(" "));
  if (prefix !== undefined)
    out[0] = out[0].slice(indent.length);
  return out;
}
function usage(spec) {
  const prefix = "usage: ";
  const opt = ["[-h]", ...spec.options.map((o) => `[${o.flag} ${o.metavar}]`)];
  const pos = [spec.positional];
  const flat = [spec.prog, ...opt, ...pos].join(" ");
  if (prefix.length + flat.length <= WIDTH)
    return `${prefix}${flat}
`;
  const indent = " ".repeat(prefix.length + spec.prog.length + 1);
  const all = [...lines([spec.prog, ...opt], indent, prefix), ...lines(pos, indent)];
  return `${prefix}${all.join(`
`)}
`;
}
function wrap(text) {
  const out = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > WIDTH) {
      out.push(line);
      line = word;
    } else
      line = line ? `${line} ${word}` : word;
  }
  if (line)
    out.push(line);
  return out.join(`
`);
}
function help(spec) {
  const invocations = ["-h, --help", ...spec.options.map((o) => `${o.flag} ${o.metavar}`)];
  const column = Math.min(Math.max(...invocations.map((s) => s.length + 2), spec.positional.length + 2) + 2, 24);
  const row = (inv, text) => {
    const first = `  ${inv}`;
    if (text === undefined)
      return first;
    return first.length + 2 <= column ? `${first.padEnd(column)}${text}` : `${first}
${" ".repeat(column)}${text}`;
  };
  const body = [
    "positional arguments:",
    row(spec.positional),
    "",
    "options:",
    row("-h, --help", "show this help message and exit"),
    ...spec.options.map((o) => row(`${o.flag} ${o.metavar}`))
  ];
  return `${usage(spec)}
${wrap(spec.description)}

${body.join(`
`)}
`;
}
var fail = (spec, message) => ({ code: 2, stdout: "", stderr: `${usage(spec)}${spec.prog}: error: ${message}
` });
function pyInt(s) {
  const t = s.replace(/^[\s\x1c-\x1f\x85]+|[\s\x1c-\x1f\x85]+$/g, "");
  return /^[+-]?\d+(_\d+)*$/.test(t) ? BigInt(t.replace(/_/g, "")) : undefined;
}
function optionLike(spec, arg) {
  if (!arg.startsWith("-") || arg === "-")
    return false;
  if (/^-\d+$|^-\d*\.\d+$/.test(arg))
    return false;
  const flags = ["-h", "--help", ...spec.options.map((o) => o.flag)];
  const head = arg.split("=")[0];
  if (flags.includes(arg) || flags.includes(head))
    return true;
  if (arg.startsWith("--") && flags.some((f) => f.startsWith(head) && f.startsWith("--")))
    return true;
  return !arg.includes(" ");
}
function parse(spec, argv) {
  const values = {};
  const extras = [];
  let positional;
  const flags = ["--help", ...spec.options.map((o) => o.flag)];
  for (let i = 0;i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      for (const rest of argv.slice(i + 1)) {
        if (positional === undefined)
          positional = rest;
        else
          extras.push(rest);
      }
      break;
    }
    if (!optionLike(spec, arg)) {
      if (positional === undefined)
        positional = arg;
      else
        extras.push(arg);
      continue;
    }
    let name = arg;
    let inline;
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq >= 0) {
        name = arg.slice(0, eq);
        inline = arg.slice(eq + 1);
      }
      if (!flags.includes(name)) {
        const hits = flags.filter((f) => f.startsWith(name));
        if (hits.length > 1)
          return fail(spec, `ambiguous option: ${name} could match ${hits.join(", ")}`);
        if (hits.length === 1)
          name = hits[0];
      }
    } else if (arg.startsWith("-h=")) {
      return fail(spec, `argument -h/--help: ignored explicit argument ${pyRepr(arg.slice(3))}`);
    } else if (arg.startsWith("-h"))
      name = "-h";
    if (name === "-h" || name === "--help") {
      if (inline !== undefined)
        return fail(spec, `argument -h/--help: ignored explicit argument ${pyRepr(inline)}`);
      return { code: 0, stdout: help(spec), stderr: "" };
    }
    const option = spec.options.find((o) => o.flag === name);
    if (!option) {
      extras.push(arg);
      continue;
    }
    let value = inline;
    if (value === undefined) {
      const next = argv[i + 1];
      if (next === undefined || next === "--" || optionLike(spec, next))
        return fail(spec, `argument ${option.flag}: expected one argument`);
      value = next;
      i++;
    }
    if (option.int) {
      const n = pyInt(value);
      if (n === undefined)
        return fail(spec, `argument ${option.flag}: invalid int value: ${pyRepr(value)}`);
      values[option.flag] = n;
    } else
      values[option.flag] = value;
  }
  if (positional === undefined)
    return fail(spec, `the following arguments are required: ${spec.positional}`);
  if (extras.length)
    return fail(spec, `unrecognized arguments: ${extras.join(" ")}`);
  return { positional, values };
}

// script-src/lib/python.ts
function dumps(value, ensureAscii) {
  const text = JSON.stringify(value, null, 2);
  return ensureAscii ? text.replace(/[^\x20-\x7e\n]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) : text;
}
function compare(a, b) {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0;i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d)
      return d;
  }
  return x.length - y.length;
}
var SPACE = "\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
var ENDS = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, "g");
var ERRNO = {
  EPERM: [1, "Operation not permitted", "PermissionError"],
  ENOENT: [2, "No such file or directory", "FileNotFoundError"],
  EIO: [5, "Input/output error", "OSError"],
  ENOMEM: [12, "Cannot allocate memory", "OSError"],
  EACCES: [13, "Permission denied", "PermissionError"],
  ENOTDIR: [20, "Not a directory", "NotADirectoryError"],
  EISDIR: [21, "Is a directory", "IsADirectoryError"],
  EINVAL: [22, "Invalid argument", "OSError"],
  EMFILE: [24, "Too many open files", "OSError"],
  ENAMETOOLONG: [36, "File name too long", "OSError"],
  ELOOP: [40, "Too many levels of symbolic links", "OSError"]
};
function className(error) {
  if (error instanceof PyError)
    return error.python;
  const code = error?.code;
  if (code && ERRNO[code])
    return ERRNO[code][2];
  return typeof code === "string" ? "OSError" : error?.name ?? "Exception";
}
function fsDecode(name) {
  const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let out = "";
  for (let i = 0;i < name.length; ) {
    const b = name[i];
    const len = b < 128 ? 1 : b >= 240 ? 4 : b >= 224 ? 3 : b >= 192 ? 2 : 0;
    try {
      if (!len)
        throw new Error("continuation byte");
      out += strict.decode(name.subarray(i, i + len));
      i += len;
    } catch {
      out += String.fromCharCode(56320 + b);
      i++;
    }
  }
  return out;
}
function fsEncode(path) {
  const parts = [];
  let run = "";
  for (const ch of path) {
    const c = ch.codePointAt(0);
    if (c < 56448 || c > 56575) {
      run += ch;
      continue;
    }
    if (run)
      parts.push(Buffer.from(run));
    run = "";
    parts.push(Buffer.from([c - 56320]));
  }
  if (run)
    parts.push(Buffer.from(run));
  return Buffer.concat(parts);
}
function osMessage(error, path) {
  const code = error?.code;
  const known = code ? ERRNO[code] : undefined;
  return known ? `[Errno ${known[0]}] ${known[1]}: ${pyRepr(path)}` : String(error?.message ?? error);
}

class PyError extends Error {
  python;
  constructor(python, message) {
    super(message);
    this.python = python;
  }
}

// script-src/inventory_project.ts
var SKIP = new Set([".git", "node_modules", "dist", "build", "coverage", ".next", ".cache", "__pycache__", ".venv", "vendor"]);
var LOCKS = new Set(["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"]);
var EXTS = new Set([".js", ".jsx", ".cjs", ".mjs", ".ts", ".tsx", ".html", ".json", ".yaml", ".yml"]);
var S = `[${SPACE}]`;
var BEFORE = "(?<![\\p{L}\\p{N}_])";
var AFTER = "(?![\\p{L}\\p{N}_])";
var PATTERNS = [
  ["node-integration-enabled", new RegExp(`nodeIntegration${S}*:${S}*true`, "u")],
  ["context-isolation-disabled", new RegExp(`contextIsolation${S}*:${S}*false`, "u")],
  ["sandbox-disabled", new RegExp(`(?:sandbox${S}*:${S}*false|--no-sandbox)`, "u")],
  ["web-security-disabled", new RegExp(`webSecurity${S}*:${S}*false`, "u")],
  ["html-injection-sink", /dangerouslySetInnerHTML/u],
  ["dynamic-eval", new RegExp(`${BEFORE}eval${S}*\\(`, "u")],
  ["generic-renderer-ipc-exposure", new RegExp(`exposeInMainWorld${S}*\\([^;]{0,300}${BEFORE}ipcRenderer${AFTER}`, "su")]
];
var LIMITS = [
  "Declared ranges are not resolved versions.",
  "Only bounded npm lockfile package entries are parsed; other lockfiles are identified, not resolved.",
  "No dependency installation, advisory lookup, license audit, runtime check, or complete static analysis was performed.",
  "Heuristics include comments/examples and can miss indirect configuration. No findings does not prove safety.",
  "Output contains project paths and dependency metadata; redact before sharing externally."
];
var isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var own = (o, k) => Object.hasOwn(o, k) ? o[k] : undefined;
var suffix = (name) => {
  const i = name.lastIndexOf(".");
  return i > 0 && i < name.length - 1 ? name.slice(i) : "";
};
var IGNORED = new Set(["ENOENT", "ENOTDIR", "EBADF", "ELOOP"]);
function statDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
function isDirectory(entry, rawName, path) {
  if (entry && !entry.name.includes("\uFFFD") && Buffer.from(entry.name).equals(rawName)) {
    if (entry.isDirectory())
      return true;
    if (entry.isFile() || entry.isFIFO() || entry.isSocket() || entry.isBlockDevice() || entry.isCharacterDevice())
      return false;
  }
  return statDirectory(path);
}
var DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function readText(path) {
  let text;
  try {
    text = DECODER.decode(readFileSync(path));
  } catch (e) {
    if (e instanceof TypeError)
      throw new PyError("UnicodeDecodeError", "invalid utf-8");
    throw e;
  }
  return text.replace(/\r\n?/g, `
`);
}
function loads(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new PyError("JSONDecodeError", "invalid JSON");
  }
}
var lines2 = (text, end) => {
  let n = 1;
  for (let i = text.indexOf(`
`);i >= 0 && i < end; i = text.indexOf(`
`, i + 1))
    n++;
  return n;
};
function inventory(project, maxFiles = 5000, maxBytes = 524288) {
  let root;
  try {
    root = realpathSync(resolve(project));
  } catch {
    root = resolve(project);
  }
  let isDir = false;
  try {
    isDir = statSync(root).isDirectory();
  } catch {}
  if (!isDir)
    throw new PyError("ValueError", "Project root must be a directory");
  const files = BigInt(maxFiles);
  const bytes = BigInt(maxBytes);
  if (!(files >= 1n && files <= 100000n) || !(bytes >= 1n && bytes <= 16777216n))
    throw new PyError("ValueError", "Invalid scan bounds");
  const limitFiles = Number(files);
  const limitBytes = Number(bytes);
  const result = {
    project: root,
    manifests: [],
    lockfiles: [],
    resolved_from_npm_lock: [],
    heuristic_findings: [],
    errors: [],
    scan: { files_seen: 0, files_read: 0, oversized: 0, symlinks_skipped: 0, truncated: false },
    warnings: [],
    limits: []
  };
  const visit = (name, relative) => {
    const path = fsEncode(`${root}/${relative}`);
    if (LOCKS.has(name))
      result.lockfiles.push(relative);
    try {
      if (statSync(path).size > limitBytes) {
        result.scan.oversized++;
        return;
      }
      if (name === "bun.lockb")
        return;
      const text = readText(path);
      result.scan.files_read++;
      if (name === "package.json") {
        const data = loads(text);
        if (!isObject(data))
          throw new PyError("ValueError", "Manifest is not an object");
        const deps = [];
        for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
          const values = own(data, section) ?? {};
          if (!isObject(values))
            continue;
          for (const [pkg, version] of Object.entries(values).sort((a, b) => compare(a[0], b[0]))) {
            if (typeof version === "string")
              deps.push({ name: pkg, declared: version, section });
          }
        }
        const scripts = own(data, "scripts") ?? {};
        result.manifests.push({
          file: relative,
          name: own(data, "name") ?? null,
          packageManager: own(data, "packageManager") ?? null,
          engines: Object.hasOwn(data, "engines") ? data.engines : {},
          script_names: isObject(scripts) ? Object.keys(scripts).sort(compare) : [],
          dependencies: deps
        });
      } else if (name === "package-lock.json" || name === "npm-shrinkwrap.json") {
        const data = loads(text);
        const packages = isObject(data) ? own(data, "packages") ?? {} : {};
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
          if (result.heuristic_findings.length >= 100)
            break;
          const match = pattern.exec(text);
          if (match)
            result.heuristic_findings.push({ file: relative, line: lines2(text, match.index), signal: label, classification: "review-required; heuristic, possibly comment/test/false-positive" });
        }
      }
    } catch (error) {
      result.errors.push({ file: relative, error: className(error) });
    }
  };
  const walk = (dir, relative) => {
    let rawNames;
    let entries;
    try {
      rawNames = readdirSync(fsEncode(dir), { encoding: "buffer" });
      entries = rawNames.map(fsDecode);
    } catch (error) {
      result.errors.push(osMessage(error, dir));
      return false;
    }
    let typed = [];
    try {
      typed = readdirSync(fsEncode(dir), { withFileTypes: true });
    } catch {}
    const dirs = [];
    const names = [];
    entries.forEach((name, i) => {
      (isDirectory(typed[i], rawNames[i], fsEncode(`${dir}/${name}`)) ? dirs : names).push(name);
    });
    const isLink = (name) => {
      const path = `${dir}/${name}`;
      try {
        return lstatSync(fsEncode(path)).isSymbolicLink();
      } catch (error) {
        if (IGNORED.has(error.code ?? ""))
          return false;
        throw new PyError("OSError", osMessage(error, path));
      }
    };
    const kept = [];
    for (const name of dirs.sort(compare)) {
      if (isLink(name))
        result.scan.symlinks_skipped++;
      else if (!SKIP.has(name))
        kept.push(name);
    }
    for (const name of names.sort(compare)) {
      if (isLink(name)) {
        result.scan.symlinks_skipped++;
        continue;
      }
      if (!LOCKS.has(name) && !EXTS.has(suffix(name)))
        continue;
      if (result.scan.files_seen >= limitFiles) {
        result.scan.truncated = true;
        break;
      }
      result.scan.files_seen++;
      visit(name, relative ? `${relative}/${name}` : name);
    }
    if (result.scan.truncated)
      return true;
    for (const name of kept)
      if (walk(`${dir}/${name}`, relative ? `${relative}/${name}` : name))
        return true;
    return false;
  };
  walk(root, "");
  if (new Set(result.lockfiles.map((p) => p.slice(p.lastIndexOf("/") + 1))).size > 1)
    result.warnings.push("Multiple lockfile kinds found; inspect workspace ownership before selecting a package manager.");
  if (!result.manifests.length)
    result.warnings.push("No readable package manifest found within scan bounds.");
  result.limits = LIMITS;
  return result;
}
var spec = (prog) => ({
  prog,
  description: "Read-only bounded project inventory. No commands, installs, network, or source rewrites.",
  positional: "project",
  options: [
    { flag: "--max-files", metavar: "MAX_FILES", int: true },
    { flag: "--max-bytes", metavar: "MAX_BYTES", int: true }
  ]
});
function run(args, prog) {
  const s = spec(prog);
  const parsed = parse(s, args);
  if (!("positional" in parsed))
    return parsed;
  try {
    const report = inventory(parsed.positional, parsed.values["--max-files"] ?? 5000, parsed.values["--max-bytes"] ?? 524288);
    return { code: 0, stdout: `${dumps(report, false)}
`, stderr: "" };
  } catch (error) {
    if (error instanceof PyError)
      return fail(s, error.message);
    if (error.code)
      return fail(s, osMessage(error, parsed.positional));
    throw error;
  }
}
if (import.meta.main) {
  const out = run(process.argv.slice(2), basename(process.argv[1] ?? "inventory_project.js"));
  process.stdout.write(out.stdout);
  process.stderr.write(out.stderr);
  process.exitCode = out.code;
}
export {
  inventory,
  isDirectory,
  run
};
