// `skills bump`: the release edit and nothing else. It changes the version in
// .codex-plugin/plugin.json and stamps `{{$NEXT}}` in Changes, as `git show 7adafe5` did by
// hand. It does not commit and does not tag; the tag is the hub's decision.
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { CODEX_MANIFEST, type Repo, slurp, version } from "./model.js";

const VERSION = /^\d+\.\d+\.\d+$/;

export function nextVersion(current: string, how: string): string {
  if (VERSION.test(how)) return how;
  const [maj, min, pat] = current.split(".").map(Number) as [number, number, number];
  if (how === "major") return `${maj + 1}.0.0`;
  if (how === "minor") return `${maj}.${min + 1}.0`;
  if (how === "patch") return `${maj}.${min}.${pat + 1}`;
  throw new Error(`bump takes major, minor, patch or X.Y.Z, not '${how}'`);
}

const newer = (a: string, b: string) => {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

export function stamp(date: Date): string {
  return date.toISOString().replace(/\.\d+Z$/, "Z").replace("T", " ");
}

export interface BumpResult {
  from: string;
  to: string;
  stamp: string;
  entries: number;
}

/** Computes both edits first; writes nothing unless `write`. Throws with the reason on any refusal. */
export function bump(repo: Repo, how: string, date: Date, write: boolean): BumpResult {
  const from = version(repo);
  if (from === undefined || !VERSION.test(from)) throw new Error(`${CODEX_MANIFEST}: no X.Y.Z version to bump`);
  const to = nextVersion(from, how);
  if (!newer(to, from)) throw new Error(`${to} is not newer than ${from}`);

  const manifestFile = join(repo.root, CODEX_MANIFEST);
  const manifest = slurp(manifestFile);
  const hits = manifest.match(/^(\s*"version":\s*)"[^"]*"/gm) ?? [];
  if (hits.length !== 1) throw new Error(`${CODEX_MANIFEST}: expected one top-level "version" line, found ${hits.length}`);
  const manifestNext = manifest.replace(/^(\s*"version":\s*)"[^"]*"/m, `$1"${to}"`);

  const changesFile = join(repo.root, "Changes");
  const changes = slurp(changesFile);
  const marker = /^\{\{\$NEXT\}\}[ \t]*$/m.exec(changes);
  if (!marker) throw new Error("Changes: no {{$NEXT}} line");
  const top = /^(\d+\.\d+\.\d+)[ \t]/m.exec(changes)?.[1];
  if (top !== from) throw new Error(`Changes: latest release is ${top ?? "(none)"}, ${CODEX_MANIFEST} says ${from}`);
  const after = changes.slice(marker.index + marker[0].length);
  const section = after.slice(0, after.search(/^\d+\.\d+\.\d+[ \t]/m));
  const entries = (section.match(/^\s+- /gm) ?? []).length;
  if (entries === 0) throw new Error("Changes: no entries under {{$NEXT}}, nothing to release");
  const line = `${to}    ${stamp(date)}`;
  const changesNext = changes.slice(0, marker.index + marker[0].length) + `\n\n${line}` + after;

  if (write) {
    writeFileSync(manifestFile, manifestNext);
    writeFileSync(changesFile, changesNext);
  }
  return { from, to, stamp: line, entries };
}
