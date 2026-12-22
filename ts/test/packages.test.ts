import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { check } from "../check.js";
import { loadRepo } from "../model.js";
import { run } from "../skills.js";
import { cleanup, fixture, put, read, skillText } from "./lib/fixture.js";
import { REAL_TEMPLATE } from "./lib/scripts-fixture.js";

afterAll(cleanup);

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const bytes = (text: string) => Buffer.byteLength(text);
const cli = (root: string, ...args: string[]) => {
  const lines: string[] = [];
  const code = run([...args, "--root", root], (l) => lines.push(l));
  return { code, lines };
};
const rmFile = (root: string, rel: string) => rmSync(join(root, rel));
const problems = (root: string) => check(loadRepo(root)).problems;
/** Only what the package check says about one skill. */
const about = (root: string, skill: string) => problems(root).filter((p) => p.startsWith(`${skill}/`));

// For cases with a real Bun build: bun test's 5 s default is too tight on a loaded machine.
const BUILD_TIMEOUT = 20_000;

const ONE = "alpha/one";
/** What a mapped skill needs for its page: the template, and a SKILL.md that points to it. */
const forPage = (root: string, skillMd: string) => {
  put(root, "script-src/scripts.md.tmpl", readFileSync(REAL_TEMPLATE, "utf8"));
  put(root, `${ONE}/SKILL.md`, `${skillMd}\nScripts: [scripts](references/scripts.md).\n`);
};
const REF = "# Reference\n\nBack to [the skill](../SKILL.md).\n";

/** alpha/one as a package: SKILL.md, references/ref.md, and a MANIFEST.json (list shape) that matches the disk. */
function pkg(): string {
  const root = fixture();
  put(root, `${ONE}/SKILL.md`, `${skillText("one")}\nSee [the reference](references/ref.md).\n`);
  put(root, `${ONE}/references/ref.md`, REF);
  writeManifest(root, ["SKILL.md", "references/ref.md"]);
  return root;
}

function writeManifest(root: string, files: string[], extra: Record<string, unknown> = {}): void {
  const entries = files.map((p) => ({ path: p, sha256: sha(read(root, `${ONE}/${p}`)), bytes: bytes(read(root, `${ONE}/${p}`)) }));
  put(root, `${ONE}/MANIFEST.json`, JSON.stringify({ schema: "x/1", ...extra, files: entries }, null, 2) + "\n");
}

describe("package check: MANIFEST.json", () => {
  test("a package that matches its manifest is clean", () => {
    expect(about(pkg(), ONE)).toEqual([]);
  });

  test("a stale hash is reported with both hashes", () => {
    const root = pkg();
    const was = sha(read(root, `${ONE}/references/ref.md`));
    put(root, `${ONE}/references/ref.md`, REF + "\nMore.\n");
    const found = about(root, ONE);
    // the edit changed hash and size: one line each
    expect(found).toHaveLength(2);
    const line = found.find((l) => l.includes("hash")) as string;
    expect(line).toContain("references/ref.md");
    expect(line).toContain(was);
    expect(line).toContain(sha(read(root, `${ONE}/references/ref.md`)));
    expect(found.some((l) => l.includes("bytes"))).toBe(true);
  });

  test("wrong bytes are reported although the hash is right", () => {
    const root = pkg();
    const m = JSON.parse(read(root, `${ONE}/MANIFEST.json`));
    m.files[1].bytes += 7;
    put(root, `${ONE}/MANIFEST.json`, JSON.stringify(m));
    const found = about(root, ONE);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/references\/ref\.md.*bytes/);
  });

  test("a listed file that is missing is reported", () => {
    const root = pkg();
    put(root, `${ONE}/MANIFEST.json`, JSON.stringify({ files: [...JSON.parse(read(root, `${ONE}/MANIFEST.json`)).files, { path: "gone.md", sha256: sha("x"), bytes: 1 }] }));
    const found = about(root, ONE);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/gone\.md.*does not exist/);
  });

  test("a file in scope that the manifest does not list is reported", () => {
    const root = pkg();
    put(root, `${ONE}/new.md`, "new\n");
    const found = about(root, ONE);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/new\.md.*not listed/);
  });

  test("a file the manifest excludes, bytecode caches and the manifest itself are not in scope", () => {
    const root = pkg();
    writeManifest(root, ["SKILL.md", "references/ref.md"], { excluded: ["MANIFEST.json", "notes.txt"] });
    put(root, `${ONE}/notes.txt`, "scratch\n");
    put(root, `${ONE}/scripts/__pycache__/x.cpython-312.pyc`, "bytecode");
    put(root, `${ONE}/scripts/__pycache__/note.txt`, "cache");
    put(root, `${ONE}/scripts/y.pyc`, "bytecode");
    expect(about(root, ONE)).toEqual([]);
  });

  test("an excluded path does not hide a different unlisted file", () => {
    const root = pkg();
    writeManifest(root, ["SKILL.md", "references/ref.md"], { excluded: ["notes.txt"] });
    put(root, `${ONE}/other.txt`, "x\n");
    expect(about(root, ONE)).toHaveLength(1);
  });

  test("the map shapes (path -> hash, path -> {bytes, sha256}) are read too", () => {
    const root = pkg();
    const a = read(root, `${ONE}/SKILL.md`);
    const b = read(root, `${ONE}/references/ref.md`);
    put(root, `${ONE}/MANIFEST.json`, JSON.stringify({ files: { "SKILL.md": sha(a), "references/ref.md": sha("stale") } }));
    expect(about(root, ONE).join("\n")).toMatch(/references\/ref\.md/);
    put(root, `${ONE}/MANIFEST.json`, JSON.stringify({ files: { "SKILL.md": { bytes: bytes(a), sha256: sha(a) }, "references/ref.md": { bytes: bytes(b) + 1, sha256: sha(b) } } }));
    expect(about(root, ONE).join("\n")).toMatch(/references\/ref\.md.*bytes/);
  });

  test("a path that leaves the skill, a duplicate entry and a broken manifest are reported", () => {
    const root = pkg();
    const m = JSON.parse(read(root, `${ONE}/MANIFEST.json`));
    put(root, `${ONE}/MANIFEST.json`, JSON.stringify({ files: [...m.files, m.files[0], { path: "../two/SKILL.md", sha256: sha("x"), bytes: 1 }] }));
    const text = about(root, ONE).join("\n");
    expect(text).toMatch(/lists 'SKILL\.md' twice/);
    expect(text).toMatch(/\.\.\/two\/SKILL\.md.*outside the skill/);
    put(root, `${ONE}/MANIFEST.json`, "{not json");
    expect(about(root, ONE).join("\n")).toMatch(/MANIFEST\.json: not valid JSON/);
  });

  test("a generated script is build-scripts' business: neither stale nor unlisted is reported here", () => {
    const root = pkg();
    put(root, "package.json", JSON.stringify({ gettyBun: { contractVersion: 1, bunVersion: Bun.version } }) + "\n");
    put(root, "script-src/hello.ts", 'console.log("hi");\n');
    put(root, "script-src/scripts.json", JSON.stringify({ scripts: { hello: { skills: [ONE], summary: "Say hi." } } }));
    put(root, `${ONE}/scripts/hello.js`, "// @bun\nhand edited\n");
    const text = about(root, ONE).join("\n");
    expect(text).toContain("differs from a fresh build");
    expect(text).not.toMatch(/MANIFEST\.json: .*scripts\/hello\.js.*(not listed|hash)/);
  }, BUILD_TIMEOUT);
});

describe("package check: symlinks", () => {
  test("a symlink in a skill is reported: skilletor installs none", () => {
    const root = fixture();
    symlinkSync("SKILL.md", join(root, "beta/three/alias.md"));
    expect(about(root, "beta/three")).toEqual(["beta/three/alias.md: is a symlink; skilletor installs no symlinks"]);
  });
});

/** pkg() with hello mapped into alpha/one and built: the generated copy and its manifest entry are current. */
function built(): string {
  const root = pkg();
  put(root, "package.json", JSON.stringify({ gettyBun: { contractVersion: 1, bunVersion: Bun.version } }) + "\n");
  put(root, "script-src/hello.ts", 'console.log("hi");\n');
  put(root, "script-src/scripts.json", JSON.stringify({ scripts: { hello: { skills: [ONE], summary: "Say hi." } } }));
  forPage(root, read(root, `${ONE}/SKILL.md`).replace("---\n\n", "compatibility: Needs getty-bun.\n---\n\n"));
  writeManifest(root, ["SKILL.md", "references/ref.md"]);
  expect(cli(root, "build-scripts").code).toBe(0);
  expect(about(root, ONE)).toEqual([]);
  return root;
}
const entry = (root: string, path: string) => JSON.parse(read(root, `${ONE}/MANIFEST.json`)).files.find((f: { path: string }) => f.path === path);

describe("generated copies stay with build-scripts", () => {
  test("a hand-edited copy with a current manifest hash is reported once, by build-scripts", () => {
    const root = built();
    put(root, `${ONE}/scripts/hello.js`, read(root, `${ONE}/scripts/hello.js`) + "// hand edit\n");
    expect(about(root, ONE)).toEqual([`${ONE}/scripts/hello.js: differs from a fresh build of script-src/hello.ts; run bin/skills build-scripts`]);
  }, BUILD_TIMEOUT);

  test("rehash leaves the manifest entry of a hand-edited copy alone", () => {
    const root = built();
    const before = entry(root, "scripts/hello.js");
    put(root, `${ONE}/scripts/hello.js`, read(root, `${ONE}/scripts/hello.js`) + "// hand edit\n");
    put(root, `${ONE}/references/ref.md`, REF + "\nEdited.\n");
    expect(cli(root, "rehash", ONE).code).toBe(0);
    expect(entry(root, "scripts/hello.js")).toEqual(before);
    expect(entry(root, "references/ref.md").sha256).toBe(sha(read(root, `${ONE}/references/ref.md`)));
  }, BUILD_TIMEOUT);

  test("rehash keeps the entry of a generated copy that vanished from disk", () => {
    const root = built();
    const before = entry(root, "scripts/hello.js");
    rmFile(root, `${ONE}/scripts/hello.js`);
    expect(cli(root, "rehash", ONE).code).toBe(0);
    expect(entry(root, "scripts/hello.js")).toEqual(before);
  }, BUILD_TIMEOUT);
});

describe("package check: JSON and private keys", () => {
  test("a JSON file that does not parse is named, whatever the skill", () => {
    const root = fixture();
    put(root, "beta/three/assets/data.json", "{oops");
    put(root, "beta/three/assets/ok.json", "{}");
    expect(about(root, "beta/three")).toHaveLength(1);
    expect(about(root, "beta/three")[0]).toMatch(/^beta\/three\/assets\/data\.json: not valid JSON/);
  });

  test("a private key in any file is reported, a public certificate is not", () => {
    const root = fixture();
    put(root, "beta/three/examples/k.txt", "x\n-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----\n");
    put(root, "beta/three/examples/k2.pem", "-----BEGIN PRIVATE KEY-----\nAAAA\n");
    put(root, "beta/three/examples/c.pem", "-----BEGIN CERTIFICATE-----\nAAAA\n");
    put(root, "beta/three/examples/note.md", "A key starts with BEGIN PRIVATE KEY lines.\n");
    expect(about(root, "beta/three")).toEqual([
      "beta/three/examples/k.txt: contains a private key (-----BEGIN ... PRIVATE KEY-----)",
      "beta/three/examples/k2.pem: contains a private key (-----BEGIN ... PRIVATE KEY-----)",
    ]);
  });
});

describe("package check: SHA256SUMS", () => {
  function sums(): string {
    const root = fixture();
    put(root, "beta/three/SKILL.md", skillText("three"));
    put(root, "beta/three/notes.md", "notes\n");
    put(root, "beta/three/SHA256SUMS", `${sha(skillText("three"))}  SKILL.md\n${sha("notes\n")}  notes.md\n`);
    return root;
  }
  const three = (root: string) => about(root, "beta/three");

  test("sums that match are clean", () => {
    expect(three(sums())).toEqual([]);
  });

  test("a changed file is drift", () => {
    const root = sums();
    put(root, "beta/three/notes.md", "changed\n");
    const found = three(root);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/SHA256SUMS: .*notes\.md/);
  });

  test("a missing file and an unlisted file are reported", () => {
    const root = sums();
    put(root, "beta/three/SHA256SUMS", `${sha(skillText("three"))}  SKILL.md\n${sha("x")}  gone.md\n`);
    const text = three(root).join("\n");
    expect(text).toMatch(/gone\.md.*does not exist/);
    expect(text).toMatch(/notes\.md.*not listed/);
  });
});

describe("package check: relative links", () => {
  test("a working link is clean, a broken one is reported with its file", () => {
    const root = pkg();
    put(root, `${ONE}/references/ref.md`, `${REF}\n[nowhere](missing.md) and ![img](../assets/none.png)\n`);
    writeManifest(root, ["SKILL.md", "references/ref.md"]);
    const found = about(root, ONE);
    expect(found).toHaveLength(2);
    expect(found.join("\n")).toMatch(/references\/ref\.md: .*missing\.md/);
    expect(found.join("\n")).toMatch(/none\.png/);
  });

  test("a skill without a manifest is checked too", () => {
    const root = fixture();
    put(root, "beta/three/SKILL.md", `${skillText("three")}\n[broken](references/nope.md)\n`);
    expect(about(root, "beta/three").join("\n")).toMatch(/SKILL\.md: .*references\/nope\.md/);
  });

  test("urls, anchors, code fences and code spans are not links to resolve", () => {
    const root = pkg();
    put(root, `${ONE}/references/ref.md`, `${REF}\n[web](https://example.org/x.md) [here](#top) [mail](mailto:a@b.c) [frag](ref.md#part)\n\n\`\`\`\n[in a fence](nope.md)\n\`\`\`\n\nInline \`[code](nope2.md)\` too.\n`);
    writeManifest(root, ["SKILL.md", "references/ref.md"]);
    expect(about(root, ONE)).toEqual([]);
  });

  describe("link syntax", () => {
    /** beta/three (no manifest) with the given files and one document linking as given. */
    const three = (files: Record<string, string>, doc: string) => {
      const root = fixture();
      for (const [f, t] of Object.entries(files)) put(root, `beta/three/${f}`, t);
      put(root, "beta/three/doc.md", doc);
      return about(root, "beta/three");
    };

    test("a percent-encoded target is decoded", () => {
      expect(three({ "a b.md": "x\n" }, "[ok](a%20b.md)\n")).toEqual([]);
      expect(three({}, "[bad](a%20b.md)\n")).toEqual(["beta/three/doc.md: broken relative link 'a b.md'"]);
    });

    test("a title after the target, in double or single quotes, is not part of it", () => {
      expect(three({ "t.md": "x\n" }, '[a](t.md "title") [b](t.md \'title\')\n')).toEqual([]);
      expect(three({}, '[a](gone.md "title") [b](gone2.md \'title\')\n')).toHaveLength(2);
    });

    test("an angle-bracket target may hold spaces", () => {
      expect(three({ "a b.md": "x\n" }, "[ok](<a b.md>)\n")).toEqual([]);
      expect(three({}, "[bad](<c d.md>)\n")).toEqual(["beta/three/doc.md: broken relative link 'c d.md'"]);
    });

    test("balanced parentheses belong to the target", () => {
      expect(three({ "foo(1).md": "x\n" }, "see [it](foo(1).md) here\n")).toEqual([]);
      expect(three({}, "see [it](bar(1).md) here\n")).toEqual(["beta/three/doc.md: broken relative link 'bar(1).md'"]);
    });
  });

  test("links in templates/ are relative to where the template is copied, so they are not resolved", () => {
    const root = fixture();
    const row = "| [slug](2026/slug/post.md) |\n";
    put(root, "beta/three/templates/row.md", row);
    put(root, "beta/three/templates/deep/row.md", row);
    expect(about(root, "beta/three")).toEqual([]);
    put(root, "beta/three/references/row.md", row);
    put(root, "beta/three/SKILL.md", `${skillText("three")}See [the row](references/row.md).\n`);
    put(root, "beta/three/templates-not/row.md", row);
    const found = about(root, "beta/three");
    expect(found).toHaveLength(2);
    expect(found.join("\n")).toContain("beta/three/references/row.md");
    expect(found.join("\n")).toContain("beta/three/templates-not/row.md");
  });

  test("a link that resolves but leaves the skill is reported", () => {
    const root = pkg();
    put(root, `${ONE}/references/ref.md`, `${REF}\n[sibling](../../two/SKILL.md)\n`);
    writeManifest(root, ["SKILL.md", "references/ref.md"]);
    const found = about(root, ONE);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/leaves the skill/);
  });
});

describe("package check: reference reachability", () => {
  const unreachable = (file: string) => `${ONE}/${file}: unreachable reference; link it from SKILL.md`;

  test("a direct SKILL.md link reaches its reference but not an orphan", () => {
    const root = fixture();
    put(root, `${ONE}/SKILL.md`, `${skillText("one")}See [the direct reference](references/direct.md).\n`);
    put(root, `${ONE}/references/direct.md`, "# Direct\n");
    put(root, `${ONE}/references/orphan.md`, "# Orphan\n");
    expect(about(root, ONE)).toEqual([unreachable("references/orphan.md")]);
  });

  test("a reachable reference can link transitively to another reference", () => {
    const root = fixture();
    put(root, `${ONE}/SKILL.md`, `${skillText("one")}See [the overview](references/overview.md).\n`);
    put(root, `${ONE}/references/overview.md`, "See [the detail](deep/detail.md).\n");
    put(root, `${ONE}/references/deep/detail.md`, "# Detail\n");
    put(root, `${ONE}/references/orphan.md`, "# Orphan\n");
    expect(about(root, ONE)).toEqual([unreachable("references/orphan.md")]);
  });

  test("a cycle of references terminates after reaching both files", () => {
    const root = fixture();
    put(root, `${ONE}/SKILL.md`, `${skillText("one")}See [A](references/a.md).\n`);
    put(root, `${ONE}/references/a.md`, "See [B](b.md).\n");
    put(root, `${ONE}/references/b.md`, "See [A](a.md).\n");
    put(root, `${ONE}/references/orphan.md`, "# Orphan\n");
    expect(about(root, ONE)).toEqual([unreachable("references/orphan.md")]);
  });

  test("an orphan reference is named", () => {
    const root = fixture();
    put(root, `${ONE}/references/orphan.md`, "# Orphan\n");
    expect(about(root, ONE)).toEqual([unreachable("references/orphan.md")]);
  });

  test("a link that appears only in code does not reach a reference", () => {
    const root = fixture();
    put(root, `${ONE}/SKILL.md`, `${skillText("one")}\n\`[inline](references/code-only.md)\`\n\n\`\`\`md\n[fenced](references/code-only.md)\n\`\`\`\n`);
    put(root, `${ONE}/references/code-only.md`, "# Code only\n");
    expect(about(root, ONE)).toEqual([unreachable("references/code-only.md")]);
  });

  test("a nested reference with a query and fragment is reachable", () => {
    const root = fixture();
    put(root, `${ONE}/SKILL.md`, `${skillText("one")}See [the nested reference](references/guides/nested.md?view=full#part).\n`);
    put(root, `${ONE}/references/guides/nested.md`, "# Nested\n");
    put(root, `${ONE}/references/guides/orphan.md`, "# Orphan\n");
    expect(about(root, ONE)).toEqual([unreachable("references/guides/orphan.md")]);
  });
});

describe("rehash", () => {
  /** pkg() after an intended edit: ref.md changed, new.md added, old.md deleted from disk but still listed. */
  function edited(): string {
    const root = pkg();
    put(root, `${ONE}/old.md`, "old\n");
    writeManifest(root, ["SKILL.md", "references/ref.md", "old.md"]);
    put(root, `${ONE}/references/ref.md`, REF + "\nEdited.\n");
    put(root, `${ONE}/new.md`, "new\n");
    rmFile(root, `${ONE}/old.md`);
    return root;
  }

  test("a stale hash, an unlisted file and a vanished file are brought in line", () => {
    const root = edited();
    expect(about(root, ONE).length).toBeGreaterThan(0);
    const r = cli(root, "rehash", ONE);
    expect(r.code).toBe(0);
    expect(r.lines.join("\n")).toContain(`${ONE}/MANIFEST.json`);
    expect(about(root, ONE)).toEqual([]);
    const m = JSON.parse(read(root, `${ONE}/MANIFEST.json`));
    expect(m.files.map((f: { path: string }) => f.path)).toEqual(["SKILL.md", "new.md", "references/ref.md"]);
    expect(m.schema).toBe("x/1");
  });

  test("a second run changes nothing", () => {
    const root = edited();
    expect(cli(root, "rehash", ONE).code).toBe(0);
    const before = read(root, `${ONE}/MANIFEST.json`);
    const r = cli(root, "rehash", ONE);
    expect(r.code).toBe(0);
    expect(r.lines.join("\n")).toContain("nothing to change");
    expect(read(root, `${ONE}/MANIFEST.json`)).toBe(before);
  });

  test("--dry-run reports and writes nothing", () => {
    const root = edited();
    const before = read(root, `${ONE}/MANIFEST.json`);
    const r = cli(root, "rehash", ONE, "--dry-run");
    expect(r.code).toBe(0);
    expect(r.lines.join("\n")).toContain(`would update ${ONE}/MANIFEST.json`);
    expect(read(root, `${ONE}/MANIFEST.json`)).toBe(before);
  });

  test("SHA256SUMS is rehashed the same way", () => {
    const root = fixture();
    put(root, "beta/three/SKILL.md", skillText("three"));
    put(root, "beta/three/SHA256SUMS", `${sha("stale")}  SKILL.md\n`);
    put(root, "beta/three/extra.md", "e\n");
    expect(cli(root, "rehash", "beta/three").code).toBe(0);
    expect(read(root, "beta/three/SHA256SUMS")).toBe(`${sha(skillText("three"))}  SKILL.md\n${sha("e\n")}  extra.md\n`);
    expect(about(root, "beta/three")).toEqual([]);
  });

  test("all or nothing: one skill that cannot be rehashed leaves every skill untouched", () => {
    const root = edited();
    put(root, "beta/three/MANIFEST.json", "{not json");
    const before = read(root, `${ONE}/MANIFEST.json`);
    const r = cli(root, "rehash", "--all");
    expect(r.code).toBe(1);
    expect(r.lines.join("\n")).toMatch(/beta\/three\/MANIFEST\.json/);
    expect(read(root, `${ONE}/MANIFEST.json`)).toBe(before);
  });

  test("--all touches only skills that have a manifest", () => {
    const root = edited();
    expect(cli(root, "rehash", "--all").code).toBe(0);
    expect(existsSync(join(root, "alpha/two/MANIFEST.json"))).toBe(false);
    expect(about(root, ONE)).toEqual([]);
  });

  test("a generated script keeps the hash build-scripts gave it", () => {
    const root = pkg();
    put(root, "package.json", JSON.stringify({ gettyBun: { contractVersion: 1, bunVersion: Bun.version } }) + "\n");
    put(root, "script-src/hello.ts", 'console.log("hi");\n');
    put(root, "script-src/scripts.json", JSON.stringify({ scripts: { hello: { skills: [ONE], summary: "Say hi." } } }));
    forPage(root, read(root, `${ONE}/SKILL.md`).replace("---\n\n", "compatibility: Needs getty-bun.\n---\n\n"));
    expect(cli(root, "build-scripts").code).toBe(0);
    const generated = read(root, `${ONE}/MANIFEST.json`);
    expect(about(root, ONE).join("\n")).toMatch(/SKILL\.md/); // the edit made SKILL.md stale
    expect(cli(root, "rehash", ONE).code).toBe(0);
    const after = JSON.parse(read(root, `${ONE}/MANIFEST.json`)).files.find((f: { path: string }) => f.path === "scripts/hello.js");
    expect(after).toEqual(JSON.parse(generated).files.find((f: { path: string }) => f.path === "scripts/hello.js"));
    expect(about(root, ONE)).toEqual([]);
  }, BUILD_TIMEOUT);

  test("an unknown name is an error even with --all, and nothing is written", () => {
    const root = edited();
    const before = read(root, `${ONE}/MANIFEST.json`);
    const r = cli(root, "rehash", "nope/nope", "--all");
    expect(r.code).toBe(1);
    expect(r.lines.join("\n")).toContain("nope/nope");
    expect(read(root, `${ONE}/MANIFEST.json`)).toBe(before);
  });

  test("an upper-case hash is reported, and rehash writes it lower case", () => {
    const root = pkg();
    const m = JSON.parse(read(root, `${ONE}/MANIFEST.json`));
    m.files[0].sha256 = m.files[0].sha256.toUpperCase();
    put(root, `${ONE}/MANIFEST.json`, JSON.stringify(m, null, 2) + "\n");
    expect(about(root, ONE).join("\n")).toMatch(/SKILL\.md: hash is [0-9A-F]{64} in MANIFEST\.json/);
    expect(cli(root, "rehash", ONE).code).toBe(0);
    expect(about(root, ONE)).toEqual([]);
  });

  test("a binary-mode marker in SHA256SUMS survives a rewrite", () => {
    const root = fixture();
    put(root, "beta/three/SKILL.md", skillText("three"));
    put(root, "beta/three/SHA256SUMS", `${sha("stale")} *SKILL.md\n`);
    expect(cli(root, "rehash", "beta/three").code).toBe(0);
    expect(read(root, "beta/three/SHA256SUMS")).toBe(`${sha(skillText("three"))} *SKILL.md\n`);
  });

  test("an unknown skill or no argument is a usage error", () => {
    const root = pkg();
    expect(() => cli(root, "rehash")).toThrow();
    const r = cli(root, "rehash", "alpha/nope");
    expect(r.code).toBe(1);
    expect(r.lines.join("\n")).toContain("alpha/nope");
  });
});
