// Ported from tests/test_tooling.py of the two javascript skills (the cases of library_lookup), plus the
// command line against the catalog beside the script, as the bundle finds it in <skill>/scripts/.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lookup, run } from "./library_lookup.js";

test("a catalog lookup matches a package name and ignores case", () => {
  const rows = [{ name: "React Flow", category: "Graphs", packages: ["@xyflow/react"] }];
  expect(lookup("XYFLOW", rows)).toHaveLength(1);
  expect(lookup("absent", rows)).toEqual([]);
});

test("a catalog lookup matches name and category, and a term spanning the joined fields", () => {
  const rows = [{ name: "A", category: "B", packages: ["c", "d"] }];
  expect(lookup(" b ", rows)).toHaveLength(1);
  expect(lookup("a b c d", rows)).toHaveLength(1);
  expect(lookup("a,b", rows)).toEqual([]);
});

test("an empty term is a ValueError", () => {
  expect(() => lookup(" ", [])).toThrow("Supply a nonempty search term");
  expect(() => lookup("\u001c\u0085", [])).toThrow("Supply a nonempty search term");
});

test("casefold, not lower case: sharp s and final sigma", () => {
  const rows = [{ name: "Straße", category: "x", packages: ["ΑΣ"] }];
  expect(lookup("strasse", rows)).toHaveLength(1);
  expect(lookup("STRASSE", rows)).toHaveLength(1);
  expect(lookup("ασ", rows)).toHaveLength(1);
});

let scripts = "";
let skill = "";
beforeEach(() => {
  skill = mkdtempSync(join(tmpdir(), "lookup-test-"));
  scripts = join(skill, "scripts");
  mkdirSync(scripts);
  writeFileSync(join(scripts, "library_lookup.js"), "");
  mkdirSync(join(skill, "assets"));
  writeFileSync(join(skill, "assets/library-catalog.json"), JSON.stringify([{ name: "Café 😀", category: "UI", packages: ["@a/b"] }, { name: "Other", category: "Z", packages: [] }]));
});
afterEach(() => rmSync(skill, { recursive: true, force: true }));
const go = (args: string[], file = join(scripts, "library_lookup.js")) => run(args, "library_lookup.js", file);

test("the result is JSON with indent 2 and every non-ASCII character escaped", () => {
  const out = go(["caf"]);
  expect(out.code).toBe(0);
  expect(out.stdout).toBe('[\n  {\n    "name": "Caf\\u00e9 \\ud83d\\ude00",\n    "category": "UI",\n    "packages": [\n      "@a/b"\n    ]\n  }\n]\n');
  expect(go(["nothing"]).stdout).toBe("[]\n");
});

test("the catalog is found through a symlinked script, as Python's resolve()", () => {
  const link = join(skill, "link.js");
  symlinkSync(join(scripts, "library_lookup.js"), link);
  expect(go(["other"], link).stdout).toContain('"name": "Other"');
});

test("an empty term, a missing catalog and bad JSON exit 2 with argparse's line", () => {
  expect(go(["  "])).toMatchObject({ code: 2, stdout: "", stderr: "usage: library_lookup.js [-h] term\nlibrary_lookup.js: error: Supply a nonempty search term\n" });
  rmSync(join(skill, "assets/library-catalog.json"));
  expect(go(["x"]).stderr).toBe(`usage: library_lookup.js [-h] term\nlibrary_lookup.js: error: [Errno 2] No such file or directory: '${join(skill, "assets/library-catalog.json")}'\n`);
  writeFileSync(join(skill, "assets/library-catalog.json"), "{");
  expect(go(["x"])).toMatchObject({ code: 2, stdout: "" });
});

test("no term, two terms and -h", () => {
  expect(go([]).stderr).toBe("usage: library_lookup.js [-h] term\nlibrary_lookup.js: error: the following arguments are required: term\n");
  expect(go(["a", "b"]).stderr).toContain("error: unrecognized arguments: b\n");
  expect(go(["-h"])).toEqual({
    code: 0,
    stderr: "",
    stdout: "usage: library_lookup.js [-h] term\n\nFind catalog routing entries without network access or modifying a project.\n\npositional arguments:\n  term\n\noptions:\n  -h, --help  show this help message and exit\n",
  });
});
