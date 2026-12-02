import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { linkSync, rmSync } from "node:fs";
import { join } from "node:path";
import { check } from "../check.js";
import { loadRepo } from "../model.js";
import { cleanup, fixture, put, read, skillText } from "./lib/fixture.js";

afterAll(cleanup);

const problems = (root: string) => check(loadRepo(root)).problems;

// The six cases of bin/check-listings, one defect each: the line it prints and the line we print.
const perl = spawnSync("perl", ["-e", "1"]).status === 0;
function perlLines(root: string): string[] {
  const r = spawnSync("perl", [join(import.meta.dir, "../../bin/check-listings")], { cwd: root, encoding: "utf8" });
  return r.stdout.split("\n").filter((l) => l && !/^\d+ problem|^all listings/.test(l));
}

const CASES: [string, (root: string) => void, string][] = [
  ["a skill missing from its group README", (r) => put(r, "alpha/README.md", "# alpha\n\n### [one](one/SKILL.md)\n"), "alpha/README.md: no entry for 'two'"],
  ["a group table row with the wrong count", (r) => put(r, "README.md", read(r, "README.md").replace("| 2 |", "| 5 |")), "README.md: group table says 5 for 'alpha', found 2"],
  ["a group without a table row", (r) => put(r, "README.md", read(r, "README.md").replace(/^\| \[beta\].*\n/m, "")), "README.md: no group table row for 'beta'"],
  ["a skill missing from the Every-skill table", (r) => put(r, "README.md", read(r, "README.md").replace(/^\| \[two\].*\n/m, "")), "README.md: 'two' missing from the Every-skill table"],
  [
    "a skill missing from the claude manifest",
    (r) => put(r, ".claude-plugin/plugin.json", read(r, ".claude-plugin/plugin.json").replace('    "./alpha/two",\n', "").replace(/,\n\s*"\.\/alpha\/two"/, "")),
    ".claude-plugin/plugin.json: does not list 'alpha/two'",
  ],
  [
    "a skill missing from the codex manifest",
    (r) => put(r, ".codex-plugin/plugin.json", read(r, ".codex-plugin/plugin.json").replace(/,\n\s*"\.\/beta\/three"/, "")),
    ".codex-plugin/plugin.json: does not list 'beta/three'",
  ],
  ["a frontmatter name that is not the directory", (r) => put(r, "alpha/one/SKILL.md", skillText("uno")), "alpha/one/SKILL.md: frontmatter name 'uno' does not match the directory"],
  ["a SKILL.md without frontmatter", (r) => put(r, "alpha/one/SKILL.md", "# one\n"), "alpha/one/SKILL.md: frontmatter name '(none)' does not match the directory"],
];

describe("check: the cases of bin/check-listings", () => {
  test("a consistent repository is clean", () => {
    expect(problems(fixture())).toEqual([]);
  });

  for (const [label, damage, line] of CASES) {
    test(label, () => {
      const root = fixture();
      damage(root);
      expect(problems(root)).toContain(line);
      if (perl) for (const l of perlLines(root)) expect(problems(root)).toContain(l);
    });
  }

  test("a new skill unlisted anywhere is reported in all five places", () => {
    const root = fixture();
    put(root, "alpha/new/SKILL.md", skillText("new"));
    const p = problems(root);
    for (const l of [
      "README.md: group table says 2 for 'alpha', found 3",
      "alpha/README.md: no entry for 'new'",
      "README.md: 'new' missing from the Every-skill table",
      ".claude-plugin/plugin.json: does not list 'alpha/new'",
      ".codex-plugin/plugin.json: does not list 'alpha/new'",
    ]) expect(p).toContain(l);
    if (perl) expect(perlLines(root).sort()).toEqual(p.filter((l) => perlLines(root).includes(l)).sort());
  });
});

describe("check: what the Perl script did not look at", () => {
  test("a hardlinked SKILL.md", () => {
    const root = fixture();
    linkSync(join(root, "alpha/one/SKILL.md"), join(root, "elsewhere.md"));
    expect(problems(root)).toEqual([expect.stringContaining("alpha/one/SKILL.md: link count 2")]);
  });

  test("a manifest entry whose skill is gone, and a duplicate", () => {
    const root = fixture();
    rmSync(join(root, "beta/three"), { recursive: true });
    put(root, "beta/README.md", "# beta\n");
    put(root, ".claude-plugin/plugin.json", JSON.stringify({ skills: ["./alpha/one", "./alpha/one", "./alpha/two", "./beta/three"] }));
    const p = problems(root);
    expect(p).toContain(".claude-plugin/plugin.json: lists './alpha/one' twice");
    expect(p).toContain(".claude-plugin/plugin.json: lists './beta/three', which has no SKILL.md");
    expect(p).toContain(".codex-plugin/plugin.json: lists './beta/three', which has no SKILL.md");
  });

  test("a manifest that is not JSON", () => {
    const root = fixture();
    put(root, ".codex-plugin/plugin.json", "{ nope");
    expect(problems(root).some((l) => l.startsWith(".codex-plugin/plugin.json: not valid JSON"))).toBe(true);
  });

  test("a version in the Claude manifest", () => {
    const root = fixture();
    put(root, ".claude-plugin/plugin.json", read(root, ".claude-plugin/plugin.json").replace('"name"', '"version": "1.0.0", "name"'));
    expect(problems(root)).toEqual([expect.stringContaining("carries a version")]);
  });

  test("a codex version that Changes does not know", () => {
    const root = fixture();
    put(root, ".codex-plugin/plugin.json", read(root, ".codex-plugin/plugin.json").replace("1.2.3", "1.3.0"));
    expect(problems(root)).toEqual(["Changes: latest release is 1.2.3, .codex-plugin/plugin.json says 1.3.0"]);
  });

  test("a SKILL.md with no description", () => {
    const root = fixture();
    put(root, "alpha/one/SKILL.md", "---\nname: one\n---\n");
    expect(problems(root)).toEqual(["alpha/one/SKILL.md: frontmatter has no description"]);
  });

  test("a quoted name and a name past the frontmatter are read as the frontmatter has them", () => {
    const root = fixture();
    put(root, "alpha/one/SKILL.md", '---\nname: "one"\ndescription: "Use when."\n---\nname: other\n');
    expect(problems(root)).toEqual([]);
  });

  test("a directory that is not a repository", () => {
    expect(() => loadRepo(join(fixture(), "alpha"))).toThrow("is not the skills repository");
  });
});

describe("check: the real repository", () => {
  test("agrees with bin/check-listings", () => {
    const root = join(import.meta.dir, "../..");
    const ours = problems(root);
    if (perl) {
      const theirs = perlLines(root);
      for (const l of theirs) expect(ours).toContain(l);
      if (theirs.length === 0) expect(ours.filter((l) => /listings|README|manifest|plugin\.json: does not/.test(l))).toEqual([]);
    }
  });
});
