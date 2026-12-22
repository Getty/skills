import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../skills.js";
import { cleanup, fixture, put } from "./lib/fixture.js";

afterAll(cleanup);

const installer = (version: string) => `# >>> getty-bun pin: generated, do not edit >>>
# version ${version}
# <<< getty-bun pin <<<
`;

function launcherPinWorkflow(text: string): string {
  const match = /      - name: Warn when the latest launcher Bun pin changes\n        run: \|\n((?:          .*\n)+)/.exec(text);
  if (match?.[1] === undefined) throw new Error("could not find launcher pin workflow step");
  return match[1].replace(/^          /gm, "");
}

function runWorkflowWithPartialDownload(root: string, script: string) {
  const fakeBin = join(root, "fake-bin");
  const calls = join(root, "skills-calls");
  mkdirSync(fakeBin);
  put(root, "fake-bin/curl", `#!/bin/sh
printf '%s\\n' '# >>> getty-bun pin: generated, do not edit >>>'
printf '%s\\n' '# version 1.4.5'
exit 1
`);
  put(root, "bin/skills", `#!/bin/sh
printf '%s\\n' "$*" > "$CALLS"
if grep -qx '# version 1.4.5' "$2"; then
  printf '%s\\n' 'latest launcher Bun pin 1.4.5 matches package.json'
else
  printf '%s\\n' '::warning::could not read a Bun pin from the downloaded agent-bun-runtime installer'
fi
`);
  chmodSync(join(fakeBin, "curl"), 0o755);
  chmodSync(join(root, "bin/skills"), 0o755);
  const result = spawnSync("sh", ["-c", script], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, CALLS: calls, PATH: `${fakeBin}:${process.env.PATH ?? ""}` },
  });
  return { calls: existsSync(calls) ? readFileSync(calls, "utf8") : "", status: result.status, stdout: result.stdout };
}

function command(root: string, text: string | undefined) {
  put(root, "package.json", JSON.stringify({ gettyBun: { contractVersion: 1, bunVersion: "1.4.5" } }) + "\n");
  const file = join(root, "downloaded-install.sh");
  if (text !== undefined) put(root, "downloaded-install.sh", text);
  const lines: string[] = [];
  try {
    return { code: run(["check-launcher-pin", file, "--root", root], (line) => lines.push(line)), lines };
  } catch (error) {
    return { code: 1, lines: [(error as Error).message] };
  }
}

describe("check-launcher-pin", () => {
  test("reports a matching installer pin without a warning", () => {
    expect(command(fixture(), installer("1.4.5"))).toEqual({ code: 0, lines: ["latest launcher Bun pin 1.4.5 matches package.json"] });
  });

  test("warns but succeeds when the latest installer pin drifts", () => {
    expect(command(fixture(), installer("1.5.0"))).toEqual({
      code: 0,
      lines: ["::warning::latest agent-bun-runtime launcher pins Bun 1.5.0, but package.json pins 1.4.5"],
    });
  });

  test("warns but succeeds when the downloaded installer has no parseable pin", () => {
    expect(command(fixture(), "#!/bin/sh\n# no generated pin block\n")).toEqual({
      code: 0,
      lines: ["::warning::could not read a Bun pin from the downloaded agent-bun-runtime installer"],
    });
  });

  test("warns but succeeds when the downloaded installer is unavailable", () => {
    expect(command(fixture(), undefined)).toEqual({
      code: 0,
      lines: ["::warning::could not read the downloaded agent-bun-runtime installer"],
    });
  });

  // Starts a shell with child scripts: more than 5 s is possible on a loaded machine.
  test("CI warns and skips the parser after a partial failed installer download", async () => {
    const workflow = await Bun.file(new URL("../../.github/workflows/ci.yml", import.meta.url)).text();
    const result = runWorkflowWithPartialDownload(fixture(), launcherPinWorkflow(workflow));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("::warning::could not download the latest agent-bun-runtime installer; skipped launcher Bun pin check");
    expect(result.stdout).not.toContain("matches package.json");
    expect(result.calls).toBe("");
  }, 20_000);
});
