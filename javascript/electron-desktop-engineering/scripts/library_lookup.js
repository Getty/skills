// @bun
// Generated from script-src/library_lookup.ts by bin/skills build-scripts (Bun 1.4.5). Do not edit here; edit the source and rebuild.
// script-src/library_lookup.ts
import { readFileSync, realpathSync } from "fs";
import { basename, dirname, join } from "path";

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
var SPACE = "\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
var ENDS = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, "g");
var strip = (s) => s.replace(ENDS, "");
var casefold = (s) => s.toUpperCase().toLowerCase().replace(/\u03C2/g, "\u03C3");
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

// script-src/library_lookup.ts
function lookup(term, catalog) {
  const needle = casefold(strip(term));
  if (!needle)
    throw new PyError("ValueError", "Supply a nonempty search term");
  return catalog.filter((entry) => casefold([entry.name, entry.category, ...entry.packages].join(" ")).includes(needle));
}
var spec = (prog) => ({
  prog,
  description: "Find catalog routing entries without network access or modifying a project.",
  positional: "term",
  options: []
});
function run(args, prog, scriptFile) {
  const s = spec(prog);
  const parsed = parse(s, args);
  if (!("positional" in parsed))
    return parsed;
  let path = scriptFile;
  try {
    path = join(dirname(dirname(realpathSync(scriptFile))), "assets/library-catalog.json");
    const catalog = JSON.parse(readFileSync(path, "utf8"));
    return { code: 0, stdout: `${dumps(lookup(parsed.positional, catalog), true)}
`, stderr: "" };
  } catch (error) {
    if (error instanceof PyError)
      return fail(s, error.message);
    if (error.code)
      return fail(s, osMessage(error, path));
    if (error instanceof SyntaxError)
      return fail(s, error.message);
    throw error;
  }
}
if (import.meta.main) {
  const out = run(process.argv.slice(2), basename(process.argv[1] ?? "library_lookup.js"), import.meta.path);
  process.stdout.write(out.stdout);
  process.stderr.write(out.stderr);
  process.exitCode = out.code;
}
export {
  lookup,
  run
};
