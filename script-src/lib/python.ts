// Python behaviour the ported scripts depend on: json.dumps, str sorting, str.strip, casefold, and the
// exception class names and messages of OS errors.
import { pyRepr } from "./argparse.js";

/** json.dumps(value, indent=2, ensure_ascii=...). JSON.stringify gives the same layout; ensure_ascii=True
 *  also escapes every character outside U+0020..U+007E, as \uXXXX per UTF-16 unit. */
export function dumps(value: unknown, ensureAscii: boolean): string {
  const text = JSON.stringify(value, null, 2);
  return ensureAscii ? text.replace(/[^\x20-\x7e\n]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) : text;
}

/** sorted() on str: by code point, where Array.prototype.sort goes by UTF-16 unit. */
export function compare(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = (x[i] as string).codePointAt(0)! - (y[i] as string).codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
}

/** What str.isspace() accepts, which str.strip() and \s in a str pattern follow. */
export const SPACE = "\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const ENDS = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, "g");

export const strip = (s: string): string => s.replace(ENDS, "");

/** str.casefold(): full case folding, by way of upper then lower case (ß -> ss) and final sigma folded to sigma.
 *  Differs from the real fold for the Cherokee letters, U+0131 (dotless i) and U+1E9E (capital sharp s), and for
 *  about 55 code points where the engine's Unicode version differs from Python's. */
export const casefold = (s: string): string => s.toUpperCase().toLowerCase().replace(/ς/g, "σ");

const ERRNO: Record<string, [number, string, string]> = {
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
  ELOOP: [40, "Too many levels of symbolic links", "OSError"],
};

/** The Python class name of an error thrown by node:fs or by the helpers below. */
export function className(error: unknown): string {
  if (error instanceof PyError) return error.python;
  const code = (error as { code?: string } | null)?.code;
  if (code && ERRNO[code]) return ERRNO[code][2];
  return typeof code === "string" ? "OSError" : (error as Error)?.name ?? "Exception";
}

/** os.fsdecode: bytes of a file name to a str, each byte that is not valid UTF-8 as the lone surrogate U+DC80..U+DCFF
 *  (surrogateescape), so that names sort and compare as in Python. */
export function fsDecode(name: Uint8Array): string {
  // ignoreBOM: a leading U+FEFF (bytes EF BB BF) is a character of the name, not a byte order mark to drop.
  const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let out = "";
  for (let i = 0; i < name.length; ) {
    const b = name[i] as number;
    const len = b < 0x80 ? 1 : b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 0;
    try {
      if (!len) throw new Error("continuation byte");
      out += strict.decode(name.subarray(i, i + len));
      i += len;
    } catch {
      out += String.fromCharCode(0xdc00 + b);
      i++;
    }
  }
  return out;
}

/** os.fsencode: the inverse of fsDecode, for a path handed to node:fs. */
export function fsEncode(path: string): Buffer {
  const parts: Buffer[] = [];
  let run = "";
  for (const ch of path) {
    const c = ch.codePointAt(0) as number;
    if (c < 0xdc80 || c > 0xdcff) {
      run += ch;
      continue;
    }
    if (run) parts.push(Buffer.from(run));
    run = "";
    parts.push(Buffer.from([c - 0xdc00]));
  }
  if (run) parts.push(Buffer.from(run));
  return Buffer.concat(parts);
}

/** str(OSError): "[Errno 13] Permission denied: '/path'". */
export function osMessage(error: unknown, path: string): string {
  const code = (error as { code?: string } | null)?.code;
  const known = code ? ERRNO[code] : undefined;
  return known ? `[Errno ${known[0]}] ${known[1]}: ${pyRepr(path)}` : String((error as Error)?.message ?? error);
}

/** An error with a Python class name (ValueError and the like). */
export class PyError extends Error {
  constructor(
    readonly python: string,
    message: string,
  ) {
    super(message);
  }
}
