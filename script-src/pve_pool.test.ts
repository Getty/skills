// Tests of pve_pool against a stub Proxmox VE API on 127.0.0.1; nothing here talks to a real host.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "./pve_pool.js";

const SECRET = "s3cr3t-0123-4567-89ab-cdef01234567";
const TOKEN = `lab@pve!robot=${SECRET}`;
const POOL = "labpool";
const NODE = "pve1";

interface Seen {
  method: string;
  path: string;
  query: Record<string, string>;
  form: Record<string, string>;
  auth: string | null;
}

interface StubOptions {
  members?: Record<string, unknown>[];
  poolApi?: "query" | "path";
  existing?: number[];
  /** exit status the finished task reports; "running" never finishes */
  taskExit?: string;
  net0?: string | null;
  /** answer every write with a 500 whose body echoes the Authorization header */
  echoAuth?: boolean;
  /** with echoAuth: characters before the echoed header, to place the secret across a truncation point */
  pad?: number;
  /** with echoAuth: answer 502 with a raw (non-JSON) body */
  raw?: boolean;
  /** message of the HTTP 400 that /cluster/nextid answers for a vmid in `existing` */
  nextidMessage?: string;
  /** answer every request with this status */
  forceStatus?: number;
}

function stub(options: StubOptions = {}) {
  const seen: Seen[] = [];
  const members = options.members ?? [
    { type: "qemu", vmid: 9000, name: "tpl", node: NODE, status: "stopped", maxmem: 2147483648, maxcpu: 2, template: 1 },
    { type: "qemu", vmid: 9101, name: "web", node: NODE, status: "running", maxmem: 4294967296, maxcpu: 4 },
    { type: "lxc", vmid: 9102, name: "ct", node: NODE, status: "running", maxmem: 1, maxcpu: 1 },
  ];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      const text = req.method === "GET" ? "" : await req.text();
      const form = Object.fromEntries(new URLSearchParams(text));
      const path = url.pathname.replace(/^\/api2\/json/, "");
      seen.push({ method: req.method, path, query: Object.fromEntries(url.searchParams), form, auth: req.headers.get("authorization") });
      const json = (data: unknown, status = 200) => Response.json({ data }, { status });
      if (options.echoAuth && req.method !== "GET") {
        const padding = "x".repeat(options.pad ?? 0);
        const echo = req.headers.get("authorization");
        if (options.raw) return new Response(`${padding}${echo}`, { status: 502 });
        return new Response(`{"data":null,"message":"${padding}${echo}"}`, { status: 500 });
      }
      if (options.forceStatus) return new Response(`{"data":null,"message":"forced ${options.forceStatus}"}`, { status: options.forceStatus });
      if (req.method === "GET" && path === "/pools") {
        if (options.poolApi === "path") return json([{ poolid: POOL }]);
        return json([{ poolid: url.searchParams.get("poolid"), members }]);
      }
      if (req.method === "GET" && path === `/pools/${POOL}`) return json({ members, comment: "" });
      const nextid = path === "/cluster/nextid";
      if (nextid) {
        const id = Number(url.searchParams.get("vmid"));
        if ((options.existing ?? []).includes(id))
          return new Response(JSON.stringify({ data: null, errors: { vmid: options.nextidMessage ?? `VM ${id} already exists on node '${NODE}'` } }), { status: 400 });
        return json(String(id));
      }
      const task = path.match(/^\/nodes\/[^/]+\/tasks\/([^/]+)\/status$/);
      if (task) {
        if (options.taskExit === "running") return json({ status: "running" });
        return json({ status: "stopped", exitstatus: options.taskExit ?? "OK" });
      }
      const cfg = path.match(/^\/nodes\/[^/]+\/qemu\/(\d+)\/config$/);
      if (cfg && req.method === "GET") return json(options.net0 === null ? {} : { net0: options.net0 ?? "virtio=BC:24:11:AA:BB:CC,bridge=vmbr0,firewall=1" });
      if (cfg && req.method === "PUT") return json(null);
      const cur = path.match(/^\/nodes\/[^/]+\/qemu\/(\d+)\/status\/current$/);
      if (cur) return json({ status: "running", qmpstatus: "running", name: "web", maxmem: 4294967296, maxcpu: 4, uptime: 77 });
      if (req.method === "POST" && path.endsWith("/clone"))
        members.push({ type: "qemu", vmid: Number(form.newid), name: form.name, node: NODE, status: "stopped", maxmem: 1, maxcpu: 1 });
      if (req.method === "POST") return json(`UPID:${NODE}:0001:0002:0003:qmx:1:lab@pve!robot:`);
      return new Response('{"data":null}', { status: 404 });
    },
  });
  const writes = () => seen.filter((r) => r.method !== "GET");
  return { seen, server, writes, url: `http://127.0.0.1:${server.port}/api2/json` };
}

let dir = "";
let tokenFile = "";
const stubs: ReturnType<typeof stub>[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pve-pool-test-"));
  tokenFile = join(dir, "token");
  writeFileSync(tokenFile, `  ${TOKEN}\n`);
});
afterEach(() => {
  for (const s of stubs.splice(0)) s.server.stop(true);
  rmSync(dir, { recursive: true, force: true });
});

function start(options: StubOptions = {}) {
  const s = stub(options);
  stubs.push(s);
  return s;
}
function envFor(s: { url: string }, extra: Record<string, string> = {}): Record<string, string> {
  return { PVE_URL: s.url, PVE_TOKEN_FILE: tokenFile, PVE_POOL: POOL, ...extra };
}
async function call(s: { url: string }, args: string[], extra: Record<string, string> = {}) {
  const out = await run(args, envFor(s, extra), { pollMs: 5 });
  return { ...out, json: JSON.parse(out.stdout) as Record<string, any> };
}

test("list returns the QEMU members of the pool with a boolean template flag", async () => {
  const s = start();
  const out = await call(s, ["list"]);
  expect(out.code).toBe(0);
  expect(out.stderr).toBe("");
  expect(out.stdout.endsWith("\n")).toBe(true);
  expect(out.json).toEqual({
    ok: true,
    command: "list",
    pool: POOL,
    vms: [
      { vmid: 9000, name: "tpl", node: NODE, status: "stopped", maxmem: 2147483648, maxcpu: 2, template: true },
      { vmid: 9101, name: "web", node: NODE, status: "running", maxmem: 4294967296, maxcpu: 4, template: false },
    ],
  });
  expect(s.writes()).toHaveLength(0);
});

test("every request carries the API token header, and the token file is trimmed", async () => {
  const s = start();
  await call(s, ["list"]);
  expect(s.seen.length).toBeGreaterThan(0);
  for (const r of s.seen) expect(r.auth).toBe(`PVEAPIToken=${TOKEN}`);
});

test("older PVE without the poolid filter: membership comes from GET /pools/{poolid}", async () => {
  const s = start({ poolApi: "path" });
  const out = await call(s, ["list"]);
  expect(out.code).toBe(0);
  expect(out.json.vms.map((v: { vmid: number }) => v.vmid)).toEqual([9000, 9101]);
  expect(s.seen.map((r) => r.path)).toEqual(["/pools", `/pools/${POOL}`]);
});

test("status reads the current state of a member", async () => {
  const s = start();
  const out = await call(s, ["status", "9101"]);
  expect(out.code).toBe(0);
  expect(out.json).toMatchObject({ ok: true, command: "status", vmid: 9101, node: NODE, name: "web", status: "running", maxmem: 4294967296, maxcpu: 4, template: false, uptime: 77 });
});

test("status of a non-member is refused with exit 3", async () => {
  const s = start();
  const out = await call(s, ["status", "9999"]);
  expect(out.code).toBe(3);
  expect(out.json).toMatchObject({ ok: false, error: { kind: "refused" } });
  expect(s.seen.some((r) => r.path.startsWith("/nodes"))).toBe(false);
});

test("a container with the vmid is not a VM member", async () => {
  const s = start();
  const out = await call(s, ["start", "9102"]);
  expect(out.code).toBe(3);
  expect(s.writes()).toHaveLength(0);
});

test("start posts once and waits for the task to stop with exitstatus OK", async () => {
  const s = start();
  const out = await call(s, ["start", "9101"]);
  expect(out.code).toBe(0);
  expect(out.json).toMatchObject({ ok: true, command: "start", vmid: 9101, node: NODE, task: { exitstatus: "OK" } });
  expect(out.json.task.upid.startsWith("UPID:")).toBe(true);
  expect(s.writes().map((r) => `${r.method} ${r.path}`)).toEqual([`POST /nodes/${NODE}/qemu/9101/status/start`]);
  expect(s.seen.at(-1)?.path).toMatch(/\/tasks\/UPID.*\/status$/);
});

test("start of a non-member sends no write and exits 3", async () => {
  const s = start();
  const out = await call(s, ["start", "100"]);
  expect(out.code).toBe(3);
  expect(out.json).toMatchObject({ ok: false, error: { kind: "refused" } });
  expect(out.stderr.startsWith("pve_pool: ")).toBe(true);
  expect(out.stderr.trimEnd().split("\n")).toHaveLength(1);
  expect(s.writes()).toHaveLength(0);
});

test("--vmid-range refuses a target outside the range before any write", async () => {
  const s = start();
  const out = await call(s, ["start", "9101", "--vmid-range", "9200-9299"]);
  expect(out.code).toBe(3);
  expect(out.json.error.kind).toBe("refused");
  expect(s.writes()).toHaveLength(0);
});

test("--vmid-range inside the range lets the command through", async () => {
  const s = start();
  const out = await call(s, ["start", "9101", "--vmid-range=9100-9199"]);
  expect(out.code).toBe(0);
});

test("a malformed --vmid-range is a usage error", async () => {
  const s = start();
  for (const bad of ["9200", "9300-9200", "a-b"]) {
    const out = await call(s, ["start", "9101", "--vmid-range", bad]);
    expect(out.code).toBe(2);
  }
  expect(s.seen).toHaveLength(0);
});

test("stop sends an ACPI shutdown with forceStop after the timeout, and waits past it", async () => {
  const s = start();
  const out = await call(s, ["stop", "9101", "--timeout", "45"]);
  expect(out.code).toBe(0);
  const w = s.writes();
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ path: `/nodes/${NODE}/qemu/9101/status/shutdown`, form: { forceStop: "1", timeout: "45" } });
});

test("stop without --timeout uses 60 seconds", async () => {
  const s = start();
  await call(s, ["stop", "9101"]);
  expect(s.writes()[0]?.form.timeout).toBe("60");
});

test("snapshot and rollback hit the snapshot endpoints", async () => {
  const s = start();
  expect((await call(s, ["snapshot", "9101", "clean_1"])).code).toBe(0);
  expect((await call(s, ["rollback", "9101", "clean_1"])).code).toBe(0);
  expect(s.writes().map((r) => `${r.method} ${r.path}`)).toEqual([`POST /nodes/${NODE}/qemu/9101/snapshot`, `POST /nodes/${NODE}/qemu/9101/snapshot/clean_1/rollback`]);
  expect(s.writes()[0]?.form).toEqual({ snapname: "clean_1" });
  const out = await call(s, ["snapshot", "9101", "clean_1"]);
  expect(out.json).toMatchObject({ command: "snapshot", snapshot: "clean_1" });
});

test("a snapshot name PVE would not accept is a usage error", async () => {
  const s = start();
  // pve-configid, 2 to 40 characters: no path pieces, no single letter, no leading hyphen or digit, nothing over 40
  for (const name of ["../x", "a", "-x", "1abc", "a".repeat(41)]) {
    for (const command of ["snapshot", "rollback"]) expect((await call(s, [command, "9101", name])).code).toBe(2);
  }
  expect(s.seen).toHaveLength(0);
  expect((await call(s, ["snapshot", "9101", "a".repeat(40)])).code).toBe(0);
  expect((await call(s, ["snapshot", "9101", "ab"])).code).toBe(0);
  expect((await call(s, ["snapshot", "9101", "pre-upgrade"])).code).toBe(0);
  expect((await call(s, ["rollback", "9101", "pre-upgrade"])).code).toBe(0);
});

test("clone sends pool, a linked clone and no storage; then sets net0, ipconfig0 and sshkeys", async () => {
  const s = start();
  const keyFile = join(dir, "id.pub");
  writeFileSync(keyFile, "ssh-ed25519 AAAAC3Nza lab@host\nssh-rsa BBBB two\n");
  const out = await call(s, ["clone", "9000", "9200", "--name", "lab-1", "--bridge", "vmbr7", "--ip", "10.1.2.3/24", "--gw", "10.1.2.1", "--sshkey-file", keyFile]);
  expect(out.code).toBe(0);
  expect(out.json).toMatchObject({ ok: true, command: "clone", vmid: 9200, template: 9000, node: NODE, name: "lab-1", pool: POOL, task: { exitstatus: "OK" } });
  const w = s.writes();
  expect(w.map((r) => `${r.method} ${r.path}`)).toEqual([`POST /nodes/${NODE}/qemu/9000/clone`, `PUT /nodes/${NODE}/qemu/9200/config`]);
  expect(w[0]?.form).toEqual({ newid: "9200", name: "lab-1", pool: POOL, full: "0" });
  expect(w[1]?.form.net0).toBe("virtio=BC:24:11:AA:BB:CC,bridge=vmbr7");
  expect(w[1]?.form.ipconfig0).toBe("ip=10.1.2.3/24,gw=10.1.2.1");
  // PVE wants the key text URL-encoded once inside the form value.
  expect(w[1]?.form.sshkeys).toBe(encodeURIComponent("ssh-ed25519 AAAAC3Nza lab@host\nssh-rsa BBBB two\n"));
});

test("clone without options does not touch the configuration", async () => {
  const s = start();
  const out = await call(s, ["clone", "9000", "9200", "--name", "lab-1"]);
  expect(out.code).toBe(0);
  expect(s.writes().map((r) => r.path)).toEqual([`/nodes/${NODE}/qemu/9000/clone`]);
});

test("clone falls back to a plain NIC model when the clone has no net0", async () => {
  const s = start({ net0: null });
  await call(s, ["clone", "9000", "9200", "--name", "lab-1", "--bridge", "vmbr7"]);
  expect(s.writes()[1]?.form.net0).toBe("virtio,bridge=vmbr7");
});

test("clone refuses a template outside the pool, with no write", async () => {
  const s = start();
  const out = await call(s, ["clone", "9999", "9200", "--name", "x"]);
  expect(out.code).toBe(3);
  expect(s.writes()).toHaveLength(0);
});

test("clone refuses a new vmid that exists anywhere in the cluster, with no write", async () => {
  const s = start({ existing: [9200] });
  const out = await call(s, ["clone", "9000", "9200", "--name", "x"]);
  expect(out.code).toBe(3);
  expect(out.json.error.kind).toBe("refused");
  expect(s.writes()).toHaveLength(0);
});

test("a nextid 400 passes PVE's own message through, whatever the reason", async () => {
  const s = start({ existing: [9200], nextidMessage: "vmid out of the allowed next-id range" });
  const out = await call(s, ["clone", "9000", "9200", "--name", "x"]);
  expect(out.code).toBe(3);
  expect(out.json.error.message).toContain("out of the allowed next-id range");
  expect(out.json.error.message).not.toContain("already in use");
  expect(s.writes()).toHaveLength(0);
});

test("clone refuses a new vmid that is already a pool member", async () => {
  const s = start();
  const out = await call(s, ["clone", "9000", "9101", "--name", "x"]);
  expect(out.code).toBe(3);
  expect(s.writes()).toHaveLength(0);
});

test("clone applies --vmid-range to the new vmid, not the template", async () => {
  const s = start();
  const refused = await call(s, ["clone", "9000", "9200", "--name", "x", "--vmid-range", "9100-9199"]);
  expect(refused.code).toBe(3);
  expect(s.writes()).toHaveLength(0);
  const ok = await call(s, ["clone", "9000", "9200", "--name", "x", "--vmid-range", "9200-9299"]);
  expect(ok.code).toBe(0);
});

test("clone rejects option values that could smuggle extra config keys", async () => {
  const s = start();
  for (const extra of [["--bridge", "vmbr0,tag=1"], ["--ip", "10.0.0.1/24,gw=1.1.1.1"], ["--name", "a b"]]) {
    const out = await call(s, ["clone", "9000", "9200", ...(extra[0] === "--name" ? [] : ["--name", "x"]), ...extra]);
    expect(out.code).toBe(2);
  }
  expect(s.seen).toHaveLength(0);
});

test("clone refuses a key file that holds a private key, before any request", async () => {
  const s = start();
  const keyFile = join(dir, "id");
  writeFileSync(keyFile, "-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----\n");
  const out = await call(s, ["clone", "9000", "9200", "--name", "x", "--sshkey-file", keyFile]);
  expect(out.code).toBe(2);
  expect(s.seen).toHaveLength(0);
});

test("a failed task exits 5 and names the exit status", async () => {
  const s = start({ taskExit: "VM is locked (backup)" });
  const out = await call(s, ["start", "9101"]);
  expect(out.code).toBe(5);
  expect(out.json).toMatchObject({ ok: false, error: { kind: "task", exitstatus: "VM is locked (backup)" } });
  expect(out.json.error.upid.startsWith("UPID:")).toBe(true);
});

test("a task that ends with WARNINGS: n is a success and the exit status stays visible", async () => {
  const s = start({ taskExit: "WARNINGS: 2" });
  const out = await call(s, ["start", "9101"]);
  expect(out.code).toBe(0);
  expect(out.json.task.exitstatus).toBe("WARNINGS: 2");
  expect((await call(s, ["start", "9101"], {})).json.ok).toBe(true);
  const malformed = start({ taskExit: "WARNINGS: many" });
  expect((await call(malformed, ["start", "9101"])).code).toBe(5);
});

test("a clone that ends with warnings still writes the configuration", async () => {
  const s = start({ taskExit: "WARNINGS: 1" });
  const out = await call(s, ["clone", "9000", "9200", "--name", "x", "--bridge", "vmbr1"]);
  expect(out.code).toBe(0);
  expect(out.json.task.exitstatus).toBe("WARNINGS: 1");
  expect(s.writes().map((r) => r.method)).toEqual(["POST", "PUT"]);
});

// For cases that wait in real time or start processes: bun test's 5 s default is tight on a loaded machine.
const SLOW_TIMEOUT = 20_000;

test("a task that outlasts --wait-timeout exits 5", async () => {
  const s = start({ taskExit: "running" });
  const out = await call(s, ["start", "9101", "--wait-timeout", "1"]);
  expect(out.code).toBe(5);
  expect(out.json.error.kind).toBe("task");
  expect(out.json.error.message).toContain("timed out");
}, SLOW_TIMEOUT);

test("a failed clone task does not go on to configure the VM", async () => {
  const s = start({ taskExit: "storage error" });
  const out = await call(s, ["clone", "9000", "9200", "--name", "x", "--bridge", "vmbr1"]);
  expect(out.code).toBe(5);
  expect(s.writes().map((r) => r.method)).toEqual(["POST"]);
});

test("HTTP 403 is refused (exit 3), HTTP 500 and a dead port are API errors (exit 4)", async () => {
  const forbidden = start({ forceStatus: 403 });
  expect((await call(forbidden, ["list"])).code).toBe(3);
  const broken = start({ forceStatus: 500 });
  const out = await call(broken, ["list"]);
  expect(out.code).toBe(4);
  expect(out.json).toMatchObject({ ok: false, error: { kind: "api", status: 500 } });
  const dead = start();
  const url = dead.url;
  dead.server.stop(true);
  const gone = await call({ url }, ["list"]);
  expect(gone.code).toBe(4);
  expect(gone.json.error.kind).toBe("api");
});

test("the token never reaches stdout or stderr, even when the API echoes it in an error body", async () => {
  const s = start({ echoAuth: true });
  const out = await call(s, ["start", "9101"]);
  expect(out.code).toBe(4);
  for (const text of [out.stdout, out.stderr]) {
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("PVEAPIToken=lab@pve");
  }
  expect(out.json.error.message).toContain("[redacted]");
});

function fragments(text: string): string[] {
  // any run of 8 secret characters counts as a leak, whole token or not
  const out: string[] = [];
  for (let i = 0; i + 8 <= SECRET.length; i++) out.push(SECRET.slice(i, i + 8));
  return out.filter((f) => text.includes(f));
}

for (const raw of [false, true]) {
  test(`no part of the token survives truncation of a ${raw ? "raw 502" : "JSON"} error body`, async () => {
    const options: StubOptions = { echoAuth: true, raw };
    const s = start(options);
    // the body is cut at 300 (JSON message) or 200 (raw) characters: sweep the secret across both cuts
    for (let pad = 150; pad <= 330; pad++) {
      options.pad = pad;
      const out = await call(s, ["start", "9101"]);
      expect(out.code).toBe(4);
      expect([pad, fragments(out.stdout + out.stderr)]).toEqual([pad, []]);
    }
  });
}

test("the token never appears when its file is malformed", async () => {
  const s = start();
  writeFileSync(tokenFile, `not-a-token-${SECRET}\n`);
  const out = await call(s, ["list"]);
  expect(out.code).toBe(2);
  expect(out.stdout + out.stderr).not.toContain(SECRET);
  expect(s.seen).toHaveLength(0);
});

test("config problems exit 2 without a request", async () => {
  const s = start();
  const cases: Record<string, string>[] = [{ PVE_URL: "" }, { PVE_POOL: "" }, { PVE_TOKEN_FILE: join(dir, "missing") }, { PVE_URL: "http://pve.example.org:8006/api2/json" }, { PVE_CA_FILE: join(dir, "no-ca.pem") }];
  for (const c of cases) {
    const out = await run(["list"], { ...envFor(s), ...c }, { pollMs: 5 });
    expect(out.code).toBe(2);
    const json = JSON.parse(out.stdout);
    expect(json).toMatchObject({ ok: false, error: { kind: "usage" } });
    expect(out.stderr.startsWith("pve_pool: ")).toBe(true);
  }
  expect(s.seen).toHaveLength(0);
});

test("usage errors exit 2 with a JSON object and one stderr line", async () => {
  const s = start();
  const bad = [[], ["bogus"], ["start"], ["start", "abc"], ["start", "5"], ["list", "x"], ["clone", "9000", "9200"], ["stop", "9101", "--timeout", "0"], ["start", "9101", "--nope"], ["clone", "9000", "9200", "--name", "x", "--gw", "10.0.0.1"]];
  for (const args of bad) {
    const out = await call(s, args);
    expect(out.code).toBe(2);
    expect(out.json).toMatchObject({ ok: false, error: { kind: "usage" } });
    expect(out.stderr.trimEnd().split("\n")).toHaveLength(1);
  }
  expect(s.seen).toHaveLength(0);
});

test("--help prints the usage text and exits 0", async () => {
  const out = await run(["--help"], {}, { pollMs: 5 });
  expect(out.code).toBe(0);
  expect(out.stdout).toContain("usage: pve_pool");
});

// --- TLS: a self-signed certificate is generated at test time into a temporary directory ---
const hasOpenssl = Bun.which("openssl") !== null;

test.skipIf(!hasOpenssl)("TLS verification stays on: an untrusted certificate fails, PVE_CA_FILE makes it pass", async () => {
  const key = join(dir, "k.pem");
  const cert = join(dir, "c.pem");
  const gen = Bun.spawnSync(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=pve-pool-test", "-addext", "subjectAltName=IP:127.0.0.1"], { stdout: "ignore", stderr: "ignore" });
  expect(gen.exitCode).toBe(0);
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    tls: { key: Bun.file(key), cert: Bun.file(cert) },
    fetch: (req) => {
      const path = new URL(req.url).pathname;
      if (path.endsWith("/pools")) return Response.json({ data: [{ poolid: POOL, members: [{ type: "qemu", vmid: 9101, name: "web", node: NODE, status: "running", maxmem: 1, maxcpu: 1 }] }] });
      return new Response("{}", { status: 404 });
    },
  });
  try {
    const env = { PVE_URL: `https://127.0.0.1:${server.port}/api2/json`, PVE_TOKEN_FILE: tokenFile, PVE_POOL: POOL };
    // The environment variable that switches verification off globally must not matter: run a real child that has it set.
    const proc = Bun.spawn([process.execPath, join(import.meta.dir, "pve_pool.ts"), "list"], {
      env: { PATH: process.env.PATH ?? "", ...env, NODE_TLS_REJECT_UNAUTHORIZED: "0" },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [childOut, childCode] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    expect(childCode).toBe(4);
    expect(JSON.parse(childOut).error.kind).toBe("api");
    const untrusted = await run(["list"], env, { pollMs: 5 });
    expect(untrusted.code).toBe(4);
    const trusted = await run(["list"], { ...env, PVE_CA_FILE: cert }, { pollMs: 5 });
    expect(trusted.code).toBe(0);
    expect(JSON.parse(trusted.stdout).vms).toHaveLength(1);
  } finally {
    server.stop(true);
  }
}, SLOW_TIMEOUT);

// --- the bundled-entry path: argv, env, stdout, exit code of a real process ---
test("run as a process: JSON on stdout and the exit code", async () => {
  const s = start();
  const env = { PATH: process.env.PATH ?? "", ...envFor(s) };
  const spawn = async (...args: string[]) => {
    const proc = Bun.spawn([process.execPath, join(import.meta.dir, "pve_pool.ts"), ...args], { env, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
    return { stdout, stderr, code };
  };
  const ok = await spawn("list");
  expect(ok.code).toBe(0);
  expect(JSON.parse(ok.stdout).ok).toBe(true);
  const refused = await spawn("start", "100");
  expect(refused.code).toBe(3);
  expect(refused.stderr.startsWith("pve_pool: ")).toBe(true);
}, SLOW_TIMEOUT);
