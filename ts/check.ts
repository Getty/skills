// `skills check`: every skill in all the places it must be listed. One line per problem,
// worded like the removed Perl bin/check-listings; the lines below it are additions.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { checkPackages } from "./packages.js";
import { checkScripts } from "./scripts.js";
import { checkStorytoldCollection } from "./storytold.js";
import { type Manifest, type Repo, slurp, version } from "./model.js";

/** The file with the "Every skill" tables; the group table stays in README.md. */
export const SKILLS_DOC = "docs/skills.md";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface Checked {
  problems: string[];
  skills: number;
  groups: number;
}

function checkManifest(repo: Repo, m: Manifest, out: string[]): void {
  if (m.error) {
    out.push(`${m.file}: ${m.error}`);
    return;
  }
  if (!Array.isArray(m.data?.skills)) out.push(`${m.file}: no "skills" array`);
  const seen = new Set<string>();
  for (const entry of m.skills) {
    if (seen.has(entry)) out.push(`${m.file}: lists '${entry}' twice`);
    seen.add(entry);
    if (!existsSync(join(repo.root, entry, "SKILL.md"))) out.push(`${m.file}: lists '${entry}', which has no SKILL.md`);
  }
}

export function check(repo: Repo): Checked {
  const out: string[] = [];
  const root = slurp(join(repo.root, "README.md"));
  // the "Every skill" tables live in docs/skills.md; a missing file reports every skill
  const everyFile = join(repo.root, SKILLS_DOC);
  const every = existsSync(everyFile) ? slurp(everyFile) : "";
  const listed = {
    claude: new Set(repo.claude.skills),
    codex: new Set(repo.codex.skills),
  };

  for (const group of repo.groups) {
    const skills = repo.skills.filter((s) => s.group === group);

    // 2. the group table row of README.md, with the right count
    const row = new RegExp(`^\\|\\s*\\[${esc(group)}\\]\\(${esc(group)}/README\\.md\\)\\s*\\|\\s*(\\d+)\\s*\\|`, "m").exec(root);
    if (!row) out.push(`README.md: no group table row for '${group}'`);
    else if (Number(row[1]) !== skills.length) {
      out.push(`README.md: group table says ${row[1]} for '${group}', found ${skills.length}`);
    }

    const groupReadme = slurp(join(repo.root, group, "README.md"));
    for (const skill of skills) {
      const name = skill.name;
      // 1. an entry in the group README
      if (!new RegExp(`^#{2,3}\\s+\\[${esc(name)}\\]\\(${esc(name)}/SKILL\\.md\\)`, "m").test(groupReadme)) {
        out.push(`${group}/README.md: no entry for '${name}'`);
      }
      // 3. a row in the "Every skill" table of docs/skills.md, linked relative to docs/
      if (!new RegExp(`\\[${esc(name)}\\]\\(\\.\\./${esc(group)}/${esc(name)}/SKILL\\.md\\)`).test(every)) {
        out.push(`${SKILLS_DOC}: '${name}' missing from the Every-skill table`);
      }
      // 4. both manifests
      if (!listed.claude.has(`./${group}/${name}`)) out.push(`${repo.claude.file}: does not list '${group}/${name}'`);
      if (!listed.codex.has(`./${group}/${name}`)) out.push(`${repo.codex.file}: does not list '${group}/${name}'`);
      // the frontmatter name must match the directory
      if (skill.frontName === undefined || skill.frontName !== name) {
        out.push(`${group}/${name}/SKILL.md: frontmatter name '${skill.frontName ?? "(none)"}' does not match the directory`);
      }
      // additions: description, hardlink counter
      if (!skill.description) out.push(`${group}/${name}/SKILL.md: frontmatter has no description`);
      if (skill.links > 1) {
        out.push(`${group}/${name}/SKILL.md: link count ${skill.links}, a manage-skills hardlink survived (skill getty-skill-library, "Old pattern")`);
      }
    }
  }

  // additions: the manifests themselves
  checkManifest(repo, repo.claude, out);
  checkManifest(repo, repo.codex, out);
  if (repo.claude.data && "version" in repo.claude.data) {
    out.push(`${repo.claude.file}: carries a version; the Claude Code plugin takes it from the commit (CLAUDE.md)`);
  }
  const v = version(repo);
  if (repo.codex.data && v === undefined) out.push(`${repo.codex.file}: no version`);
  if (v !== undefined) {
    const changes = existsSync(join(repo.root, "Changes")) ? slurp(join(repo.root, "Changes")) : "";
    const top = /^(\d+\.\d+\.\d+)[ \t]/m.exec(changes)?.[1];
    if (top !== undefined && top !== v) out.push(`Changes: latest release is ${top}, ${repo.codex.file} says ${v}`);
  }
  out.push(...checkScripts(repo));
  out.push(...checkStorytoldCollection(repo));
  out.push(...checkPackages(repo));
  return { problems: out, skills: repo.skills.length, groups: repo.groups.length };
}
