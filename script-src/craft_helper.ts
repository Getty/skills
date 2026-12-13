// Trusted native CLI metadata capture and authored smoke recipes. No shell, installs, tools/call, or resources/read.
import { spawn, type ChildProcess } from "node:child_process";
import { constants } from "node:os";
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

type Json = Record<string, unknown>;
type Captured = Json & {
  argv: string[];
  returncode: number | null;
  reason: string | null;
  elapsed_seconds: number;
  stdout: Buffer;
  stderr: Buffer;
};

const MAX_BYTES = 256 * 1024 * 1024;
const DEFAULT_MAX_BYTES = 16 * 1024 * 1024;
const encoder = new TextEncoder();

class ProbeError extends Error {}

const isObject = (value: unknown): value is Json => value !== null && typeof value === "object" && !Array.isArray(value);

function strictJson(text: string): unknown {
  return JSON.parse(text);
}

function digest(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function privateWrite(path: string, data: Uint8Array): void {
  const fd = openSync(path, "wx", 0o600);
  try {
    let offset = 0;
    while (offset < data.length) offset += writeSync(fd, data, offset, data.length - offset);
  } finally {
    closeSync(fd);
  }
}

function writeJson(path: string, value: unknown): void {
  privateWrite(path, encoder.encode(`${JSON.stringify(value, null, 2)}\n`));
}

function timestamp(): string {
  return new Date().toISOString().replace(/\.(\d{3})Z$/, ".$1000+00:00");
}

function validateLimits(timeout: number, maxBytes: number): void {
  if (!Number.isFinite(timeout) || timeout <= 0) throw new Error("timeout must be positive and finite");
  if (!Number.isInteger(maxBytes) || maxBytes < 64 || maxBytes > MAX_BYTES) throw new Error("max-bytes must be between 64 and 268435456");
}

function signalReturncode(signal: NodeJS.Signals | null): number | null {
  if (signal === null) return null;
  const number = constants.signals[signal];
  return number === undefined ? null : -number;
}

function stopProcess(child: ChildProcess): void {
  try {
    if (process.platform === "win32") child.kill("SIGKILL");
    else if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
  } catch {}
}

/** Capture both streams under one memory budget without a shell. */
export async function runBounded(argv: string[], options: { timeout?: number; maxBytes?: number; cwd?: string } = {}): Promise<Captured> {
  const timeout = options.timeout ?? 20;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  validateLimits(timeout, maxBytes);
  if (!argv.length || argv.some((arg) => arg.includes("\0"))) throw new Error("argv must be nonempty strings without NULs");

  const started = performance.now();
  const child = spawn(argv[0] as string, argv.slice(1), {
    cwd: options.cwd,
    detached: process.platform !== "win32",
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const captured = { stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
  let reason: string | null = null;
  let exited = false;
  let descendantTimer: ReturnType<typeof setTimeout> | undefined;

  const retain = (name: "stdout" | "stderr", chunk: Buffer): void => {
    const remaining = maxBytes - captured.stdout.length - captured.stderr.length;
    if (remaining > 0) captured[name] = Buffer.concat([captured[name], chunk.subarray(0, remaining)]);
    if (chunk.length > remaining && reason === null) {
      reason = "output_limit";
      stopProcess(child);
    }
  };
  child.stdout?.on("data", (chunk: Buffer) => retain("stdout", chunk));
  child.stderr?.on("data", (chunk: Buffer) => retain("stderr", chunk));

  const result = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolveResult, rejectResult) => {
    const timeoutTimer = setTimeout(() => {
      if (!exited && reason === null) {
        reason = "timeout";
        stopProcess(child);
      }
    }, timeout * 1000);
    child.once("error", (error) => {
      clearTimeout(timeoutTimer);
      if (descendantTimer) clearTimeout(descendantTimer);
      rejectResult(error);
    });
    child.once("exit", () => {
      exited = true;
      descendantTimer = setTimeout(() => {
        if (reason === null) reason = "descendant_kept_pipe_open";
        stopProcess(child);
      }, 500);
    });
    child.once("close", (code, signal) => {
      clearTimeout(timeoutTimer);
      if (descendantTimer) clearTimeout(descendantTimer);
      resolveResult({ code, signal });
    });
  });
  return {
    argv: [...argv],
    returncode: result.code ?? signalReturncode(result.signal),
    reason,
    elapsed_seconds: Math.round((performance.now() - started) * 1000) / 1_000_000,
    stdout: captured.stdout,
    stderr: captured.stderr,
  };
}

class Events {
  private readonly values: { kind: string; payload: unknown }[] = [];
  private waiter: ((event: { kind: string; payload: unknown }) => void) | undefined;

  put(event: { kind: string; payload: unknown }): void {
    if (this.waiter) {
      const resolveEvent = this.waiter;
      this.waiter = undefined;
      resolveEvent(event);
    } else this.values.push(event);
  }

  async next(timeout: number): Promise<{ kind: string; payload: unknown }> {
    if (this.values.length) return this.values.shift() as { kind: string; payload: unknown };
    return await new Promise((resolveEvent, rejectEvent) => {
      const timer = setTimeout(() => {
        this.waiter = undefined;
        rejectEvent(new ProbeError("queue timeout"));
      }, timeout);
      this.waiter = (event) => {
        clearTimeout(timer);
        resolveEvent(event);
      };
    });
  }
}

class McpWire {
  private readonly child: ChildProcess;
  private readonly events = new Events();
  private readonly raw = { stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
  private readonly closedPromise: Promise<void>;
  private resolveClosed!: () => void;
  private pending = Buffer.alloc(0);
  private frames = 0;
  private nextId = 0;
  private notificationCount = 0;
  private closed = false;
  private returncode: number | null = null;

  constructor(private readonly argv: string[], private readonly timeout: number, private readonly maxBytes: number) {
    validateLimits(timeout, maxBytes);
    this.child = spawn(argv[0] as string, argv.slice(1), {
      detached: process.platform !== "win32",
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.closedPromise = new Promise((resolveClosed) => {
      this.resolveClosed = resolveClosed;
    });
    this.child.on("error", (error) => this.events.put({ kind: "error", payload: String(error.message) }));
    this.child.on("close", (code, signal) => {
      this.returncode = code ?? signalReturncode(signal);
      this.resolveClosed();
    });
    this.child.stdout?.on("data", (chunk: Buffer) => this.readStdout(chunk));
    this.child.stdout?.on("end", () => {
      if (this.pending.length) this.events.put({ kind: "error", payload: "Unterminated or oversized MCP JSON line" });
      else this.events.put({ kind: "eof", payload: null });
    });
    this.child.stderr?.on("data", (chunk: Buffer) => this.retain("stderr", chunk));
  }

  private retain(name: "stdout" | "stderr", chunk: Buffer): boolean {
    const remaining = this.maxBytes - this.raw.stdout.length - this.raw.stderr.length;
    if (remaining > 0) this.raw[name] = Buffer.concat([this.raw[name], chunk.subarray(0, remaining)]);
    if (chunk.length > remaining) {
      this.events.put({ kind: "error", payload: "MCP capture output limit exceeded" });
      return false;
    }
    return true;
  }

  private readStdout(chunk: Buffer): void {
    if (!this.retain("stdout", chunk)) return;
    this.pending = Buffer.concat([this.pending, chunk]);
    while (true) {
      const end = this.pending.indexOf(0x0a);
      if (end < 0) return;
      const line = this.pending.subarray(0, end + 1);
      this.pending = this.pending.subarray(end + 1);
      this.frames++;
      if (this.frames > 4096) {
        this.events.put({ kind: "error", payload: "Too many MCP frames" });
        return;
      }
      this.events.put({ kind: "line", payload: line });
    }
  }

  send(value: Json): void {
    try {
      this.child.stdin?.write(`${JSON.stringify(value)}\n`);
    } catch (error) {
      throw new ProbeError(`MCP stdin unavailable: ${String((error as Error).message)}`);
    }
  }

  async request(method: string, params: Json): Promise<Json> {
    if (!new Set(["initialize", "tools/list", "resources/list", "resources/templates/list"]).has(method)) {
      throw new ProbeError("This client only permits metadata methods");
    }
    const id = ++this.nextId;
    this.send({ jsonrpc: "2.0", id, method, params });
    const deadline = performance.now() + this.timeout * 1000;
    while (true) {
      const remaining = deadline - performance.now();
      if (remaining <= 0) throw new ProbeError(`MCP timeout waiting for ${method}`);
      let event: { kind: string; payload: unknown };
      try {
        event = await this.events.next(remaining);
      } catch {
        throw new ProbeError(`MCP timeout waiting for ${method}`);
      }
      if (event.kind !== "line") throw new ProbeError(`MCP ${event.kind}: ${event.payload || "server closed stdout"}`);
      let message: unknown;
      try {
        message = strictJson(new TextDecoder("utf-8", { fatal: true }).decode(event.payload as Buffer));
      } catch {
        throw new ProbeError("Non-JSON or non-UTF-8 data on MCP stdout");
      }
      if (!isObject(message) || message.jsonrpc !== "2.0") throw new ProbeError("Invalid MCP JSON-RPC envelope");
      if ("method" in message) {
        if ("id" in message) {
          this.send({ jsonrpc: "2.0", id: message.id, error: { code: -32601, message: "Metadata probe offers no client-side tools" } });
          throw new ProbeError("Server requested an unoffered client capability");
        }
        if (++this.notificationCount > 1000) throw new ProbeError("MCP notification limit exceeded");
        continue;
      }
      if (message.id !== id) throw new ProbeError("Unexpected response id; refusing to mix sessions/results");
      if ("error" in message) throw new ProbeError(`MCP RPC error for ${method}: ${JSON.stringify(message.error)}`);
      if (!isObject(message.result)) throw new ProbeError("MCP result must be an object");
      return message.result;
    }
  }

  async pages(method: string, field: string, maxPages = 32): Promise<Json[]> {
    const items: Json[] = [];
    const cursors = new Set<string>();
    let cursor: string | undefined;
    for (let page = 0; page < maxPages; page++) {
      const result = await this.request(method, cursor === undefined ? {} : { cursor });
      const values = result[field];
      if (!Array.isArray(values) || values.some((value) => !isObject(value))) throw new ProbeError(`Invalid ${field} list`);
      items.push(...values);
      if (items.length > 20_000) throw new ProbeError("MCP item count limit exceeded");
      const next = result.nextCursor;
      if (next === undefined || next === null) return items;
      if (typeof next !== "string" || !next || cursors.has(next)) throw new ProbeError("Invalid or repeated pagination cursor");
      cursors.add(next);
      cursor = next;
    }
    throw new ProbeError("MCP pagination limit exceeded");
  }

  async close(): Promise<boolean> {
    if (this.closed) return false;
    this.closed = true;
    let forced = false;
    try {
      this.child.stdin?.end();
    } catch {}
    const exited = await Promise.race([
      this.closedPromise.then(() => true),
      new Promise<boolean>((resolveAfter) => setTimeout(() => resolveAfter(false), 1000)),
    ]);
    if (!exited) {
      forced = true;
      stopProcess(this.child);
      await Promise.race([
        this.closedPromise,
        new Promise<void>((resolveAfter) => setTimeout(resolveAfter, 500)),
      ]);
    }
    return forced;
  }

  snapshot(): { stdout: Buffer; stderr: Buffer; returncode: number | null } {
    return { stdout: this.raw.stdout, stderr: this.raw.stderr, returncode: this.returncode };
  }
}

async function probeMcp(argv: string[], timeout: number, maxBytes: number, includeResources: boolean): Promise<Json> {
  const wire = new McpWire(argv, timeout, maxBytes);
  const report: Json = { argv, status: "failed", tools_call_sent: false, resources_read_sent: false };
  try {
    const initialize = await wire.request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "storytold-skill-metadata-probe", version: "0.1.0" },
    });
    const version = initialize.protocolVersion;
    if (version !== "2025-06-18" && version !== "2025-03-26" && version !== "2024-11-05") throw new ProbeError(`Unimplemented negotiated protocol version: ${JSON.stringify(version)}`);
    wire.send({ jsonrpc: "2.0", method: "notifications/initialized" });
    report.initialize = initialize;
    const capabilities = initialize.capabilities ?? {};
    if (!isObject(capabilities) || !("tools" in capabilities)) throw new ProbeError("Server did not advertise a tools capability");
    const tools = await wire.pages("tools/list", "tools");
    const names = new Set<string>();
    for (const tool of tools) {
      const name = tool.name;
      if (typeof name !== "string" || !name || names.has(name)) throw new ProbeError("Missing or duplicate MCP tool name");
      if (!isObject(tool.inputSchema)) throw new ProbeError(`Tool ${name} has no object inputSchema`);
      names.add(name);
    }
    report.tools = tools;
    if (includeResources && "resources" in capabilities) {
      report.resources = await wire.pages("resources/list", "resources");
      report.resourceTemplates = await wire.pages("resources/templates/list", "resourceTemplates");
    }
    report.status = "metadata_observed";
  } catch (error) {
    if (error instanceof Error) report.error = error.message;
    else throw error;
  } finally {
    report.forced_shutdown = await wire.close();
    const raw = wire.snapshot();
    report.stdout = raw.stdout;
    report.stderr = raw.stderr;
    report.returncode = raw.returncode;
  }
  return report;
}

type Options = {
  skillDir: string;
  binary: string;
  out: string;
  timeout: number;
  maxBytes: number;
  execute: boolean;
  mcp: boolean;
  includeResources: boolean;
  input?: string;
};

function optionValue(args: string[], command: string): Options {
  const values: Partial<Options> = { timeout: command === "run-example" ? 120 : 20, maxBytes: DEFAULT_MAX_BYTES, execute: false, mcp: false, includeResources: false };
  for (let index = 0; index < args.length; index++) {
    const argument = args[index] as string;
    if (argument === "--execute") {
      values.execute = true;
      continue;
    }
    if (argument === "--mcp") {
      values.mcp = true;
      continue;
    }
    if (argument === "--include-resources") {
      values.includeResources = true;
      continue;
    }
    const [name, inline] = argument.split("=", 2);
    if (!new Set(["--skill-dir", "--binary", "--out", "--timeout", "--max-bytes", "--input"]).has(name as string)) throw new Error(`unrecognized arguments: ${argument}`);
    const value = inline ?? args[++index];
    if (value === undefined) throw new Error(`argument ${name}: expected one argument`);
    if (name === "--skill-dir") values.skillDir = value;
    else if (name === "--binary") values.binary = value;
    else if (name === "--out") values.out = value;
    else if (name === "--input") values.input = value;
    else if (name === "--timeout") {
      const parsed = Number(value);
      if (Number.isNaN(parsed)) throw new Error(`argument --timeout: invalid float value: '${value}'`);
      values.timeout = parsed;
    } else if (name === "--max-bytes") {
      if (!/^[+-]?\d+$/.test(value)) throw new Error(`argument --max-bytes: invalid int value: '${value}'`);
      values.maxBytes = Number(value);
    }
  }
  for (const required of ["skillDir", "binary", "out"] as const) if (values[required] === undefined) throw new Error(`the following arguments are required: --${required.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`);
  validateLimits(values.timeout as number, values.maxBytes as number);
  return values as Options;
}

function realFile(path: string, message: string): string {
  const result = realpathSync(resolve(path));
  if (!statSync(result).isFile()) throw new Error(message);
  return result;
}

function outputPath(path: string): string {
  return resolve(path);
}

function makeOutput(path: string): void {
  try {
    lstatSync(path);
    const error = Object.assign(new Error("exists"), { code: "EEXIST", path });
    throw error;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  mkdirSync(path, { mode: 0o700 });
}

function localTarget(root: string, value: unknown): string {
  if (typeof value !== "string") throw new Error("Expected output must be a relative path without parent traversal");
  if (isAbsolute(value) || value.split(/[\\/]/u).includes("..")) throw new Error("Expected output must be a relative path without parent traversal");
  const target = resolve(root, value);
  if (relative(resolve(root), target).startsWith(`..${sep}`) || relative(resolve(root), target) === "..") throw new Error("Expected output escapes working directory");
  return target;
}

function substitute(argv: unknown, replacements: Record<string, string>): string[] {
  if (!Array.isArray(argv) || !argv.length || argv.some((value) => typeof value !== "string" || value.includes("\0"))) throw new Error("Recipe argv must be a nonempty list of strings without NULs");
  return argv.map((argument) => {
    let result = argument as string;
    for (const [token, replacement] of Object.entries(replacements)) result = result.replaceAll(token, replacement);
    if (["@INPUT@", "@OUT@", "@ASSETS@"].some((token) => result.includes(token))) throw new Error("Unresolved recipe token");
    return result;
  });
}

function copyExclusive(source: string, destination: string): void {
  const input = openSync(source, "r");
  try {
    const output = openSync(destination, "wx", 0o600);
    try {
      const buffer = Buffer.alloc(1024 * 1024);
      let read = 0;
      while ((read = readSync(input, buffer, 0, buffer.length, null)) > 0) {
        let offset = 0;
        while (offset < read) offset += writeSync(output, buffer, offset, read - offset);
      }
    } finally {
      closeSync(output);
    }
  } finally {
    closeSync(input);
  }
}

function filesUnder(root: string): string[] {
  const result: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const path = resolve(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) result.push(path);
    }
  };
  walk(root);
  return result;
}

function streamLogs(root: string, prefix: string, entry: Captured & Json): void {
  for (const stream of ["stdout", "stderr"] as const) {
    const file = `${prefix}-${stream}.log`;
    privateWrite(resolve(root, file), entry[stream] as Buffer);
    delete entry[stream];
    entry[`${stream}_file`] = file;
  }
}

async function captureCapabilities(options: Options): Promise<RunResult> {
  const profilePath = resolve(realpathSync(resolve(options.skillDir)), "assets", "runtime-profile.json");
  const profile = strictJson(readFileSync(profilePath, "utf8"));
  if (!isObject(profile) || !profile.operator_cli_verified) throw new Error("No verified operator CLI in this product profile");
  const binary = realFile(options.binary, "binary must be a file");
  const catalog = profile.catalog_argv;
  if (!Array.isArray(catalog) || catalog.some((command) => !Array.isArray(command) || !command.length || command.some((argument) => typeof argument !== "string"))) throw new Error("Invalid catalog argv in trusted profile");
  const mcp = profile.mcp_argv;
  if (options.mcp && (!Array.isArray(mcp) || !mcp.length || mcp.some((argument) => typeof argument !== "string"))) throw new Error("No valid headless MCP argv in profile");
  if (!Object.hasOwn(profile, "app")) throw new Error("'app'");
  const app = profile.app;
  const commands = catalog.map((command) => [binary, ...(command as string[])]);
  const mcpCommand = options.mcp ? [binary, ...(mcp as string[])] : null;
  const plan = {
    app,
    cli_commands: commands,
    mcp_command: mcpCommand,
    warning: "Native code execution; not an OS sandbox. No tools/call or resources/read.",
  };
  if (!options.execute) return { code: 0, stdout: `${JSON.stringify(plan, null, 2)}\n`, stderr: "" };

  const out = outputPath(options.out);
  makeOutput(out);
  const report: Json = {
    schema: "storytold-capability-capture/1",
    app,
    captured_at: timestamp(),
    binary,
    binary_sha256: digest(binary),
    profile_sha256: digest(profilePath),
    execution_scope: "metadata discovery only; no creative operation tested",
    cli: [],
  };
  let failed = false;
  for (let index = 0; index < commands.length; index++) {
    const entry = await runBounded(commands[index] as string[], { timeout: options.timeout, maxBytes: options.maxBytes });
    streamLogs(out, `cli-${String(index + 1).padStart(2, "0")}`, entry as Captured & Json);
    entry.status = entry.returncode === 0 && entry.reason === null ? "observed" : "failed";
    failed ||= entry.status === "failed";
    (report.cli as unknown[]).push(entry);
  }
  if (mcpCommand) {
    const entry = await probeMcp(mcpCommand, options.timeout, options.maxBytes, options.includeResources);
    for (const stream of ["stdout", "stderr"] as const) {
      const file = `mcp-${stream}.log`;
      privateWrite(resolve(out, file), entry[stream] as Buffer);
      delete entry[stream];
      entry[`${stream}_file`] = file;
    }
    failed ||= entry.status !== "metadata_observed";
    report.mcp = entry;
  }
  report.status = failed ? "failed_or_partial" : "metadata_observed";
  report.output_files_sha256 = Object.fromEntries(filesUnder(out).map((path) => [basename(path), digest(path)]));
  const reportPath = resolve(out, "report.json");
  writeJson(reportPath, report);
  return { code: failed ? 1 : 0, stdout: `${reportPath}\n`, stderr: "" };
}

async function runExample(options: Options): Promise<RunResult> {
  const recipePath = resolve(realpathSync(resolve(options.skillDir)), "assets", "cli-example.json");
  const recipe = strictJson(readFileSync(recipePath, "utf8"));
  if (!isObject(recipe)) throw new Error("Recipe must have steps");
  const binary = realFile(options.binary, "binary must be a file");
  const out = outputPath(options.out);
  if (existsSync(out) || (() => { try { return lstatSync(out).isSymbolicLink(); } catch { return false; } })()) throw new Error("Output directory must not already exist");
  const source = options.input === undefined ? undefined : realFile(options.input, "input must be a regular file");
  if (recipe.input_required && source === undefined) throw new Error("This recipe requires --input FILE");
  const steps = recipe.steps;
  if (!Array.isArray(steps) || !steps.length) throw new Error("Recipe must have steps");
  const copied = source === undefined ? null : resolve(out, `source${extname(source)}`);
  const replacements: Record<string, string> = { "@OUT@": out, "@ASSETS@": dirname(recipePath) };
  if (copied !== null) replacements["@INPUT@"] = copied;
  const commands = steps.map((step) => {
    if (!isObject(step)) throw new Error("Recipe argv must be a nonempty list of strings without NULs");
    return [binary, ...substitute(step.argv, replacements)];
  });
  const expected = recipe.expected_outputs ?? [];
  if (!Array.isArray(expected)) throw new Error("Expected output must be a relative path without parent traversal");
  for (const item of expected) {
    if (!isObject(item)) throw new Error("Expected output must be a relative path without parent traversal");
    localTarget(out, item.path);
    if (item.kind !== "file" && item.kind !== "directory") throw new Error("Expected output kind must be file or directory");
  }
  if (!Object.hasOwn(recipe, "app")) throw new Error("'app'");
  const app = recipe.app;
  const plan = {
    app,
    commands,
    input_copy: copied,
    output_directory: out,
    warning: "Trusted native code only; not an OS sandbox. External linked assets are not copied. No automatic retries.",
  };
  if (!options.execute) return { code: 0, stdout: `${JSON.stringify(plan, null, 2)}\n`, stderr: "" };

  makeOutput(out);
  const report: Json = {
    schema: "storytold-cli-smoke/1",
    app,
    started_at: timestamp(),
    binary_sha256: digest(binary),
    recipe_sha256: digest(recipePath),
    scope: "CLI execution and output existence only; not semantic, visual, or agent evaluation",
    steps: [],
    expected_outputs: [],
    status: "failed_or_partial",
  };
  try {
    const before = source === undefined ? null : digest(source);
    if (source !== undefined && copied !== null) {
      copyExclusive(source, copied);
      report.input = { path: source, sha256_before: before, copy_sha256: digest(copied) };
      if (digest(copied) !== before) throw new Error("Input changed while copying; no application command executed");
    }
    let failed = false;
    for (let index = 0; index < commands.length; index++) {
      const entry = await runBounded(commands[index] as string[], { timeout: options.timeout, maxBytes: options.maxBytes, cwd: out });
      entry.name = (steps[index] as Json).name ?? String(index + 1);
      streamLogs(out, `step-${String(index + 1).padStart(2, "0")}`, entry as Captured & Json);
      (report.steps as unknown[]).push(entry);
      if (entry.returncode !== 0 || entry.reason !== null) {
        failed = true;
        break;
      }
    }
    for (const item of expected as Json[]) {
      const target = localTarget(out, item.path);
      let ok = false;
      try {
        ok = item.kind === "file" ? statSync(target).isFile() && statSync(target).size > 0 : statSync(target).isDirectory() && readdirSync(target).length > 0;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      (report.expected_outputs as unknown[]).push({ ...item, nonempty: ok });
      failed ||= !ok;
    }
    if (source !== undefined && before !== null) {
      const after = digest(source);
      (report.input as Json).sha256_after = after;
      (report.input as Json).original_unchanged = before === after;
      failed ||= before !== after;
    }
    report.status = failed ? "failed_or_partial" : "smoke_executed";
  } catch (error) {
    report.error = error instanceof Error ? error.message : String(error);
  }
  report.output_files_sha256 = Object.fromEntries(filesUnder(out).map((path) => [relative(out, path), digest(path)]));
  const reportPath = resolve(out, "smoke-report.json");
  writeJson(reportPath, report);
  return { code: report.status === "smoke_executed" ? 0 : 1, stdout: `${reportPath}\n`, stderr: "" };
}

function formatError(error: unknown): string {
  const detail = error as NodeJS.ErrnoException;
  if (detail.code === "EEXIST" && detail.path) return `[Errno 17] File exists: '${detail.path}'`;
  return error instanceof Error ? error.message : String(error);
}

/** The command line's observable stdout, stderr, and exit code. */
export async function run(args: string[], prog: string): Promise<RunResult> {
  const command = args[0];
  const prefix = command === "run-example" ? "run_example" : "capture_capabilities";
  try {
    if (command !== "capture-capabilities" && command !== "run-example") throw new Error("expected capture-capabilities or run-example");
    const options = optionValue(args.slice(1), command);
    return command === "capture-capabilities" ? await captureCapabilities(options) : await runExample(options);
  } catch (error) {
    return { code: 2, stdout: "", stderr: `${prefix}: ${formatError(error)}\n` };
  }
}

if (import.meta.main) {
  const result = await run(process.argv.slice(2), basename(process.argv[1] ?? "craft_helper.js"));
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.code;
}
