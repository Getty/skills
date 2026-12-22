// Ported from tests/test_tooling.py of the two javascript skills (the cases of inventory_project), plus the
// Python behaviours the port has to keep: walk order, dotfile suffixes, BOM, newline translation, bounds.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, type Dirent, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { inventory, isDirectory, run } from "./inventory_project.js";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "inventory-test-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function put(name: string, text: string | Uint8Array): string {
  const p = join(root, name);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
  return p;
}

test("a manifest is read without running its scripts", () => {
  const p = put("package.json", JSON.stringify({ name: "fixture", scripts: { postinstall: "DO NOT EXECUTE" }, dependencies: { react: "^19.3.0" } }));
  const before = readFileSync(p);
  const r = inventory(root);
  expect(r.manifests[0]).toMatchObject({ script_names: ["postinstall"], name: "fixture", packageManager: null, engines: {} });
  expect((r.manifests[0] as { dependencies: unknown[] }).dependencies[0]).toEqual({ name: "react", declared: "^19.3.0", section: "dependencies" });
  expect(readFileSync(p).equals(before)).toBe(true);
});

test("dependency directories are skipped", () => {
  put("node_modules/a/package.json", "{}");
  put("package.json", "{}");
  expect(inventory(root).manifests).toHaveLength(1);
});

test("a heuristic is reported and the file is not rewritten", () => {
  const p = put("main.cjs", "// sandbox: false\nconst options = { nodeIntegration: true };");
  const r = inventory(root);
  expect(r.heuristic_findings.map((f) => [f.signal, f.line])).toEqual([
    ["node-integration-enabled", 2],
    ["sandbox-disabled", 1],
  ]);
  expect(readFileSync(p, "utf8")).toContain("true");
});

test("a malformed manifest is reported with the Python class name", () => {
  put("package.json", "{");
  expect(inventory(root).errors).toEqual([{ file: "package.json", error: "JSONDecodeError" }]);
});

test("the scan is bounded by the file count", () => {
  for (let i = 0; i < 4; i++) put(`${i}.js`, "let a=1;");
  const r = inventory(root, 2);
  expect(r.scan.truncated).toBe(true);
  expect(r.scan.files_seen).toBe(2);
});

test("truncation needs one more eligible file than the bound", () => {
  put("a.js", "");
  put("b.js", "");
  put("c.txt", "");
  expect(inventory(root, 2).scan).toMatchObject({ files_seen: 2, truncated: false });
});

test("an oversized file is not read", () => {
  put("large.js", "x".repeat(100));
  const r = inventory(root, 5000, 10);
  expect(r.scan).toMatchObject({ oversized: 1, files_read: 0 });
});

test("a symlinked file is skipped", () => {
  const p = put("real.js", "sandbox: false");
  symlinkSync(p, join(root, "linked.js"));
  const r = inventory(root);
  expect(r.scan.symlinks_skipped).toBe(1);
  expect(r.heuristic_findings).toHaveLength(1);
});

test("a symlinked directory and a broken link are counted, not followed", () => {
  put("real/a.js", "eval(1)");
  symlinkSync(join(root, "real"), join(root, "dirlink"));
  symlinkSync(join(root, "missing"), join(root, "broken.txt"));
  const r = inventory(root);
  expect(r.scan.symlinks_skipped).toBe(2);
  expect(r.scan.files_seen).toBe(1);
});

test("resolved npm versions are told apart from declared ranges", () => {
  put("package-lock.json", JSON.stringify({ packages: { "node_modules/react": { version: "19.3.0" }, "node_modules/a/node_modules/@x/b": { version: "1.0.0" }, "": { version: "9" } } }));
  const r = inventory(root);
  expect(r.resolved_from_npm_lock).toEqual([
    { lockfile: "package-lock.json", package: "react", version: "19.3.0" },
    { lockfile: "package-lock.json", package: "@x/b", version: "1.0.0" },
  ]);
  expect(r.lockfiles).toEqual(["package-lock.json"]);
});

test("several lockfile kinds warn", () => {
  put("package-lock.json", "{}");
  put("yarn.lock", "# fixture");
  expect(inventory(root).warnings.some((w) => w.includes("Multiple"))).toBe(true);
});

test("a project without a manifest warns", () => {
  expect(inventory(root).warnings).toEqual(["No readable package manifest found within scan bounds."]);
});

test("invalid scan bounds are a ValueError", () => {
  expect(() => inventory(root, 0)).toThrow("Invalid scan bounds");
  expect(() => inventory(root, 100001)).toThrow("Invalid scan bounds");
  expect(() => inventory(root, 1, 16_777_217)).toThrow("Invalid scan bounds");
  expect(() => inventory(join(root, "absent"))).toThrow("Project root must be a directory");
});

test("the walk is depth first with sorted names, so findings come in Python's os.walk order", () => {
  put("b/x.js", "eval(1)");
  put("a/y.js", "eval(2)");
  put("B.js", "eval(3)");
  put("c.js", "eval(4)");
  expect(inventory(root).heuristic_findings.map((f) => f.file)).toEqual(["B.js", "c.js", "a/y.js", "b/x.js"]);
});

test("Path.suffix semantics: a dotfile has no suffix, name.js has one", () => {
  put(".js", "eval(1)");
  put("a.", "eval(1)");
  put("..js", "eval(1)");
  put("x.JS", "eval(1)");
  expect(inventory(root).heuristic_findings.map((f) => f.file)).toEqual(["..js"]);
});

test("a BOM stays in the text: JSON fails, other files still scan", () => {
  put("package.json", "﻿{}");
  put("a.js", "﻿eval(1)");
  const r = inventory(root);
  expect(r.errors).toEqual([{ file: "package.json", error: "JSONDecodeError" }]);
  expect(r.heuristic_findings.map((f) => f.file)).toEqual(["a.js"]);
});

test("invalid UTF-8 is a UnicodeDecodeError entry and the file is not counted as read", () => {
  put("bad.js", new Uint8Array([0x65, 0xff, 0xfe]));
  const r = inventory(root);
  expect(r.errors).toEqual([{ file: "bad.js", error: "UnicodeDecodeError" }]);
  expect(r.scan.files_read).toBe(0);
});

test("a manifest that is not an object is a ValueError entry", () => {
  put("package.json", "[]");
  expect(inventory(root).errors).toEqual([{ file: "package.json", error: "ValueError" }]);
});

test("universal newlines: CRLF and a lone CR each count as one line", () => {
  put("a.js", "x\r\ny\rz = { nodeIntegration: true }");
  expect(inventory(root).heuristic_findings[0]?.line).toBe(3);
});

test("a regex \\b is Unicode aware, as Python's", () => {
  put("a.js", "éeval(1)");
  put("b.js", "xeval(1)");
  put("c.js", " eval (1)");
  expect(inventory(root).heuristic_findings.map((f) => f.file)).toEqual(["c.js"]);
});

test("the IPC pattern spans lines and gives up after 300 characters", () => {
  put("a.js", `exposeInMainWorld(\n"x", () => ipcRenderer.send)`);
  put("b.js", `exposeInMainWorld(${"y".repeat(301)} ipcRenderer)`);
  put("c.js", "exposeInMainWorld(a; ipcRenderer)");
  expect(inventory(root).heuristic_findings.map((f) => f.file)).toEqual(["a.js"]);
});

test("at most 100 findings, and one per signal and file", () => {
  for (let i = 0; i < 120; i++) put(`f${String(i).padStart(3, "0")}.js`, "eval(1) eval(2)");
  const r = inventory(root);
  expect(r.heuristic_findings).toHaveLength(100);
  expect(r.heuristic_findings[0]).toEqual({ file: "f000.js", line: 1, signal: "dynamic-eval", classification: "review-required; heuristic, possibly comment/test/false-positive" });
});

test("the manifest keeps declared sections in order, sorted by name, strings only", () => {
  put("package.json", JSON.stringify({ name: 3, engines: { node: ">=20" }, packageManager: "npm@10", scripts: { b: "1", a: "2" }, devDependencies: { z: "1", a: "2", n: 5 }, dependencies: { m: "1" }, peerDependencies: [] }));
  expect(inventory(root).manifests[0]).toEqual({
    file: "package.json",
    name: 3,
    packageManager: "npm@10",
    engines: { node: ">=20" },
    script_names: ["a", "b"],
    dependencies: [
      { name: "m", declared: "1", section: "dependencies" },
      { name: "a", declared: "2", section: "devDependencies" },
      { name: "z", declared: "1", section: "devDependencies" },
    ],
  });
});

test("a lockfile over the size bound is listed but not read; bun.lockb is listed and not read", () => {
  put("package-lock.json", `{"packages":{"node_modules/a":{"version":"1"}}}`);
  put("bun.lockb", "\xff\xfe");
  const r = inventory(root, 5000, 20);
  expect(r.lockfiles).toEqual(["bun.lockb", "package-lock.json"]);
  expect(r.scan).toMatchObject({ oversized: 1, files_read: 0, files_seen: 2 });
  expect(inventory(root).scan.files_read).toBe(1);
});

test("an unreadable directory is a walk error with Python's text", () => {
  put("sub/a.js", "eval(1)");
  chmodSync(join(root, "sub"), 0o000);
  try {
    const r = inventory(root);
    if (process.getuid?.() === 0) return;
    expect(r.errors).toEqual([`[Errno 13] Permission denied: '${join(realpathSync(root), "sub")}'`]);
  } finally {
    chmodSync(join(root, "sub"), 0o755);
  }
});

test("the project is the resolved absolute path", () => {
  expect(inventory(root).project).toBe(realpathSync(root));
});

// The command line: output, exit code, the argparse lines.
const go = (args: string[]) => run(args, "inventory_project.js");

test("the JSON is printed with indent 2 and non-ASCII kept", () => {
  put("package.json", JSON.stringify({ name: "café" }));
  const out = go([root]);
  expect(out.code).toBe(0);
  expect(out.stdout.endsWith("}\n")).toBe(true);
  expect(out.stdout).toContain('  "project": ');
  expect(out.stdout).toContain('"name": "café"');
});

test("a missing project, a bad int and bounds exit 2 with argparse's lines", () => {
  expect(go([])).toMatchObject({ code: 2, stdout: "" });
  expect(go([]).stderr).toBe(
    "usage: inventory_project.js [-h] [--max-files MAX_FILES]\n                            [--max-bytes MAX_BYTES]\n                            project\ninventory_project.js: error: the following arguments are required: project\n",
  );
  expect(go([root, "--max-files", "x"]).stderr).toContain("error: argument --max-files: invalid int value: 'x'\n");
  expect(go([root, "--max-files=0"]).stderr).toContain("error: Invalid scan bounds\n");
  expect(go([join(root, "nope")]).stderr).toContain("error: Project root must be a directory\n");
  expect(go([root, "a"]).stderr).toContain("error: unrecognized arguments: a\n");
  expect(go([root, "--max-f"]).stderr).toContain("error: argument --max-files: expected one argument\n");
  expect(go([root, "--ma", "3"]).stderr).toContain("error: ambiguous option: --ma could match --max-files, --max-bytes\n");
});

test("--max-f is an abbreviation and -h prints the help on stdout", () => {
  expect(go([root, "--max-f", "5"]).code).toBe(0);
  expect(go(["-hx"]).code).toBe(0);
  expect(go(["--help=foo"]).stderr).toContain("error: argument -h/--help: ignored explicit argument 'foo'\n");
  expect(go(["-h=1"]).code).toBe(2);
  const h = go(["-h"]);
  expect(h.code).toBe(0);
  expect(h.stderr).toBe("");
  expect(h.stdout).toBe(
    `usage: inventory_project.js [-h] [--max-files MAX_FILES]
                            [--max-bytes MAX_BYTES]
                            project

Read-only bounded project inventory. No commands, installs, network, or source
rewrites.

positional arguments:
  project

options:
  -h, --help            show this help message and exit
  --max-files MAX_FILES
  --max-bytes MAX_BYTES
`,
  );
});

test("engines: null stays null, an absent key is {} (dict.get default only for a missing key)", () => {
  put("a/package.json", `{"engines":null}`);
  put("b/package.json", `{}`);
  put("c/package.json", `{"engines":{"node":">=20"},"name":null,"packageManager":null}`);
  const m = inventory(root).manifests as { file: string; engines: unknown; name: unknown; packageManager: unknown }[];
  expect(m.map((x) => [x.file, x.engines])).toEqual([
    ["a/package.json", null],
    ["b/package.json", {}],
    ["c/package.json", { node: ">=20" }],
  ]);
  expect([m[2]?.name, m[2]?.packageManager]).toEqual([null, null]);
});

test("a file exactly max_bytes long is read, one byte more is oversized", () => {
  put("a.js", "x".repeat(10));
  put("b.js", "x".repeat(11));
  expect(inventory(root, 5000, 10).scan).toMatchObject({ files_seen: 2, files_read: 1, oversized: 1 });
});

test("names sort by code point per directory: dirs and files, case, non-BMP after U+FFFD", () => {
  const names = ["z", "m", "\u{10000}", "\uffff", "a", "B", "_", "\u00e9", "Z"];
  for (const n of [...names].reverse()) put(`${n}.js`, "eval(1)");
  for (const n of names) put(`d-${n}/f.js`, "eval(1)");
  const sorted = [...names].sort((a, b) => (a.codePointAt(0) as number) - (b.codePointAt(0) as number));
  expect(sorted.indexOf("\u{10000}")).toBeGreaterThan(sorted.indexOf("\uffff"));
  expect(inventory(root).heuristic_findings.map((f) => f.file)).toEqual([...sorted.map((n) => `${n}.js`), ...sorted.map((n) => `d-${n}/f.js`)]);
});

// A file name that is not UTF-8: Python's os.walk and Path.is_symlink go on with it (surrogateescape).
function putRaw(dir: string, name: Buffer, text: string): boolean {
  mkdirSync(join(root, dir), { recursive: true });
  try {
    writeFileSync(Buffer.concat([Buffer.from(`${join(root, dir)}/`), name]), text);
    return true;
  } catch {
    return false;
  }
}

test("a file name that is not UTF-8 does not stop the scan", () => {
  put("package.json", "{}");
  if (!putRaw("sub", Buffer.from([0x70, 0x68, 0xe9, 0x2e, 0x74, 0x78, 0x74]), "x")) return;
  put("sub/ok.js", "eval(1)");
  const r = inventory(root);
  expect(r.errors).toEqual([]);
  expect(r.scan).toMatchObject({ files_seen: 2, files_read: 2, symlinks_skipped: 0 });
  expect(r.heuristic_findings.map((f) => f.file)).toEqual(["sub/ok.js"]);
});

test("a source file with a non-UTF-8 name is read by its real name", () => {
  if (!putRaw("sub", Buffer.from([0x70, 0x68, 0xe9, 0x2e, 0x6a, 0x73]), "eval(1)")) return;
  const r = inventory(root);
  expect(r.errors).toEqual([]);
  expect(r.scan).toMatchObject({ files_seen: 1, files_read: 1 });
  expect(r.heuristic_findings).toHaveLength(1);
});

test("a U+FEFF in a file name or a directory name is part of the name, not a BOM", () => {
  put("x﻿.js", "eval(1)");
  put("d﻿/in.js", "eval(1)");
  const r = inventory(root);
  expect(r.errors).toEqual([]);
  expect(r.heuristic_findings.map((f) => f.file)).toEqual(["x﻿.js", "d﻿/in.js"]);
});

// Python's os.walk takes the entry type from the listing and Path.is_symlink() then raises on EACCES, so the
// scan aborts (exit 2) with the path of the first entry of a directory that is readable but not searchable.
test("a directory that is listable but not searchable aborts the scan at its first directory entry", () => {
  put("d/a.js", "eval(1)");
  put("d/zdir/q.js", "eval(1)");
  const d = join(realpathSync(root), "d");
  chmodSync(d, 0o644);
  try {
    if (process.getuid?.() === 0) return;
    const out = run([root], "inventory_project.js");
    expect(out.code).toBe(2);
    expect(out.stdout).toBe("");
    expect(out.stderr).toEndWith(`inventory_project.js: error: [Errno 13] Permission denied: '${d}/zdir'\n`);
  } finally {
    chmodSync(d, 0o755);
  }
});

test("script names and dependency names sort by code point, not UTF-16 unit (a key outside the BMP)", () => {
  const keys = { "\u{1F600}": "1", "�": "1", b: "1" };
  put("package.json", JSON.stringify({ scripts: keys, dependencies: keys }));
  const m = inventory(root).manifests[0] as { script_names: string[]; dependencies: { name: string }[] };
  expect(m.script_names).toEqual(["b", "�", "\u{1F600}"]);
  expect(m.dependencies.map((d) => d.name)).toEqual(["b", "�", "\u{1F600}"]);
});

// A listing entry as node:fs returns it; no kind at all is what a DT_UNKNOWN file system reports.
function dirent(name: string, kind?: "Directory" | "File" | "FIFO" | "Socket" | "BlockDevice" | "CharacterDevice"): Dirent {
  const is = (k: string) => () => kind === k;
  return { name, isDirectory: is("Directory"), isFile: is("File"), isFIFO: is("FIFO"), isSocket: is("Socket"), isBlockDevice: is("BlockDevice"), isCharacterDevice: is("CharacterDevice"), isSymbolicLink: () => false } as unknown as Dirent;
}

test("an entry of unknown type is resolved with a stat", () => {
  const file = Buffer.from(put("d/f", ""));
  expect(isDirectory(dirent("d"), Buffer.from("d"), Buffer.from(join(root, "d")))).toBe(true);
  expect(isDirectory(dirent("f"), Buffer.from("f"), file)).toBe(false);
});

test("a listed type is taken as it is when the name is exact", () => {
  const path = Buffer.from(join(root, "absent"));
  expect(isDirectory(dirent("a", "Directory"), Buffer.from("a"), path)).toBe(true);
  for (const kind of ["File", "FIFO", "Socket", "BlockDevice", "CharacterDevice"] as const) expect(isDirectory(dirent("a", kind), Buffer.from("a"), Buffer.from(root))).toBe(false);
});

// The two listings are paired by position: names that decode alike must not hand their type to each other.
test("an entry whose name lost bytes in decoding is not trusted", () => {
  const dir = Buffer.from(root);
  const invalid = Buffer.from([0x61, 0xff]);
  expect(isDirectory(dirent(invalid.toString(), "File"), invalid, dir)).toBe(true);
  // A real U+FFFD name looks like the lossy decoding of an invalid one.
  expect(isDirectory(dirent("a\uFFFD", "File"), Buffer.from("a\uFFFD"), dir)).toBe(true);
});

// Declared in scripts/README.md, where Python stopped with UnicodeEncodeError.
test("a lone surrogate from package.json prints as its own code point", () => {
  put("package.json", `{"name":"x\\ud800y"}`);
  expect(go([root]).stdout).toContain('"name": "x\\ud800y"');
});

// Starts a shell and a Bun process: more than 5 s is possible on a loaded machine.
test("a project path that is not UTF-8 is not found: exit 2", () => {
  try {
    mkdirSync(Buffer.concat([Buffer.from(`${root}/p`), Buffer.from([0xe9])]));
  } catch {
    return;
  }
  // Only a shell can put raw bytes into an argument.
  const out = Bun.spawnSync(["sh", "-c", `exec "$0" "$1" "$2/$(printf 'p\\351')"`, process.execPath, join(import.meta.dir, "inventory_project.ts"), root]);
  expect(out.exitCode).toBe(2);
  expect(out.stderr.toString()).toEndWith("error: Project root must be a directory\n");
}, 20_000);
