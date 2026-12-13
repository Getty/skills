import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { check } from "../check.js";
import { loadRepo } from "../model.js";

const made: string[] = [];
const names = Array.from({ length: 16 }, (_, i) => `storytold-skill-${i + 1}`);

function put(root: string, file: string, content: string): void {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function text(root: string, file: string): string {
  return readFileSync(join(root, file), "utf8");
}

function json(root: string, file: string, value: unknown): void {
  put(root, file, `${JSON.stringify(value, null, 2)}\n`);
}

function manifest(root: string, skill: string): void {
  const files = [
    "SKILL.md",
    "README.md",
    "VALIDATION.md",
    "LICENSE.md",
    "references/sources.md",
    "assets/runtime-profile.json",
    "assets/sources.json",
    "tests/evaluation-cases.json",
  ];
  json(root, `${skill}/MANIFEST.json`, {
    files: files.map((file) => {
      const bytes = readFileSync(join(root, skill, file));
      return { path: file, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length };
    }),
  });
}

/** A fully listed Storytold collection that satisfies the old validator's data contracts. */
function collectionFixture(count = 16): string {
  const root = mkdtempSync(join(tmpdir(), "skills-storytold-test-"));
  made.push(root);
  const skills = names.slice(0, count);

  for (const name of skills) {
    put(root, `storytold-craft/${name}/SKILL.md`, `---\nname: ${name}\ndescription: "Use when testing ${name}."\n---\n\n# ${name}\n\n[Sources](references/sources.md)\n`);
    put(root, `storytold-craft/${name}/README.md`, `# ${name}\n\n[External](https://example.invalid/)\n`);
    put(root, `storytold-craft/${name}/VALIDATION.md`, "# Validation\n");
    put(root, `storytold-craft/${name}/LICENSE.md`, "MIT\n");
    put(root, `storytold-craft/${name}/references/sources.md`, "# Sources\n\n**Read when:** checking sources.\n");
    json(root, `storytold-craft/${name}/assets/runtime-profile.json`, {
      app: name,
      operator_cli_verified: false,
      source_ids: ["source-a"],
    });
    json(root, `storytold-craft/${name}/assets/sources.json`, { sources: [{ id: "source-a" }] });
    json(root, `storytold-craft/${name}/tests/evaluation-cases.json`, {
      status: "not_run_with_real_agent",
      cases: [{ id: "case-a", prompt: "Prompt", must_demonstrate: "Demonstrate", must_not: "Do not invent" }],
    });
    manifest(root, `storytold-craft/${name}`);
  }

  put(
    root,
    "storytold-craft/README.md",
    `# Storytold\n\n${skills.map((name) => `### [${name}](${name}/SKILL.md)`).join("\n")}\n`,
  );
  put(root, "README.md", `# skills\n\n| Group | Skills | What |\n|---|---|---|\n| [storytold-craft](storytold-craft/README.md) | ${skills.length} | Storytold |\n`);
  put(
    root,
    "docs/skills.md",
    `# Every skill\n\n## [storytold-craft](../storytold-craft/README.md)\n\n| Skill | What it is |\n|---|---|\n${skills.map((name) => `| [${name}](../storytold-craft/${name}/SKILL.md) | Storytold |`).join("\n")}\n`,
  );
  json(root, ".claude-plugin/plugin.json", { name: "skills", skills: skills.map((name) => `./storytold-craft/${name}`) });
  json(root, ".codex-plugin/plugin.json", { name: "skills", version: "1.2.3", skills: skills.map((name) => `./storytold-craft/${name}`) });
  put(root, "Changes", "Revision history\n\n1.2.3    2026-01-01 00:00:00Z\n  - First.\n");
  put(root, "script-src/scripts.json", '{"scripts": {}}\n');
  return root;
}

function problems(root: string): string[] {
  return check(loadRepo(root)).problems;
}

afterAll(() => {
  for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("check: Storytold collection contracts", () => {
  test("accepts a complete independently listed collection", () => {
    expect(problems(collectionFixture())).toEqual([]);
  });

  test("requires exactly sixteen Storytold skill directories", () => {
    const root = collectionFixture(15);
    expect(problems(root)).toContain("storytold-craft: expected 16 skill directories, found 15");
  });

  test("requires each Storytold skill's structural inventory", () => {
    const root = collectionFixture();
    unlinkSync(join(root, "storytold-craft/storytold-skill-1/VALIDATION.md"));
    expect(problems(root)).toContain("storytold-craft/storytold-skill-1: missing VALIDATION.md");
  });

  test("requires an ordered Storytold frontmatter name and JSON-string description", () => {
    const root = collectionFixture();
    put(root, "storytold-craft/storytold-skill-1/SKILL.md", "---\nname: another-name\ndescription: unquoted\n");
    const found = problems(root);
    expect(found).toContain("storytold-craft/storytold-skill-1/SKILL.md: frontmatter must begin with name and description");
  });

  test("requires a matching frontmatter name and JSON-string description", () => {
    const root = collectionFixture();
    put(root, "storytold-craft/storytold-skill-1/SKILL.md", "---\nname: another-name\ndescription: unquoted\n---\n");
    const found = problems(root);
    expect(found).toContain("storytold-craft/storytold-skill-1/SKILL.md: frontmatter name 'another-name' does not match the directory");
    expect(found).toContain("storytold-craft/storytold-skill-1/SKILL.md: frontmatter description must be a non-empty JSON string");
  });

  test("enforces the Storytold SKILL.md word ceiling and routes authored references", () => {
    const root = collectionFixture();
    put(root, "storytold-craft/storytold-skill-1/SKILL.md", `${text(root, "storytold-craft/storytold-skill-1/SKILL.md")}\n${"word ".repeat(651)}`);
    put(root, "storytold-craft/storytold-skill-1/references/topic.md", "# Topic\n");
    put(root, "storytold-craft/storytold-skill-1/references/scripts.md", "# Scripts\n");
    const found = problems(root);
    expect(found.some((line) => line.includes("storytold-craft/storytold-skill-1/SKILL.md:") && line.includes("words exceeds 650-word ceiling"))).toBe(true);
    expect(found).toContain("storytold-craft/storytold-skill-1/references/topic.md: no Read when routing");
    expect(found).not.toContain("storytold-craft/storytold-skill-1/references/scripts.md: no Read when routing");
  });

  test("checks runtime-profile and verified-recipe source identifiers", () => {
    const root = collectionFixture();
    json(root, "storytold-craft/storytold-skill-1/assets/runtime-profile.json", {
      app: "one",
      operator_cli_verified: true,
      source_ids: ["unknown-profile-source"],
    });
    json(root, "storytold-craft/storytold-skill-1/assets/cli-example.json", {
      steps: [{ argv: ["render"] }],
      source_ids: ["unknown-recipe-source"],
    });
    const found = problems(root);
    expect(found).toContain("storytold-craft/storytold-skill-1: runtime profile references unknown source 'unknown-profile-source'");
    expect(found).toContain("storytold-craft/storytold-skill-1: cli example references unknown source 'unknown-recipe-source'");
  });

  test("requires a non-empty, string-only recipe for a verified CLI", () => {
    const root = collectionFixture();
    json(root, "storytold-craft/storytold-skill-1/assets/runtime-profile.json", {
      app: "one",
      operator_cli_verified: true,
      source_ids: ["source-a"],
    });
    expect(problems(root)).toContain("storytold-craft/storytold-skill-1: missing assets/cli-example.json for an operator-verified CLI");

    json(root, "storytold-craft/storytold-skill-1/assets/cli-example.json", { steps: [{ argv: [] }], source_ids: ["source-a"] });
    expect(problems(root)).toContain("storytold-craft/storytold-skill-1: cli example step 1 has no non-empty string argv");
  });

  test("requires substantiated evaluation cases with unique ids", () => {
    const root = collectionFixture();
    json(root, "storytold-craft/storytold-skill-1/tests/evaluation-cases.json", {
      status: "passed",
      cases: [
        { id: "case-a", prompt: "", must_demonstrate: "Demonstrate", must_not: "Do not invent" },
        { id: "case-a", prompt: "Prompt", must_demonstrate: "Demonstrate", must_not: "Do not invent" },
      ],
    });
    const found = problems(root);
    expect(found).toContain("storytold-craft/storytold-skill-1: evaluation status must be 'not_run_with_real_agent'");
    expect(found).toContain("storytold-craft/storytold-skill-1: evaluation case 'case-a' has an empty prompt");
    expect(found).toContain("storytold-craft/storytold-skill-1: duplicate evaluation case 'case-a'");
  });

  test("requires every evaluation case to identify itself", () => {
    const root = collectionFixture();
    json(root, "storytold-craft/storytold-skill-1/tests/evaluation-cases.json", {
      status: "not_run_with_real_agent",
      cases: [{ prompt: "Prompt", must_demonstrate: "Demonstrate", must_not: "Do not invent" }],
    });
    expect(problems(root)).toContain("storytold-craft/storytold-skill-1: evaluation case 1 has no id");
  });

  test("requires exactly sixteen collection manifests", () => {
    const root = collectionFixture();
    json(root, "storytold-craft/MANIFEST.json", { files: [] });
    expect(problems(root)).toContain("storytold-craft: expected 16 independent skill manifests, found 17");
  });

  test("checks collection-wide JSON, JSONL, symlinks and bundled binaries", () => {
    const root = collectionFixture();
    put(root, "storytold-craft/validation/broken.json", "{ nope\n");
    put(root, "storytold-craft/validation/broken.jsonl", "{ nope\n");
    put(root, "storytold-craft/validation/tool.exe", "not an executable");
    symlinkSync(join(root, "storytold-craft/validation/tool.exe"), join(root, "storytold-craft/validation/tool-link"));
    const found = problems(root);
    expect(found.some((line) => line.startsWith("storytold-craft/validation/broken.json: not valid JSON"))).toBe(true);
    expect(found.some((line) => line.startsWith("storytold-craft/validation/broken.jsonl: line 1 is not valid JSON"))).toBe(true);
    expect(found).toContain("storytold-craft/validation/tool.exe: font or application binary must not be bundled");
    expect(found).toContain("storytold-craft/validation/tool-link: symlink not allowed");
  });

  test("keeps local Markdown links inside the collection and each skill independent", () => {
    const root = collectionFixture();
    put(root, "outside.md", "outside\n");
    put(root, "storytold-craft/README.md", `${text(root, "storytold-craft/README.md")}\n[Outside](../outside.md)\n`);
    put(root, "storytold-craft/storytold-skill-1/README.md", "[Missing](missing.md)\n[Other](../storytold-skill-2/SKILL.md)\n");
    const found = problems(root);
    expect(found).toContain("storytold-craft/README.md: local link escapes collection: ../outside.md");
    expect(found).toContain("storytold-craft/storytold-skill-1/README.md: broken local link: missing.md");
    expect(found).toContain("storytold-craft/storytold-skill-1/README.md: cross-skill dependency: ../storytold-skill-2/SKILL.md");
  });

});
