// Storytold Craft kept its own collection validator before `skills check` existed. These
// collection-specific contracts stay here; the generic package checker owns manifests,
// generated bundles, and ordinary skill links.
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { type Repo, slurp } from "./model.js";

const GROUP = "storytold-craft";
const REQUIRED = [
  "SKILL.md",
  "README.md",
  "VALIDATION.md",
  "LICENSE.md",
  "MANIFEST.json",
  "references/sources.md",
  "assets/runtime-profile.json",
  "assets/sources.json",
  "tests/evaluation-cases.json",
];
const BINARY_SUFFIXES = new Set([".ttf", ".otf", ".woff", ".woff2", ".ttc", ".exe", ".dll", ".so", ".dylib"]);
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFile(path: string): boolean {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
}

function isWithin(path: string, root: string): boolean {
  return path === root || path.startsWith(root + sep);
}

function rel(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

function json(path: string): unknown | undefined {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

function wordCount(text: string): number {
  const words = text.trim().split(/\s+/);
  return words[0] ? words.length : 0;
}

function sourceIds(value: unknown, label: string, out: string[]): Set<unknown> {
  if (!isRecord(value) || !Array.isArray(value.sources)) {
    out.push(`${label}: sources ledger has no sources array`);
    return new Set();
  }
  const ids = new Set<unknown>();
  for (const source of value.sources) {
    if (!isRecord(source) || !("id" in source)) {
      out.push(`${label}: source ledger entry has no id`);
      continue;
    }
    ids.add(source.id);
  }
  return ids;
}

function checkProfile(skill: string, dir: string, out: string[]): void {
  const label = `${GROUP}/${skill}`;
  const profile = json(join(dir, "assets/runtime-profile.json"));
  const sources = json(join(dir, "assets/sources.json"));
  if (profile === undefined || sources === undefined) return;
  const ids = sourceIds(sources, label, out);
  if (!isRecord(profile)) {
    out.push(`${label}: runtime profile is not a JSON object`);
    return;
  }
  if (!Array.isArray(profile.source_ids)) {
    out.push(`${label}: runtime profile has no source_ids array`);
  } else {
    for (const id of profile.source_ids) {
      if (!ids.has(id)) out.push(`${label}: runtime profile references unknown source '${String(id)}'`);
    }
  }

  if (!profile.operator_cli_verified) return;
  const recipePath = join(dir, "assets/cli-example.json");
  if (!isFile(recipePath)) {
    out.push(`${label}: missing assets/cli-example.json for an operator-verified CLI`);
    return;
  }
  const recipe = json(recipePath);
  if (!isRecord(recipe)) {
    out.push(`${label}: cli example is not a JSON object`);
    return;
  }
  if (!Array.isArray(recipe.steps) || !recipe.steps.length) {
    out.push(`${label}: cli example has no steps`);
  } else {
    recipe.steps.forEach((step, i) => {
      if (!isRecord(step) || !Array.isArray(step.argv) || !step.argv.length || step.argv.some((arg) => typeof arg !== "string")) {
        out.push(`${label}: cli example step ${i + 1} has no non-empty string argv`);
      }
    });
  }
  if (!Array.isArray(recipe.source_ids)) {
    out.push(`${label}: cli example has no source_ids array`);
  } else {
    for (const id of recipe.source_ids) {
      if (!ids.has(id)) out.push(`${label}: cli example references unknown source '${String(id)}'`);
    }
  }
}

function checkEvaluations(skill: string, dir: string, out: string[]): void {
  const label = `${GROUP}/${skill}`;
  const cases = json(join(dir, "tests/evaluation-cases.json"));
  if (!isRecord(cases)) return;
  if (cases.status !== "not_run_with_real_agent") out.push(`${label}: evaluation status must be 'not_run_with_real_agent'`);
  if (!Array.isArray(cases.cases)) {
    out.push(`${label}: evaluation cases has no cases array`);
    return;
  }
  const seen = new Set<unknown>();
  for (const [index, testCase] of cases.cases.entries()) {
    if (!isRecord(testCase)) {
      out.push(`${label}: evaluation case is not a JSON object`);
      continue;
    }
    if (!("id" in testCase)) {
      out.push(`${label}: evaluation case ${index + 1} has no id`);
      continue;
    }
    const id = testCase.id;
    if (seen.has(id)) out.push(`${label}: duplicate evaluation case '${String(id)}'`);
    seen.add(id);
    for (const key of ["prompt", "must_demonstrate", "must_not"]) {
      if (!testCase[key]) out.push(`${label}: evaluation case '${String(id)}' has an empty ${key}`);
    }
  }
}

function checkSkill(root: string, skill: string, out: string[]): void {
  const dir = join(root, GROUP, skill);
  const label = `${GROUP}/${skill}`;
  for (const file of REQUIRED) if (!isFile(join(dir, file))) out.push(`${label}: missing ${file}`);

  const skillFile = join(dir, "SKILL.md");
  if (isFile(skillFile)) {
    const text = slurp(skillFile);
    const block = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
    const frontmatter = block && /^name: ([a-z0-9-]+)\r?\ndescription: ([^\r\n]+)(?:\r?\n|$)/.exec(block[1] as string);
    if (!frontmatter) out.push(`${label}/SKILL.md: frontmatter must begin with name and description`);
    else {
      if (frontmatter[1] !== skill) out.push(`${label}/SKILL.md: frontmatter name '${frontmatter[1]}' does not match the directory`);
      try {
        const description = JSON.parse(frontmatter[2] as string);
        if (typeof description !== "string" || !description.trim()) throw new Error("empty");
      } catch {
        out.push(`${label}/SKILL.md: frontmatter description must be a non-empty JSON string`);
      }
    }
    const words = wordCount(text);
    if (words > 650) out.push(`${label}/SKILL.md: ${words} words exceeds 650-word ceiling`);
  }

  const references = join(dir, "references");
  if (existsSync(references)) {
    for (const entry of readdirSync(references).sort()) {
      if (!entry.endsWith(".md") || entry === "scripts.md") continue;
      const file = join(references, entry);
      if (isFile(file) && !slurp(file).includes("**Read when:**")) out.push(`${label}/references/${entry}: no Read when routing`);
    }
  }
  checkProfile(skill, dir, out);
  checkEvaluations(skill, dir, out);
}

function ownerOf(path: string, root: string, skills: string[]): string | undefined {
  return skills.find((skill) => isWithin(path, join(root, skill)));
}

function checkMarkdown(root: string, file: string, skills: string[], out: string[]): void {
  const text = slurp(file).replace(/```[\s\S]*?```/g, "");
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const raw = match[1] as string;
    if (SCHEME.test(raw)) continue;
    const target = raw.split("#", 1)[0] as string;
    if (!target) continue;
    const resolved = resolve(dirname(file), target);
    const label = `${GROUP}/${rel(root, file)}`;
    const allowedSharedAsset = file === join(root, "README.md") && isWithin(resolved, join(dirname(root), "assets")) && existsSync(resolved);
    if (!isWithin(resolved, root) && !allowedSharedAsset) {
      out.push(`${label}: local link escapes collection: ${raw}`);
      continue;
    }
    if (!existsSync(resolved)) out.push(`${label}: broken local link: ${raw}`);
    const owner = ownerOf(file, root, skills);
    if (owner && !isWithin(resolved, join(root, owner))) out.push(`${label}: cross-skill dependency: ${raw}`);
  }
}

function walk(root: string, dir: string, skills: string[], out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = join(dir, entry.name);
    const label = `${GROUP}/${rel(root, file)}`;
    if (entry.isSymbolicLink()) {
      out.push(`${label}: symlink not allowed`);
      continue;
    }
    if (entry.isDirectory()) {
      walk(root, file, skills, out);
      continue;
    }
    if (!entry.isFile()) continue;
    const extension = extname(entry.name).toLowerCase();
    if (BINARY_SUFFIXES.has(extension)) out.push(`${label}: font or application binary must not be bundled`);
    const inSkill = ownerOf(file, root, skills) !== undefined;
    if (extension === ".json" && !inSkill && json(file) === undefined) out.push(`${label}: not valid JSON`);
    if (extension === ".jsonl") {
      const lines = readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (line.trim() && !line.trimStart().startsWith("#") && jsonText(line) === undefined) out.push(`${label}: line ${i + 1} is not valid JSON`);
      });
    }
    if (extension === ".md") checkMarkdown(root, file, skills, out);
  }
}

function jsonText(text: string): unknown | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function countManifests(dir: string): number {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) count += countManifests(path);
    else if (entry.isFile() && entry.name === "MANIFEST.json") count++;
  }
  return count;
}

/** Storytold Craft's remaining collection-specific validation contracts. */
export function checkStorytoldCollection(repo: Repo): string[] {
  if (!repo.groups.includes(GROUP)) return [];
  const root = join(repo.root, GROUP);
  const skills = readdirSync(root)
    .filter((entry) => entry.startsWith("storytold-"))
    .filter((entry) => {
      try {
        return lstatSync(join(root, entry)).isDirectory();
      } catch {
        return false;
      }
    })
    .sort();
  const out: string[] = [];
  if (skills.length !== 16) out.push(`${GROUP}: expected 16 skill directories, found ${skills.length}`);
  const manifests = countManifests(root);
  if (manifests !== 16) out.push(`${GROUP}: expected 16 independent skill manifests, found ${manifests}`);
  for (const skill of skills) checkSkill(repo.root, skill, out);
  walk(root, root, skills, out);
  return out;
}
