// `skills consumers`: which repos under ~/dev install what from this repository and at which
// ref, read from their .claude/skilletor.json the way bin/abr-matrix reads the runtime's
// consumers. Working tree by default, `--origin` reads origin/<default branch> without
// touching the tree.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { type Repo, slurp } from "./model.js";

export interface Consumer {
  repo: string;
  /** The ref of the source, undefined when it follows the default branch. */
  ref: string | undefined;
  /** Source name in that repo's config ("getty"). */
  source: string;
  /** Resolved skill -> how it got there ("direct", "pattern x-*", "bundle b"). */
  via: Map<string, string>;
  rules: Set<string>;
  /** Named things this repository does not have. A problem. */
  missing: string[];
  /** Patterns and bundles that resolve to nothing. */
  warnings: string[];
}

const SOURCE_URL = /github\.com[/:]Getty\/skills(?:\.git)?\/?$/i;

function git(dir: string, ...args: string[]): string | undefined {
  const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout : undefined;
}

function configText(dir: string, origin: boolean): string | undefined {
  if (!origin) {
    const file = join(dir, ".claude/skilletor.json");
    return existsSync(file) ? slurp(file) : undefined;
  }
  const head = git(dir, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")?.trim() ?? "origin/main";
  return git(dir, "show", `${head}:.claude/skilletor.json`);
}

const globRe = (p: string) => new RegExp(`^${p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);

interface Spec {
  type: string | undefined;
  pattern: string;
  source: string;
}

function parseSpec(raw: string, defaultType: string): Spec | undefined {
  const at = raw.lastIndexOf("@");
  if (at < 1) return undefined;
  let head = raw.slice(0, at);
  let type: string | undefined = defaultType;
  const colon = head.indexOf(":");
  if (colon > 0 && ["skill", "agent", "rule", "bundle"].includes(head.slice(0, colon))) {
    type = head.slice(0, colon);
    head = head.slice(colon + 1);
  }
  return { type, pattern: head, source: raw.slice(at + 1) };
}

function ruleNames(repo: Repo): string[] {
  const dir = join(repo.root, "rules");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)) : [];
}

function expand(repo: Repo, c: Consumer, spec: Spec, rules: string[], trail: string[]): void {
  const names = repo.skills.map((s) => s.name);
  const label = spec.pattern;
  const how = trail.length ? `bundle ${trail.join(" > ")}` : spec.pattern.includes("*") ? `pattern ${label}` : "direct";
  if (spec.type === "bundle") {
    const b = repo.bundles[spec.pattern];
    if (!b) return void c.missing.push(`bundle ${spec.pattern}`);
    if (trail.includes(b.name)) return void c.warnings.push(`bundle cycle at ${b.name}`);
    const next = [...trail, b.name];
    for (const n of b.skills) expand(repo, c, { type: "skill", pattern: n, source: spec.source }, rules, next);
    for (const n of b.rules) expand(repo, c, { type: "rule", pattern: n, source: spec.source }, rules, next);
    for (const n of b.bundles) expand(repo, c, { type: "bundle", pattern: n, source: spec.source }, rules, next);
    return;
  }
  if (spec.type === "rule") {
    const hits = rules.filter((n) => globRe(spec.pattern).test(n));
    if (!hits.length) (spec.pattern.includes("*") ? c.warnings : c.missing).push(`rule ${spec.pattern}`);
    for (const h of hits) c.rules.add(h);
    return;
  }
  if (spec.type !== "skill") return;
  const hits = names.filter((n) => globRe(spec.pattern).test(n));
  if (!hits.length) (spec.pattern.includes("*") ? c.warnings : c.missing).push(`skill ${spec.pattern}`);
  for (const h of hits) if (!c.via.has(h)) c.via.set(h, how);
}

/** What one skilletor.json asks of this repository; undefined when it names no Getty/skills source. */
export function readConsumer(repo: Repo, name: string, text: string): Consumer | undefined {
  let cfg: any;
  try {
    cfg = JSON.parse(text);
  } catch {
    return undefined;
  }
  const sources = cfg?.sources ?? {};
  const own = Object.entries<any>(sources).find(([, s]) => typeof s?.git === "string" && SOURCE_URL.test(s.git));
  if (!own) return undefined;
  const [source, def] = own;
  const c: Consumer = {
    repo: name,
    ref: typeof def.ref === "string" ? def.ref : undefined,
    source,
    via: new Map(),
    rules: new Set(),
    missing: [],
    warnings: [],
  };
  const rules = ruleNames(repo);
  const lists: [string, string][] = [["skills", "skill"], ["bundles", "bundle"], ["rules", "rule"]];
  for (const [key, type] of lists) {
    for (const item of cfg?.install?.[key] ?? []) {
      const raw = typeof item === "string" ? item : typeof item?.[type] === "string" ? item[type] : undefined;
      if (raw === undefined) continue;
      const spec = parseSpec(raw, type);
      if (spec && spec.source === source) expand(repo, c, spec, rules, []);
    }
  }
  return c;
}

export function scanConsumers(repo: Repo, devDir: string, origin: boolean): Consumer[] {
  const out: Consumer[] = [];
  for (const name of readdirSync(devDir).sort()) {
    const dir = join(devDir, name);
    if (dir === repo.root || !existsSync(join(dir, ".git"))) continue;
    try {
      if (!statSync(dir).isDirectory()) continue;
    } catch {
      continue;
    }
    const text = configText(dir, origin);
    const c = text === undefined ? undefined : readConsumer(repo, name, text);
    if (c) out.push(c);
  }
  return out;
}
