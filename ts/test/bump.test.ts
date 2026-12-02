import { afterAll, describe, expect, test } from "bun:test";
import { bump, nextVersion, stamp } from "../bump.js";
import { loadRepo } from "../model.js";
import { cleanup, fixture, put, read } from "./lib/fixture.js";

afterAll(cleanup);

const DATE = new Date("2026-12-24T10:11:12.345Z");

describe("bump", () => {
  test("computes the next version", () => {
    expect(nextVersion("1.2.3", "patch")).toBe("1.2.4");
    expect(nextVersion("1.2.3", "minor")).toBe("1.3.0");
    expect(nextVersion("1.2.3", "major")).toBe("2.0.0");
    expect(nextVersion("1.2.3", "1.5.0")).toBe("1.5.0");
    expect(() => nextVersion("1.2.3", "bigger")).toThrow("major, minor, patch or X.Y.Z");
  });

  test("stamps the date the way Changes has it", () => {
    expect(stamp(DATE)).toBe("2026-12-24 10:11:12Z");
  });

  test("changes the manifest version and stamps Changes, nothing else", () => {
    const root = fixture();
    const claudeBefore = read(root, ".claude-plugin/plugin.json");
    const manifestBefore = read(root, ".codex-plugin/plugin.json");
    const r = bump(loadRepo(root), "minor", DATE, true);
    expect(r).toMatchObject({ from: "1.2.3", to: "1.3.0", entries: 1 });
    expect(read(root, ".codex-plugin/plugin.json")).toBe(manifestBefore.replace('"1.2.3"', '"1.3.0"'));
    expect(read(root, ".claude-plugin/plugin.json")).toBe(claudeBefore);
    expect(read(root, "Changes")).toBe(
      "Revision history for skills\n\n{{$NEXT}}\n\n1.3.0    2026-12-24 10:11:12Z\n  - New skill three in beta.\n\n1.2.3    2026-01-01 00:00:00Z\n  - First.\n",
    );
  });

  test("a dry run writes nothing", () => {
    const root = fixture();
    const before = [read(root, "Changes"), read(root, ".codex-plugin/plugin.json")];
    bump(loadRepo(root), "patch", DATE, false);
    expect([read(root, "Changes"), read(root, ".codex-plugin/plugin.json")]).toEqual(before);
  });

  test("keeps the rest of the manifest byte for byte, escapes included", () => {
    const root = fixture();
    put(root, ".codex-plugin/plugin.json", '{\n  "description": "a \\u2014 b",\n  "version": "1.2.3",\n  "skills": []\n}\n');
    bump(loadRepo(root), "patch", DATE, true);
    expect(read(root, ".codex-plugin/plugin.json")).toBe('{\n  "description": "a \\u2014 b",\n  "version": "1.2.4",\n  "skills": []\n}\n');
  });

  test("refuses an empty {{$NEXT}} and changes nothing", () => {
    const root = fixture();
    put(root, "Changes", "Revision history for skills\n\n{{$NEXT}}\n\n1.2.3    2026-01-01 00:00:00Z\n  - First.\n");
    const before = read(root, ".codex-plugin/plugin.json");
    expect(() => bump(loadRepo(root), "patch", DATE, true)).toThrow("no entries under {{$NEXT}}");
    expect(read(root, ".codex-plugin/plugin.json")).toBe(before);
  });

  test("refuses a version that is not newer", () => {
    const root = fixture();
    expect(() => bump(loadRepo(root), "1.2.3", DATE, true)).toThrow("not newer");
    expect(() => bump(loadRepo(root), "1.0.0", DATE, true)).toThrow("not newer");
  });

  test("refuses when Changes and the manifest disagree", () => {
    const root = fixture();
    put(root, ".codex-plugin/plugin.json", read(root, ".codex-plugin/plugin.json").replace("1.2.3", "1.2.9"));
    expect(() => bump(loadRepo(root), "patch", DATE, true)).toThrow("latest release is 1.2.3");
  });

  test("refuses a Changes without {{$NEXT}}", () => {
    const root = fixture();
    put(root, "Changes", "Revision history for skills\n\n1.2.3    2026-01-01 00:00:00Z\n  - First.\n");
    expect(() => bump(loadRepo(root), "patch", DATE, true)).toThrow("no {{$NEXT}} line");
  });
});
