// A small skills repository in a temp directory: two groups, three skills, every listing right.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const made: string[] = [];

export function cleanup(): void {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
}

export function put(root: string, file: string, text: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

export function read(root: string, file: string): string {
  return readFileSync(join(root, file), "utf8");
}

export function skillText(name: string): string {
  return `---\nname: ${name}\ndescription: Use when testing ${name}.\n---\n\n# ${name}\n`;
}

export const LAYOUT: Record<string, string[]> = { alpha: ["one", "two"], beta: ["three"] };

export function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "skills-test-"));
  made.push(root);
  const all: string[] = [];
  const table: string[] = [];
  const every: string[] = [];
  for (const [group, names] of Object.entries(LAYOUT)) {
    table.push(`| [${group}](${group}/README.md) | ${names.length} | The ${group} group |`);
    every.push(`## [${group}](../${group}/README.md)`, "", "| Skill | What it is |", "|---|---|");
    put(root, `${group}/README.md`, `# ${group}\n\n${names.map((n) => `### [${n}](${n}/SKILL.md)\n\nAbout ${n}.\n`).join("\n")}`);
    for (const n of names) {
      put(root, `${group}/${n}/SKILL.md`, skillText(n));
      all.push(`./${group}/${n}`);
      every.push(`| [${n}](../${group}/${n}/SKILL.md) | About ${n} |`);
    }
    every.push("");
  }
  put(root, "README.md", `# skills\n\n| Group | Skills | What |\n|---|---|---|\n${table.join("\n")}\n`);
  put(root, "docs/skills.md", `# Every skill\n\n${every.join("\n")}\n`);
  put(root, ".claude-plugin/plugin.json", JSON.stringify({ name: "skills", skills: all }, null, 2) + "\n");
  put(root, ".codex-plugin/plugin.json", JSON.stringify({ name: "skills", version: "1.2.3", skills: all }, null, 2) + "\n");
  put(root, "Changes", "Revision history for skills\n\n{{$NEXT}}\n  - New skill three in beta.\n\n1.2.3    2026-01-01 00:00:00Z\n  - First.\n");
  put(root, "bundles/house.yaml", 'description: House\nrules:\n  - r-one\nskills:\n  - one\n  - "thr*"\nbundles:\n  - base\n');
  put(root, "bundles/base.yaml", "description: Base\nskills: [two]\n");
  put(root, "rules/r-one.md", "rule\n");
  put(root, "script-src/scripts.json", '{"scripts": {}}\n');
  return root;
}
