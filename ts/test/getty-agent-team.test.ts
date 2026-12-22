import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const skill = readFileSync(join(import.meta.dir, "../../authoring/getty-agent-team/SKILL.md"), "utf8");
const answerSheet = skill.match(/^## Answer sheet\n\n(?<body>[\s\S]*?)^\| roles \|/m)?.groups?.body;

if (answerSheet === undefined) throw new Error("getty-agent-team: no Answer sheet before roles table");

test("getty-agent-team opts out of settings guards without permission lists", () => {
  expect(answerSheet).toContain("- settings_guard: none");
  expect(answerSheet).not.toMatch(/^\s*-\s+permissions\.(?:ask|deny|allow):/m);
  expect(answerSheet).not.toMatch(/^\s*-\s+allow(?:list)?:/m);
});

test("getty-agent-team recognizes a hub by name and role, not by its path", () => {
  const hubLines = answerSheet.split("\n").filter((line) => line.includes("Getty hub"));
  expect(hubLines.map((line) => line.split(" when ")[0])).toEqual(["- committer", "- headless"]);
  const conditions = hubLines.map((line) => line.match(/"([^"]+)"/)?.[1]);
  expect(conditions[1]).toBe(conditions[0]!);
  expect(conditions[0]).toContain("<domain>-developer");
  expect(conditions[0]).not.toContain("~/");
});
