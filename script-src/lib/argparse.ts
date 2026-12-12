// The part of Python's argparse the ported scripts used: one positional, optional `--name VALUE` options,
// -h/--help, prefix matching of long options, and argparse's usage and error lines (exit 2 on stderr).
// Layout follows Python 3.13 on a pipe (80 columns, text width 78).

export interface Option {
  /** "--max-files" */
  flag: string;
  /** "MAX_FILES" */
  metavar: string;
  /** every value must be an int, as `type=int` */
  int?: boolean;
}

export interface Spec {
  /** program name; argparse takes the basename of argv[0] */
  prog: string;
  description: string;
  positional: string;
  options: Option[];
}

export interface Exit {
  code: number;
  stdout: string;
  stderr: string;
}
export type Parsed = { positional: string; values: Record<string, string | bigint> } | Exit;

const WIDTH = 78;

/** Python's repr() of a str, enough for argument values and paths. */
export function pyRepr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const ch of s) {
    const c = ch.codePointAt(0) as number;
    if (ch === q || ch === "\\") out += `\\${ch}`;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f) out += `\\x${c.toString(16).padStart(2, "0")}`;
    else out += ch;
  }
  return out + q;
}

function lines(parts: string[], indent: string, prefix?: string): string[] {
  const out: string[] = [];
  let line: string[] = [];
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
  if (line.length) out.push(indent + line.join(" "));
  if (prefix !== undefined) out[0] = (out[0] as string).slice(indent.length);
  return out;
}

export function usage(spec: Spec): string {
  const prefix = "usage: ";
  const opt = ["[-h]", ...spec.options.map((o) => `[${o.flag} ${o.metavar}]`)];
  const pos = [spec.positional];
  const flat = [spec.prog, ...opt, ...pos].join(" ");
  if (prefix.length + flat.length <= WIDTH) return `${prefix}${flat}\n`;
  const indent = " ".repeat(prefix.length + spec.prog.length + 1);
  const all = [...lines([spec.prog, ...opt], indent, prefix), ...lines(pos, indent)];
  return `${prefix}${all.join("\n")}\n`;
}

function wrap(text: string): string {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > WIDTH) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.join("\n");
}

export function help(spec: Spec): string {
  const invocations = ["-h, --help", ...spec.options.map((o) => `${o.flag} ${o.metavar}`)];
  const column = Math.min(Math.max(...invocations.map((s) => s.length + 2), spec.positional.length + 2) + 2, 24);
  const row = (inv: string, text?: string): string => {
    const first = `  ${inv}`;
    if (text === undefined) return first;
    return first.length + 2 <= column ? `${first.padEnd(column)}${text}` : `${first}\n${" ".repeat(column)}${text}`;
  };
  const body = [
    "positional arguments:",
    row(spec.positional),
    "",
    "options:",
    row("-h, --help", "show this help message and exit"),
    ...spec.options.map((o) => row(`${o.flag} ${o.metavar}`)),
  ];
  return `${usage(spec)}\n${wrap(spec.description)}\n\n${body.join("\n")}\n`;
}

/** parser.error(message): usage and `prog: error: message` on stderr, exit 2. */
export const fail = (spec: Spec, message: string): Exit => ({ code: 2, stdout: "", stderr: `${usage(spec)}${spec.prog}: error: ${message}\n` });

/** Python's int(): optional whitespace and sign, digits with single underscores between them. ASCII digits only. */
export function pyInt(s: string): bigint | undefined {
  const t = s.replace(/^[\s\x1c-\x1f\x85]+|[\s\x1c-\x1f\x85]+$/g, "");
  return /^[+-]?\d+(_\d+)*$/.test(t) ? BigInt(t.replace(/_/g, "")) : undefined;
}

/** argparse's classification: an argument is an option candidate when it starts with `-` and is not `-`, a
 *  negative number (the parser has no option that looks like one), or a string with a blank and no option match. */
function optionLike(spec: Spec, arg: string): boolean {
  if (!arg.startsWith("-") || arg === "-") return false;
  if (/^-\d+$|^-\d*\.\d+$/.test(arg)) return false;
  const flags = ["-h", "--help", ...spec.options.map((o) => o.flag)];
  const head = arg.split("=")[0] as string;
  if (flags.includes(arg) || flags.includes(head)) return true;
  if (arg.startsWith("--") && flags.some((f) => f.startsWith(head) && f.startsWith("--"))) return true;
  return !arg.includes(" ");
}

export function parse(spec: Spec, argv: string[]): Parsed {
  const values: Record<string, string | bigint> = {};
  const extras: string[] = [];
  let positional: string | undefined;
  const flags = ["--help", ...spec.options.map((o) => o.flag)];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === "--") {
      for (const rest of argv.slice(i + 1)) {
        if (positional === undefined) positional = rest;
        else extras.push(rest);
      }
      break;
    }
    if (!optionLike(spec, arg)) {
      if (positional === undefined) positional = arg;
      else extras.push(arg);
      continue;
    }
    let name = arg;
    let inline: string | undefined;
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq >= 0) {
        name = arg.slice(0, eq);
        inline = arg.slice(eq + 1);
      }
      if (!flags.includes(name)) {
        const hits = flags.filter((f) => f.startsWith(name));
        if (hits.length > 1) return fail(spec, `ambiguous option: ${name} could match ${hits.join(", ")}`);
        if (hits.length === 1) name = hits[0] as string;
      }
    } else if (arg.startsWith("-h=")) {
      return fail(spec, `argument -h/--help: ignored explicit argument ${pyRepr(arg.slice(3))}`);
    } else if (arg.startsWith("-h")) name = "-h"; // `-hx`: Python prints the help
    if (name === "-h" || name === "--help") {
      if (inline !== undefined) return fail(spec, `argument -h/--help: ignored explicit argument ${pyRepr(inline)}`);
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
      if (next === undefined || next === "--" || optionLike(spec, next)) return fail(spec, `argument ${option.flag}: expected one argument`);
      value = next;
      i++;
    }
    if (option.int) {
      const n = pyInt(value);
      if (n === undefined) return fail(spec, `argument ${option.flag}: invalid int value: ${pyRepr(value)}`);
      values[option.flag] = n;
    } else values[option.flag] = value;
  }
  if (positional === undefined) return fail(spec, `the following arguments are required: ${spec.positional}`);
  if (extras.length) return fail(spec, `unrecognized arguments: ${extras.join(" ")}`);
  return { positional, values };
}
