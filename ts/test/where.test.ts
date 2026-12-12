import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../skills.js";
import { cleanup, fixture, put } from "./lib/fixture.js";

const made: string[] = [];
afterAll(() => {
  cleanup();
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const URL = "https://github.com/Getty/skills.git";
const where = (dev: string, skill: string) => {
  const lines: string[] = [];
  const code = run(["where", skill, "--root", fixture(), "--dev", dev], (l) => lines.push(l));
  return { code, lines };
};

describe("where", () => {
  test("a skill no repo installs ends after the 'no repo' line and exits 0", () => {
    const dev = mkdtempSync(join(tmpdir(), "skills-dev-"));
    made.push(dev);
    const { code, lines } = where(dev, "one");
    expect(code).toBe(0);
    expect(lines.at(-1)).toBe(`  installed by: no repo under ${dev}`);
  });

  test("an installed skill lists the repo, its ref and how it got there", () => {
    const dev = mkdtempSync(join(tmpdir(), "skills-dev-"));
    made.push(dev);
    mkdirSync(join(dev, "a", ".git"), { recursive: true });
    put(dev, "a/.claude/skilletor.json", JSON.stringify({ sources: { getty: { git: URL, ref: "main" } }, install: { skills: ["one@getty"] } }));
    const { code, lines } = where(dev, "one");
    expect(code).toBe(0);
    expect(lines.at(-2)).toBe("  installed by:");
    expect(lines.at(-1)).toBe("     a  main  direct");
  });
});
