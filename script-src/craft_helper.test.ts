// Port fidelity fixtures for storytold-craft/tools/{capture_capabilities,run_example}.py.
import { afterEach, beforeEach, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, statSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "./craft_helper.js";

// Most cases start child processes; bun test's 5 s default is too tight on a loaded machine.
setDefaultTimeout(20_000);

let root = "";
let skill = "";
let profile = "";
let recipe = "";
let mock = "";

const MOCK = `
import { writeFileSync } from "node:fs";
const [mode, ...args] = process.argv.slice(2);
if (mode === "catalog") {
  process.stdout.write(JSON.stringify({ arguments: args }) + "\\n");
} else if (mode === "fail") {
  process.stderr.write("mock failure\\n");
  process.exit(7);
} else if (mode === "sleep") {
  setTimeout(() => process.exit(0), 30_000);
} else if (mode === "flood") {
  process.stdout.write("x".repeat(100_000));
  setTimeout(() => process.exit(0), 30_000);
} else if (mode === "write") {
  writeFileSync(args[0], "result");
} else if (mode === "mcp") {
  let pending = "";
  process.stdin.on("data", (chunk) => {
    pending += chunk;
    while (pending.includes("\\n")) {
      const end = pending.indexOf("\\n");
      const request = JSON.parse(pending.slice(0, end));
      pending = pending.slice(end + 1);
      if (!("id" in request)) continue;
      let result;
      if (request.method === "initialize") {
        result = { protocolVersion: "2025-06-18", capabilities: { tools: {}, resources: {} }, serverInfo: { name: "mock", version: "1" } };
      } else if (request.method === "tools/list") {
        result = { tools: [{ name: "inspect", inputSchema: { type: "object" } }] };
      } else if (request.method === "resources/list") {
        result = { resources: [] };
      } else if (request.method === "resources/templates/list") {
        result = { resourceTemplates: [] };
      } else {
        throw new Error("unexpected method " + request.method);
      }
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }) + "\\n");
    }
  });
} else {
  throw new Error("unexpected mode " + mode);
}
`;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "craft-helper-test-"));
  skill = join(root, "skill");
  mkdirSync(join(skill, "assets"), { recursive: true });
  profile = join(skill, "assets", "runtime-profile.json");
  recipe = join(skill, "assets", "cli-example.json");
  mock = join(root, "mock.js");
  writeFileSync(mock, MOCK);
  writeProfile("catalog");
  writeRecipe("write");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function writeProfile(mode: string, extra: Record<string, unknown> = {}): void {
  writeFileSync(profile, JSON.stringify({
    app: "mock",
    operator_cli_verified: true,
    catalog_argv: [[mock, mode, "$(touch NEVER)", "a b"]],
    mcp_argv: [mock, "mcp"],
    ...extra,
  }));
}

function writeRecipe(mode: string, extra: Record<string, unknown> = {}): void {
  writeFileSync(recipe, JSON.stringify({
    app: "mock",
    input_required: false,
    steps: [{ name: "one", argv: [mock, mode, "@OUT@/result.txt"] }],
    expected_outputs: [{ path: "result.txt", kind: "file" }],
    ...extra,
  }));
}

function capture(out: string, extra: string[] = []) {
  return run([
    "capture-capabilities", "--skill-dir", skill, "--binary", process.execPath, "--out", out, ...extra,
  ], "craft_helper.js");
}

function example(out: string, extra: string[] = []) {
  return run([
    "run-example", "--skill-dir", skill, "--binary", process.execPath, "--out", out, ...extra,
  ], "craft_helper.js");
}

function jsonAt(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

test("capture-capabilities plans without launching or creating its output directory", async () => {
  const out = join(root, "capture-plan");
  const result = await capture(out);
  expect(result).toEqual({
    code: 0,
    stderr: "",
    stdout: `${JSON.stringify({
      app: "mock",
      cli_commands: [[process.execPath, mock, "catalog", "$(touch NEVER)", "a b"]],
      mcp_command: null,
      warning: "Native code execution; not an OS sandbox. No tools/call or resources/read.",
    }, null, 2)}\n`,
  });
  expect(existsSync(out)).toBe(false);
  expect(existsSync(join(root, "NEVER"))).toBe(false);
});

test("capture-capabilities executes trusted catalog commands into a private report", async () => {
  const out = join(root, "capture");
  const result = await capture(out, ["--execute"]);
  expect(result.code).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.stdout).toBe(`${join(out, "report.json")}\n`);
  const report = jsonAt(join(out, "report.json"));
  expect(report.status).toBe("metadata_observed");
  expect((report.cli as Record<string, unknown>[])[0]).toMatchObject({
    argv: [process.execPath, mock, "catalog", "$(touch NEVER)", "a b"],
    returncode: 0,
    reason: null,
    status: "observed",
    stdout_file: "cli-01-stdout.log",
    stderr_file: "cli-01-stderr.log",
  });
  expect(JSON.parse(readFileSync(join(out, "cli-01-stdout.log"), "utf8"))).toEqual({ arguments: ["$(touch NEVER)", "a b"] });
  expect(statSync(join(out, "report.json")).mode & 0o777).toBe(0o600);
  expect(existsSync(join(root, "NEVER"))).toBe(false);
});

test("capture-capabilities preserves an empty trusted command argument", async () => {
  writeProfile("catalog", { catalog_argv: [[mock, "catalog", ""]] });
  const out = join(root, "empty-argument");
  expect((await capture(out, ["--execute"])).code).toBe(0);
  expect(JSON.parse(readFileSync(join(out, "cli-01-stdout.log"), "utf8"))).toEqual({ arguments: [""] });
});

test("capture-capabilities observes MCP initialize and metadata lists only", async () => {
  const out = join(root, "capture-mcp");
  const result = await capture(out, ["--execute", "--mcp", "--include-resources"]);
  expect(result.code).toBe(0);
  const mcp = (jsonAt(join(out, "report.json")).mcp ?? {}) as Record<string, unknown>;
  expect(mcp).toMatchObject({
    status: "metadata_observed",
    tools_call_sent: false,
    resources_read_sent: false,
    tools: [{ name: "inspect", inputSchema: { type: "object" } }],
    resources: [],
    resourceTemplates: [],
  });
  expect((mcp.initialize as Record<string, unknown>).protocolVersion).toBe("2025-06-18");
});

test("capture-capabilities records timeout and shared output-limit failures", async () => {
  writeProfile("sleep");
  const timed = join(root, "timed");
  expect((await capture(timed, ["--execute", "--timeout", "0.05"])).code).toBe(1);
  expect(((jsonAt(join(timed, "report.json")).cli as Record<string, unknown>[])[0]).reason).toBe("timeout");

  writeProfile("flood");
  // The output limit kills the child at once; a short --timeout could win against a slow start under load.
  const flooded = join(root, "flooded");
  expect((await capture(flooded, ["--execute", "--timeout", "15", "--max-bytes", "64"])).code).toBe(1);
  const entry = (jsonAt(join(flooded, "report.json")).cli as Record<string, unknown>[])[0] as Record<string, unknown>;
  expect(entry.reason).toBe("output_limit");
  expect(readFileSync(join(flooded, entry.stdout_file as string)).length + readFileSync(join(flooded, entry.stderr_file as string)).length).toBeLessThanOrEqual(64);
});

test("capture-capabilities refuses an existing output and an invalid profile", async () => {
  const out = join(root, "exists");
  mkdirSync(out);
  await expect(capture(out, ["--execute"])).resolves.toEqual({
    code: 2,
    stdout: "",
    stderr: "capture_capabilities: [Errno 17] File exists: '" + out + "'\n",
  });

  writeFileSync(profile, JSON.stringify({ operator_cli_verified: false }));
  const invalid = await capture(join(root, "invalid"));
  expect(invalid).toEqual({ code: 2, stdout: "", stderr: "capture_capabilities: No verified operator CLI in this product profile\n" });
});

test("capture-capabilities and run-example reject a missing app key", async () => {
  writeProfile("catalog", { app: undefined });
  expect(await capture(join(root, "profile-without-app"))).toEqual({ code: 2, stdout: "", stderr: "capture_capabilities: 'app'\n" });

  writeRecipe("write", { app: undefined });
  expect(await example(join(root, "recipe-without-app"))).toEqual({ code: 2, stdout: "", stderr: "run_example: 'app'\n" });
});

test("run-example records a missing expected output without a report error", async () => {
  writeRecipe("write", { expected_outputs: [{ path: "missing.txt", kind: "file" }] });
  const out = join(root, "missing-output");
  expect((await example(out, ["--execute"])).code).toBe(1);
  const report = jsonAt(join(out, "smoke-report.json"));
  expect(report.expected_outputs).toEqual([{ path: "missing.txt", kind: "file", nonempty: false }]);
  expect(report).not.toHaveProperty("error");
});

test("run-example plans first, then copies no input and records expected output", async () => {
  const planned = join(root, "example-plan");
  expect((await example(planned)).code).toBe(0);
  expect(existsSync(planned)).toBe(false);

  const out = join(root, "example");
  const result = await example(out, ["--execute"]);
  expect(result).toEqual({ code: 0, stdout: `${join(out, "smoke-report.json")}\n`, stderr: "" });
  const report = jsonAt(join(out, "smoke-report.json"));
  expect(report.status).toBe("smoke_executed");
  expect(report.expected_outputs).toEqual([{ path: "result.txt", kind: "file", nonempty: true }]);
  expect(readFileSync(join(out, "result.txt"), "utf8")).toBe("result");
});

test("run-example rejects a bad recipe and stops after a process error", async () => {
  writeRecipe("write", { steps: [] });
  expect(await example(join(root, "bad"))).toEqual({ code: 2, stdout: "", stderr: "run_example: Recipe must have steps\n" });

  writeRecipe("fail", { expected_outputs: [] });
  const out = join(root, "failed");
  expect((await example(out, ["--execute"])).code).toBe(1);
  const report = jsonAt(join(out, "smoke-report.json"));
  expect((report.steps as Record<string, unknown>[])).toHaveLength(1);
  expect((report.steps as Record<string, unknown>[])[0]).toMatchObject({ returncode: 7, reason: null });
});
