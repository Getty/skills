import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { check } from "../check.js";
import { loadRepo } from "../model.js";
import { removeManifestEntry, removeSums, setManifestHash, setSums } from "../scripts.js";
import { run } from "../skills.js";
import { cleanup, fixture, put, read, skillText } from "./lib/fixture.js";

afterAll(cleanup);

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const withCompat = (name: string) => `---\nname: ${name}\ndescription: Use when testing ${name}.\ncompatibility: Needs getty-bun.\n---\n\n# ${name}\n`;

/** The listing fixture plus one script, `hello`, mapped into alpha/one (MANIFEST.json) and beta/three (SHA256SUMS). */
function scriptFixture(): string {
  const root = fixture();
  put(root, "package.json", JSON.stringify({ gettyBun: { contractVersion: 1, bunVersion: Bun.version } }) + "\n");
  put(root, "script-src/lib/greet.ts", 'export const greet = (who: string) => `hello ${who}`;\n');
  put(root, "script-src/hello.ts", 'import { greet } from "./lib/greet.js";\nconsole.log(greet("world"));\n');
  put(root, "script-src/scripts.json", JSON.stringify({ scripts: { hello: { skills: ["alpha/one", "beta/three"] } } }));
  put(root, "alpha/one/SKILL.md", withCompat("one"));
  put(root, "beta/three/SKILL.md", withCompat("three"));
  put(root, "alpha/one/MANIFEST.json", JSON.stringify({ schema: "x/1", hash: "SHA-256", files: [{ path: "SKILL.md", sha256: sha(withCompat("one")), bytes: Buffer.byteLength(withCompat("one")) }] }, null, 2) + "\n");
  put(root, "beta/three/SHA256SUMS", `${sha(withCompat("three"))}  SKILL.md\n`);
  return root;
}

const cli = (root: string, ...args: string[]) => {
  const lines: string[] = [];
  const code = run([...args, "--root", root], (l) => lines.push(l));
  return { code, lines };
};
const problems = (root: string) => check(loadRepo(root)).problems;
const built = () => {
  const root = scriptFixture();
  expect(cli(root, "build-scripts").code).toBe(0);
  return root;
};

describe("build-scripts", () => {
  test("writes every mapped copy, the header, and the hash in each manifest", () => {
    const root = scriptFixture();
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(0);
    const a = read(root, "alpha/one/scripts/hello.js");
    const lines = a.split("\n");
    expect(lines[0]).toBe("// @bun");
    expect(lines[1]).toBe(`// Generated from script-src/hello.ts by bin/skills build-scripts (Bun ${Bun.version}). Do not edit here; edit the source and rebuild.`);
    expect(a).toContain("hello ${who}");
    expect(read(root, "beta/three/scripts/hello.js")).toBe(a);
    const m = JSON.parse(read(root, "alpha/one/MANIFEST.json"));
    expect(m.files.map((f: { path: string }) => f.path)).toEqual(["SKILL.md", "scripts/hello.js"]);
    expect(m.files[1]).toEqual({ path: "scripts/hello.js", sha256: sha(a), bytes: Buffer.byteLength(a) });
    expect(read(root, "beta/three/SHA256SUMS")).toContain(`${sha(a)}  scripts/hello.js\n`);
    expect(r.lines.join("\n")).toContain("alpha/one/scripts/hello.js");
  });

  test("a second build changes nothing", () => {
    const root = built();
    const before = ["alpha/one/scripts/hello.js", "alpha/one/MANIFEST.json", "beta/three/SHA256SUMS"].map((f) => read(root, f));
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(0);
    expect(r.lines.join("\n")).toContain("nothing to change");
    expect(["alpha/one/scripts/hello.js", "alpha/one/MANIFEST.json", "beta/three/SHA256SUMS"].map((f) => read(root, f))).toEqual(before);
  });

  test("--dry-run reports and writes nothing", () => {
    const root = scriptFixture();
    const r = cli(root, "build-scripts", "--dry-run");
    expect(r.code).toBe(0);
    expect(r.lines.join("\n")).toContain("would write alpha/one/scripts/hello.js");
    expect(existsSync(`${root}/alpha/one/scripts`)).toBe(false);
  });

  test("the bytes do not depend on the checkout", () => {
    expect(read(built(), "alpha/one/scripts/hello.js")).toBe(read(built(), "beta/three/scripts/hello.js"));
  });

  test("a script may target a single skill", () => {
    const root = scriptFixture();
    put(root, "script-src/scripts.json", JSON.stringify({ scripts: { hello: { skills: ["beta/three"] } } }));
    expect(cli(root, "build-scripts").code).toBe(0);
    expect(existsSync(`${root}/alpha/one/scripts`)).toBe(false);
    expect(existsSync(`${root}/beta/three/scripts/hello.js`)).toBe(true);
  });

  test("a mapping that names no skill or no source fails", () => {
    const root = scriptFixture();
    put(root, "script-src/scripts.json", JSON.stringify({ scripts: { hello: { skills: ["alpha/nope"] }, gone: { skills: ["alpha/one"] } } }));
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(1);
    expect(r.lines).toContain("script-src/scripts.json: 'hello' targets 'alpha/nope', which is no skill");
    expect(r.lines).toContain("script-src/scripts.json: 'gone' has no source script-src/gone.ts");
    expect(existsSync(`${root}/alpha/one/scripts`)).toBe(false);
  });
});

describe("check: generated scripts", () => {
  test("an empty mapping is clean", () => {
    const root = fixture();
    put(root, "script-src/scripts.json", '{"scripts": {}}');
    expect(problems(root)).toEqual([]);
  });

  test("a missing mapping file is a problem, not an empty mapping", () => {
    const root = fixture();
    rmSync(`${root}/script-src/scripts.json`, { force: true });
    expect(problems(root)).toEqual(["script-src/scripts.json: missing; an empty mapping is {\"scripts\": {}}"]);
  });

  test("build-scripts with no mapping file fails and removes nothing", () => {
    const root = built();
    rmSync(`${root}/script-src/scripts.json`);
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(1);
    expect(r.lines).toEqual(["script-src/scripts.json: missing; an empty mapping is {\"scripts\": {}}"]);
    expect(existsSync(`${root}/alpha/one/scripts/hello.js`)).toBe(true);
  });

  test("a built repository is clean", () => {
    expect(problems(built())).toEqual([]);
  });

  test("a missing bundle", () => {
    expect(problems(scriptFixture())).toContain("alpha/one/scripts/hello.js: missing; run bin/skills build-scripts");
  });

  test("a bundle behind its source", () => {
    const root = built();
    put(root, "script-src/lib/greet.ts", "export const greet = (who: string) => `hi ${who}`;\n");
    const p = problems(root);
    expect(p).toContain("alpha/one/scripts/hello.js: differs from a fresh build of script-src/hello.ts; run bin/skills build-scripts");
    expect(p).toContain("beta/three/scripts/hello.js: differs from a fresh build of script-src/hello.ts; run bin/skills build-scripts");
  });

  test("one hand-edited copy", () => {
    const root = built();
    put(root, "beta/three/scripts/hello.js", read(root, "beta/three/scripts/hello.js") + "// local\n");
    const p = problems(root);
    expect(p).toContain("beta/three/scripts/hello.js: differs from a fresh build of script-src/hello.ts; run bin/skills build-scripts");
    expect(p.filter((l) => l.startsWith("alpha/one/"))).toEqual([]);
  });

  test("an orphan: generated header, not in the mapping", () => {
    const root = built();
    put(root, "alpha/two/scripts/old.js", "// @bun\n// Generated from script-src/old.ts by bin/skills build-scripts (Bun 1.0.0). Do not edit here; edit the source and rebuild.\n");
    expect(problems(root)).toContain("alpha/two/scripts/old.js: generated from script-src/old.ts, which no mapping in script-src/scripts.json builds into alpha/two");
  });

  test("a hand-written script is not an orphan", () => {
    const root = built();
    put(root, "alpha/two/scripts/mine.js", "// @bun\nconsole.log(1);\n");
    expect(problems(root)).toEqual([]);
  });

  test("a stale hash in MANIFEST.json", () => {
    const root = built();
    put(root, "alpha/one/MANIFEST.json", read(root, "alpha/one/MANIFEST.json").replace(/("scripts\/hello\.js",\s+"sha256": ")[0-9a-f]{64}/, `$1${"0".repeat(64)}`));
    expect(problems(root)).toEqual(["alpha/one/MANIFEST.json: hash of scripts/hello.js is not current; run bin/skills build-scripts"]);
  });

  test("a stale hash in SHA256SUMS", () => {
    const root = built();
    put(root, "beta/three/SHA256SUMS", read(root, "beta/three/SHA256SUMS").replace(/^[0-9a-f]{64}(  scripts\/hello\.js)/m, `${"0".repeat(64)}$1`));
    expect(problems(root)).toEqual(["beta/three/SHA256SUMS: hash of scripts/hello.js is not current; run bin/skills build-scripts"]);
  });

  test("a manifest without an entry for the bundle", () => {
    const root = built();
    put(root, "beta/three/SHA256SUMS", read(root, "beta/three/SHA256SUMS").replace(/.*scripts\/hello\.js\n/, ""));
    expect(problems(root)).toEqual(["beta/three/SHA256SUMS: hash of scripts/hello.js is not current; run bin/skills build-scripts"]);
  });

  test("a skill with generated scripts but no compatibility field", () => {
    const root = built();
    put(root, "alpha/one/SKILL.md", "---\nname: one\ndescription: Use when testing one.\n---\n\n# one\n");
    expect(problems(root)).toContain("alpha/one/SKILL.md: has generated scripts but no compatibility field in the frontmatter");
  });

  test("a source that is not in the mapping", () => {
    const root = built();
    put(root, "script-src/extra.ts", "console.log(1);\n");
    put(root, "script-src/extra.test.ts", "// a test is no script\n");
    expect(problems(root)).toEqual(["script-src/extra.ts: not in script-src/scripts.json"]);
  });

  test("a mapping that is not JSON", () => {
    const root = built();
    put(root, "script-src/scripts.json", "{");
    expect(problems(root).join("\n")).toContain("script-src/scripts.json: not valid JSON");
  });
});

const ORPHAN = "// @bun\n// Generated from script-src/old.ts by bin/skills build-scripts (Bun 1.0.0). Do not edit here; edit the source and rebuild.\n";
const pinned = (root: string, v: string) => put(root, "package.json", JSON.stringify({ gettyBun: { contractVersion: 1, bunVersion: v } }) + "\n");

describe("the pinned Bun", () => {
  const line = `running Bun ${Bun.version}, package.json pins 0.0.0: bundles are built with the pinned Bun only`;

  test("check reports a pin that is not the running Bun", () => {
    const root = built();
    pinned(root, "0.0.0");
    expect(problems(root)).toEqual([line]);
  });

  test("build-scripts refuses and writes nothing", () => {
    const root = scriptFixture();
    pinned(root, "0.0.0");
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(1);
    expect(r.lines).toEqual([line]);
    expect(existsSync(`${root}/alpha/one/scripts`)).toBe(false);
  });

  test("nothing mapped, nothing to pin: the check runs only when something is mapped", () => {
    const root = fixture();
    pinned(root, "0.0.0");
    put(root, "script-src/scripts.json", '{"scripts": {}}');
    expect(problems(root)).toEqual([]);
    expect(cli(root, "build-scripts").code).toBe(0);
  });
});

describe("build-scripts: all or nothing", () => {
  test("an unreadable manifest stops the build before any write, and is named", () => {
    const root = scriptFixture();
    put(root, "beta/three/SHA256SUMS", read(root, "beta/three/SHA256SUMS"));
    put(root, "alpha/one/MANIFEST.json", "{");
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(1);
    expect(r.lines.join("\n")).toContain("alpha/one/MANIFEST.json:");
    expect(existsSync(`${root}/alpha/one/scripts`)).toBe(false);
    expect(existsSync(`${root}/beta/three/scripts`)).toBe(false);
    expect(read(root, "beta/three/SHA256SUMS")).not.toContain("hello.js");
  });

  test("a manifest in an unknown shape is named too", () => {
    const root = scriptFixture();
    put(root, "beta/three/MANIFEST.json", '{"files": 3}');
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(1);
    expect(r.lines.join("\n")).toContain("beta/three/MANIFEST.json:");
    expect(existsSync(`${root}/alpha/one/scripts`)).toBe(false);
  });
});

describe("build-scripts: orphans", () => {
  // the package's own files, listed right: only the orphan's line is made up
  const MINE = `${sha("// @bun\nconsole.log(1);\n")}  scripts/mine.js\n${sha(skillText("two"))}  SKILL.md\n`;
  function withOrphan() {
    const root = built();
    put(root, "alpha/two/scripts/old.js", ORPHAN);
    put(root, "alpha/two/scripts/mine.js", "// @bun\nconsole.log(1);\n");
    put(root, "alpha/two/SHA256SUMS", `${MINE}${sha("o")}  scripts/old.js\n`);
    return root;
  }

  test("removes the generated copy and its manifest entry, and says so", () => {
    const root = withOrphan();
    const r = cli(root, "build-scripts");
    expect(r.code).toBe(0);
    expect(r.lines).toContain("remove alpha/two/scripts/old.js");
    expect(r.lines).toContain("update alpha/two/SHA256SUMS");
    expect(existsSync(`${root}/alpha/two/scripts/old.js`)).toBe(false);
    expect(read(root, "alpha/two/SHA256SUMS")).toBe(MINE);
    expect(existsSync(`${root}/alpha/two/scripts/mine.js`)).toBe(true);
    expect(problems(root)).toEqual([]);
  });

  test("--dry-run only reports", () => {
    const root = withOrphan();
    const r = cli(root, "build-scripts", "--dry-run");
    expect(r.lines).toContain("would remove alpha/two/scripts/old.js");
    expect(existsSync(`${root}/alpha/two/scripts/old.js`)).toBe(true);
    expect(read(root, "alpha/two/SHA256SUMS")).toContain("scripts/old.js");
  });

  test("a file without the generated header stays", () => {
    const root = built();
    rmSync(`${root}/alpha/two`, { recursive: true, force: true });
    put(root, "alpha/two/SKILL.md", withCompat("two"));
    put(root, "alpha/two/scripts/old.js", "// @bun\n// my own\n");
    expect(cli(root, "build-scripts").lines).toEqual(["nothing to change: every script copy and manifest hash is current"]);
    expect(existsSync(`${root}/alpha/two/scripts/old.js`)).toBe(true);
  });

  test("removeManifestEntry and removeSums", () => {
    const text = JSON.stringify({ files: { "a.md": "x", "scripts/old.js": "y" } }, null, 2) + "\n";
    expect(JSON.parse(removeManifestEntry(text, "scripts/old.js")!).files).toEqual({ "a.md": "x" });
    expect(removeManifestEntry(text, "scripts/none.js")).toBeUndefined();
    const arr = JSON.stringify({ files: [{ path: "a.md", sha256: "x" }, { path: "scripts/old.js", sha256: "y" }] }) + "\n";
    expect(JSON.parse(removeManifestEntry(arr, "scripts/old.js")!).files).toEqual([{ path: "a.md", sha256: "x" }]);
    expect(removeSums("aa  a\nbb  scripts/old.js\n", "scripts/old.js")).toBe("aa  a\n");
    expect(removeSums("aa  a\n", "scripts/old.js")).toBeUndefined();
  });
});

describe("manifest shapes", () => {
  const H = "a".repeat(64);
  const N = "b".repeat(64);

  test("a map of hashes", () => {
    const text = JSON.stringify({ algorithm: "SHA-256", files: { "SKILL.md": H } }, null, 2) + "\n";
    const out = setManifestHash(text, "scripts/x.js", N, 7)!;
    expect(JSON.parse(out).files).toEqual({ "SKILL.md": H, "scripts/x.js": N });
    expect(setManifestHash(out, "scripts/x.js", N, 7)).toBeUndefined();
    expect(JSON.parse(setManifestHash(out, "scripts/x.js", H, 7)!).files["scripts/x.js"]).toBe(H);
  });

  test("a map of objects with bytes", () => {
    const text = JSON.stringify({ files: { "SKILL.md": { bytes: 3, sha256: H } } }, null, 2) + "\n";
    const out = setManifestHash(text, "scripts/x.js", N, 7)!;
    expect(JSON.parse(out).files["scripts/x.js"]).toEqual({ bytes: 7, sha256: N });
    expect(setManifestHash(out, "scripts/x.js", N, 8)).toBeDefined();
    expect(setManifestHash(out, "scripts/x.js", N, 7)).toBeUndefined();
  });

  test("an array of path entries, kept in path order", () => {
    const text = JSON.stringify({ files: [{ path: "SKILL.md", bytes: 3, sha256: H }, { path: "tests/a.json", bytes: 3, sha256: H }] }, null, 2) + "\n";
    const out = setManifestHash(text, "scripts/x.js", N, 7)!;
    expect(JSON.parse(out).files.map((f: { path: string }) => f.path)).toEqual(["SKILL.md", "scripts/x.js", "tests/a.json"]);
    expect(JSON.parse(out).files[1]).toEqual({ path: "scripts/x.js", bytes: 7, sha256: N });
  });

  test("a manifest in a shape we do not know is an error", () => {
    expect(() => setManifestHash('{"files": 3}', "scripts/x.js", N, 7)).toThrow(/files/);
  });

  test("SHA256SUMS: replace, insert in order, no-op", () => {
    const text = `${H}  README.md\n${H}  scripts/z.js\n`;
    const out = setSums(text, "scripts/x.js", N)!;
    expect(out).toBe(`${H}  README.md\n${N}  scripts/x.js\n${H}  scripts/z.js\n`);
    expect(setSums(out, "scripts/x.js", N)).toBeUndefined();
    expect(setSums(out, "scripts/x.js", H)).toBe(`${H}  README.md\n${H}  scripts/x.js\n${H}  scripts/z.js\n`);
  });
});
