// The repository as the manager sees it: groups (directories with a README.md), their
// skills (<group>/<skill>/SKILL.md), the two plugin manifests, bundles and the version.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export interface Skill {
  group: string;
  name: string;
  /** "<group>/<name>", the form the manifests list as "./<group>/<name>". */
  path: string;
  /** The `name` of the frontmatter, undefined when there is none. */
  frontName: string | undefined;
  description: string | undefined;
  /** Hard-link count of SKILL.md: above 1 means a manage-skills link survived. */
  links: number;
}

export interface Manifest {
  file: string;
  /** undefined when the file is missing or not JSON. */
  data: { version?: unknown; skills?: unknown } | undefined;
  error: string | undefined;
  skills: string[];
}

export interface Repo {
  root: string;
  groups: string[];
  skills: Skill[];
  claude: Manifest;
  codex: Manifest;
  bundles: Record<string, Bundle>;
}

export interface Bundle {
  name: string;
  skills: string[];
  rules: string[];
  bundles: string[];
}

export const CLAUDE_MANIFEST = ".claude-plugin/plugin.json";
export const CODEX_MANIFEST = ".codex-plugin/plugin.json";

export function slurp(file: string): string {
  return readFileSync(file, "utf8");
}

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** The frontmatter block between the first two `---` lines, undefined when there is none. */
export function frontmatter(text: string): string | undefined {
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  return m ? m[1] : undefined;
}

/** One scalar key of a frontmatter block; quotes are stripped, a folded value is not followed. */
export function frontValue(block: string, key: string): string | undefined {
  const m = new RegExp(`^${key}:[ \\t]*(.*?)[ \\t]*$`, "m").exec(block);
  if (!m) return undefined;
  let v = m[1] ?? "";
  if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
  return v;
}

function readManifest(root: string, file: string): Manifest {
  const full = join(root, file);
  if (!existsSync(full)) return { file, data: undefined, error: "missing", skills: [] };
  try {
    const data = JSON.parse(slurp(full));
    const skills = Array.isArray(data?.skills) ? data.skills.filter((s: unknown) => typeof s === "string") : [];
    return { file, data, error: undefined, skills };
  } catch (e) {
    return { file, data: undefined, error: `not valid JSON (${(e as Error).message})`, skills: [] };
  }
}

/** Subset of skilletor's bundle YAML: `skills:`, `rules:`, `bundles:` as block or flow lists. */
export function parseBundle(name: string, text: string): Bundle {
  const out: Bundle = { name, skills: [], rules: [], bundles: [] };
  let key: string | undefined;
  const clean = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, "$2");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "");
    const k = /^([a-z]+):\s*(.*)$/.exec(line);
    if (k) {
      key = k[1];
      const rest = (k[2] ?? "").trim();
      if (key === "skills" || key === "rules" || key === "bundles") {
        if (rest.startsWith("[")) {
          for (const item of rest.replace(/^\[|\]$/g, "").split(",")) if (item.trim()) out[key].push(clean(item));
          key = undefined;
        }
      }
      continue;
    }
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && (key === "skills" || key === "rules" || key === "bundles")) out[key].push(clean(item[1] ?? ""));
  }
  return out;
}

export function loadRepo(root: string): Repo {
  if (!existsSync(join(root, "README.md")) || !isDir(join(root, ".claude-plugin"))) {
    throw new Error(`${root} is not the skills repository (no README.md or .claude-plugin/)`);
  }
  const groups: string[] = [];
  const skills: Skill[] = [];
  const entries = readdirSync(root).filter((n) => !n.startsWith(".") && n !== "node_modules").sort();
  for (const g of entries) {
    if (!isDir(join(root, g)) || !existsSync(join(root, g, "README.md"))) continue;
    groups.push(g);
    for (const s of readdirSync(join(root, g)).sort()) {
      const file = join(root, g, s, "SKILL.md");
      if (!existsSync(file)) continue;
      const block = frontmatter(slurp(file));
      skills.push({
        group: g,
        name: s,
        path: `${g}/${s}`,
        frontName: block === undefined ? undefined : frontValue(block, "name"),
        description: block === undefined ? undefined : frontValue(block, "description"),
        links: statSync(file).nlink,
      });
    }
  }
  const bundles: Record<string, Bundle> = {};
  const bdir = join(root, "bundles");
  if (isDir(bdir)) {
    for (const f of readdirSync(bdir).sort()) {
      if (f.endsWith(".yaml")) bundles[f.slice(0, -5)] = parseBundle(f.slice(0, -5), slurp(join(bdir, f)));
    }
  }
  return {
    root,
    groups,
    skills,
    claude: readManifest(root, CLAUDE_MANIFEST),
    codex: readManifest(root, CODEX_MANIFEST),
    bundles,
  };
}

export function version(repo: Repo): string | undefined {
  const v = repo.codex.data?.version;
  return typeof v === "string" ? v : undefined;
}
