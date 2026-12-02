import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRepo } from "../model.js";
import { readConsumer, scanConsumers } from "../consumers.js";
import { cleanup, fixture, put } from "./lib/fixture.js";

afterAll(cleanup);

const URL = "https://github.com/Getty/skills.git";
const config = (install: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ sources: { getty: { git: URL, ...extra }, other: { git: "https://github.com/Getty/karr.git" } }, install });
const read = (text: string) => readConsumer(loadRepo(fixture()), "x", text)!;

describe("consumers", () => {
  test("a direct skill, with the ref of the source", () => {
    const c = read(config({ skills: ["one@getty", "elsewhere@other"] }, { ref: "v1.0.0" }));
    expect([...c.via]).toEqual([["one", "direct"]]);
    expect(c.ref).toBe("v1.0.0");
    expect(c.missing).toEqual([]);
  });

  test("a bundle brings its skills, rules and nested bundles, and a pattern its matches", () => {
    const c = read(config({ bundles: ["house@getty"] }));
    expect(Object.fromEntries(c.via)).toEqual({ one: "bundle house", three: "bundle house", two: "bundle house > base" });
    expect([...c.rules]).toEqual(["r-one"]);
  });

  test("typed and object forms, patterns, and the bundle prefix in the skills list", () => {
    const c = read(config({ skills: [{ skill: "thr*@getty" }, "bundle:base@getty", "skill:one@getty"] }));
    expect(Object.fromEntries(c.via)).toEqual({ three: "pattern thr*", two: "bundle base", one: "direct" });
  });

  test("a skill this repository no longer has is missing; a pattern that matches nothing is a warning", () => {
    const c = read(config({ skills: ["getty-bun-integration@getty", "zzz-*@getty"], bundles: ["gone@getty"] }));
    expect(c.missing).toEqual(["skill getty-bun-integration", "bundle gone"]);
    expect(c.warnings).toEqual(["skill zzz-*"]);
  });

  test("a config without the Getty/skills source is no consumer", () => {
    expect(readConsumer(loadRepo(fixture()), "x", JSON.stringify({ sources: { k: { git: "https://github.com/Getty/karr.git" } } }))).toBeUndefined();
    expect(readConsumer(loadRepo(fixture()), "x", "not json")).toBeUndefined();
  });

  test("scans the repos of a directory that have a .git and a skilletor.json", () => {
    const repo = loadRepo(fixture());
    const dev = mkdtempSync(join(tmpdir(), "skills-dev-"));
    for (const [name, cfg] of [["a", config({ skills: ["one@getty"] })], ["b", config({ skills: ["two@getty"] }, { ref: "main" })]] as const) {
      mkdirSync(join(dev, name, ".git"), { recursive: true });
      put(dev, `${name}/.claude/skilletor.json`, cfg);
    }
    put(dev, "no-git/.claude/skilletor.json", config({ skills: ["one@getty"] }));
    mkdirSync(join(dev, "plain", ".git"), { recursive: true });
    const found = scanConsumers(repo, dev, false);
    expect(found.map((c) => [c.repo, c.ref, [...c.via.keys()]])).toEqual([["a", undefined, ["one"]], ["b", "main", ["two"]]]);
    cleanupLater.push(dev);
  });
});

const cleanupLater: string[] = [];
afterAll(async () => {
  const { rmSync } = await import("node:fs");
  for (const d of cleanupLater) rmSync(d, { recursive: true, force: true });
});
