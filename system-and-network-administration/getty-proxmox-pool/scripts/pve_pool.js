// @bun
// Generated from script-src/pve_pool.ts by bin/skills build-scripts (Bun 1.4.5). Do not edit here; edit the source and rebuild.
// script-src/pve_pool.ts
import { readFileSync } from "fs";
var EXIT = { usage: 2, refused: 3, api: 4, task: 5 };
var DEFAULT_STOP_TIMEOUT = 60;
var DEFAULT_WAIT_TIMEOUT = 300;
var REQUEST_TIMEOUT_MS = 30000;

class Fail extends Error {
  kind;
  extra;
  constructor(kind, message, extra = {}) {
    super(message);
    this.kind = kind;
    this.extra = extra;
  }
}
var USAGE = `usage: pve_pool <command> [arguments] [--vmid-range LO-HI] [--wait-timeout S]

commands:
  list
  status <vmid>
  start <vmid>
  stop <vmid> [--timeout S]
  snapshot <vmid> <name>
  rollback <vmid> <name>
  clone <template-vmid> <new-vmid> --name N [--bridge vmbrX] [--ip CIDR|dhcp [--gw IP]] [--sshkey-file F]

environment: PVE_URL, PVE_TOKEN_FILE, PVE_POOL, optional PVE_CA_FILE
stdout: one JSON object per run; exit 0 ok, 2 usage/config, 3 refused, 4 API error, 5 task failed or timed out
`;
var COMMANDS = {
  list: { positionals: [], options: [] },
  status: { positionals: ["vmid"], options: [] },
  start: { positionals: ["vmid"], options: [] },
  stop: { positionals: ["vmid"], options: ["timeout"] },
  snapshot: { positionals: ["vmid", "name"], options: [] },
  rollback: { positionals: ["vmid", "name"], options: [] },
  clone: { positionals: ["template-vmid", "new-vmid"], options: ["name", "bridge", "ip", "gw", "sshkey-file"] }
};
var GLOBAL_OPTIONS = ["vmid-range", "wait-timeout"];
var usage = (message) => new Fail("usage", message);
function parseInteger(text, what, min, max) {
  if (!/^\d+$/.test(text))
    throw usage(`${what} must be a whole number, got ${JSON.stringify(text)}`);
  const n = Number(text);
  if (n < min || n > max)
    throw usage(`${what} must be between ${min} and ${max}`);
  return n;
}
var vmid = (text, what) => parseInteger(text, what, 100, 999999999);
function parseArgs(args) {
  const command = args[0];
  if (command === undefined)
    throw usage("no command given (list, status, start, stop, snapshot, rollback, clone)");
  const spec = COMMANDS[command];
  if (!spec)
    throw usage(`unknown command ${JSON.stringify(command)}`);
  const positionals = [];
  const options = {};
  const rest = args.slice(1);
  for (let i = 0;i < rest.length; i++) {
    const arg = rest[i];
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const name = arg.slice(2, eq < 0 ? undefined : eq);
    if (!spec.options.includes(name) && !GLOBAL_OPTIONS.includes(name))
      throw usage(`${command}: unknown option --${name}`);
    let value;
    if (eq >= 0)
      value = arg.slice(eq + 1);
    else {
      const next = rest[++i];
      if (next === undefined)
        throw usage(`option --${name} needs a value`);
      value = next;
    }
    if (name in options)
      throw usage(`option --${name} given twice`);
    options[name] = value;
  }
  if (positionals.length !== spec.positionals.length)
    throw usage(`${command}: expected ${spec.positionals.length ? spec.positionals.map((p) => `<${p}>`).join(" ") : "no arguments"}`);
  let range = null;
  if (options["vmid-range"] !== undefined) {
    const m = /^(\d+)-(\d+)$/.exec(options["vmid-range"]);
    if (!m || Number(m[1]) > Number(m[2]))
      throw usage("--vmid-range must be LO-HI with LO <= HI");
    range = [Number(m[1]), Number(m[2])];
  }
  const waitTimeout = options["wait-timeout"] === undefined ? DEFAULT_WAIT_TIMEOUT : parseInteger(options["wait-timeout"], "--wait-timeout", 1, 86400);
  if (options.timeout !== undefined)
    parseInteger(options.timeout, "--timeout", 1, 3600);
  if (command === "snapshot" || command === "rollback") {
    if (!SNAPSHOT.test(positionals[1]))
      throw usage("snapshot name must be 2 to 40 characters: a letter, then letters, digits, underscore or hyphen");
  }
  if (command !== "list")
    vmid(positionals[0], command === "clone" ? "template vmid" : "vmid");
  if (command === "clone") {
    vmid(positionals[1], "new vmid");
    cloneInput(options);
  }
  return { command, positionals, options, range, waitTimeout };
}
var NAME = /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/;
var BRIDGE = /^[A-Za-z][A-Za-z0-9_.-]*$/;
var SNAPSHOT = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/;
var IPV4_CIDR = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;
var IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;
function cloneInput(options) {
  const name = options.name;
  if (name === undefined)
    throw usage("clone: --name is required");
  if (!NAME.test(name) || name.length > 63)
    throw usage("clone: --name must be a DNS-style name (letters, digits, dot, hyphen)");
  const out = { name };
  if (options.bridge !== undefined) {
    if (!BRIDGE.test(options.bridge))
      throw usage("clone: --bridge must be a bridge name such as vmbr1");
    out.bridge = options.bridge;
  }
  if (options.ip !== undefined) {
    if (options.ip !== "dhcp" && !IPV4_CIDR.test(options.ip))
      throw usage("clone: --ip must be an IPv4 address with prefix (10.0.0.5/24) or dhcp");
    out.ip = options.ip;
  }
  if (options.gw !== undefined) {
    if (out.ip === undefined || out.ip === "dhcp")
      throw usage("clone: --gw needs a static --ip");
    if (!IPV4.test(options.gw))
      throw usage("clone: --gw must be an IPv4 address");
    out.gw = options.gw;
  }
  if (options["sshkey-file"] !== undefined) {
    let text;
    try {
      text = readFileSync(options["sshkey-file"], "utf8");
    } catch (error) {
      throw usage(`clone: cannot read --sshkey-file: ${error.code ?? "error"}`);
    }
    if (text.includes("PRIVATE KEY"))
      throw usage("clone: --sshkey-file holds a private key; give a public key file");
    const keys = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!keys.length)
      throw usage("clone: --sshkey-file is empty");
    out.sshkeys = encodeURIComponent(`${keys.join(`
`)}
`);
  }
  return out;
}
var TOKEN = /^[^\s@!=]+@[^\s@!=]+![^\s@!=]+=\S+$/;
var POOL = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
function loadConfig(env) {
  const need = (name) => {
    const v = env[name];
    if (v === undefined || v.trim() === "")
      throw usage(`${name} is not set`);
    return v.trim();
  };
  let url;
  try {
    url = new URL(need("PVE_URL"));
  } catch (error) {
    if (error instanceof Fail)
      throw error;
    throw usage("PVE_URL is not a valid URL");
  }
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))
    throw usage("PVE_URL must be an https URL (plain http is accepted for loopback hosts only)");
  const pool = need("PVE_POOL");
  if (!POOL.test(pool))
    throw usage("PVE_POOL is not a valid pool id");
  const tokenFile = need("PVE_TOKEN_FILE");
  let token;
  try {
    token = readFileSync(tokenFile, "utf8").trim();
  } catch (error) {
    throw usage(`cannot read PVE_TOKEN_FILE ${tokenFile}: ${error.code ?? "error"}`);
  }
  if (!TOKEN.test(token))
    throw usage("PVE_TOKEN_FILE does not hold a token of the form user@realm!tokenid=secret");
  let ca;
  const caFile = env.PVE_CA_FILE;
  if (caFile !== undefined && caFile.trim() !== "") {
    try {
      ca = readFileSync(caFile.trim(), "utf8");
    } catch (error) {
      throw usage(`cannot read PVE_CA_FILE ${caFile.trim()}: ${error.code ?? "error"}`);
    }
  }
  return { base: `${url.origin}${url.pathname.replace(/\/+$/, "")}`, token, pool, ca };
}
function redactWith(secrets, text) {
  return secrets.reduce((t, s) => t.split(s).join("[redacted]"), text);
}
function secretsOf(token) {
  const secret = token.slice(token.indexOf("=") + 1);
  const spellings = new Set;
  for (const s of [token, secret]) {
    spellings.add(s);
    spellings.add(encodeURIComponent(s));
    spellings.add(JSON.stringify(s).slice(1, -1));
  }
  return [...spellings].filter(Boolean).sort((a, b) => b.length - a.length);
}
var enc = encodeURIComponent;

class Api {
  cfg;
  secrets;
  constructor(cfg) {
    this.cfg = cfg;
    this.secrets = secretsOf(cfg.token);
  }
  scrub(text) {
    return redactWith(this.secrets, text);
  }
  async request(method, path, form) {
    const headers = { Authorization: `PVEAPIToken=${this.cfg.token}`, Accept: "application/json" };
    const init = {
      method,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      tls: this.cfg.ca === undefined ? { rejectUnauthorized: true } : { rejectUnauthorized: true, ca: this.cfg.ca }
    };
    if (form) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      init.body = new URLSearchParams(form).toString();
    }
    let res;
    let text;
    try {
      res = await fetch(`${this.cfg.base}${path}`, init);
      text = this.scrub(await res.text());
    } catch (error) {
      throw new Fail("api", `${method} ${path} failed: ${this.scrub(error.message)}`);
    }
    if (!res.ok) {
      const detail = describe(text);
      throw new Fail(res.status === 403 ? "refused" : "api", `${method} ${path}: HTTP ${res.status}${detail ? ` ${detail}` : ""}`, { status: res.status });
    }
    try {
      return JSON.parse(text).data;
    } catch {
      throw new Fail("api", `${method} ${path}: the response is not JSON`);
    }
  }
  get = (path) => this.request("GET", path);
  post = (path, form) => this.request("POST", path, form);
  put = (path, form) => this.request("PUT", path, form);
}
function describe(text) {
  try {
    const body = JSON.parse(text);
    const parts = [];
    if (typeof body.message === "string")
      parts.push(body.message);
    if (body.errors && typeof body.errors === "object")
      parts.push(JSON.stringify(body.errors));
    if (parts.length)
      return parts.join(" ").replace(/\s+/g, " ").slice(0, 300);
  } catch {}
  return text.replace(/\s+/g, " ").trim().slice(0, 200);
}
function member(raw) {
  const num = (v) => typeof v === "number" ? v : typeof v === "string" && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : null;
  return {
    vmid: Number(raw.vmid),
    name: typeof raw.name === "string" ? raw.name : null,
    node: String(raw.node ?? ""),
    status: typeof raw.status === "string" ? raw.status : null,
    maxmem: num(raw.maxmem),
    maxcpu: num(raw.maxcpu),
    template: raw.template === 1 || raw.template === true || raw.template === "1",
    type: String(raw.type ?? "")
  };
}
async function poolMembers(api, pool) {
  try {
    const list = await api.get(`/pools?poolid=${enc(pool)}`);
    if (Array.isArray(list)) {
      const entry = list.find((p) => p && p.poolid === pool);
      if (entry && Array.isArray(entry.members))
        return entry.members.map(member);
    }
  } catch (error) {
    if (!(error instanceof Fail && error.kind === "api" && typeof error.extra.status === "number" && error.extra.status < 500))
      throw error;
  }
  const one = await api.get(`/pools/${enc(pool)}`);
  if (one && Array.isArray(one.members))
    return one.members.map(member);
  throw new Fail("api", `pool ${pool}: the API returned no member list`);
}
var refused = (message) => new Fail("refused", message);
function checkRange(range, id, what) {
  if (range && (id < range[0] || id > range[1]))
    throw refused(`${what} ${id} is outside --vmid-range ${range[0]}-${range[1]}`);
}
function requireVm(members, id, pool, what) {
  const m = members.find((x) => x.vmid === id && x.type === "qemu");
  if (!m)
    throw refused(`${what} ${id} is not a VM of pool ${pool}`);
  return m;
}
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitTask(api, node, started, seconds, pollMs) {
  if (typeof started !== "string" || !started.startsWith("UPID:"))
    throw new Fail("api", "the API did not return a task id (UPID)");
  const upid = started;
  const deadline = Date.now() + seconds * 1000;
  for (;; ) {
    const st = await api.get(`/nodes/${enc(node)}/tasks/${enc(upid)}/status`);
    if (st?.status === "stopped") {
      if (st.exitstatus === "OK" || /^WARNINGS: \d+$/.test(st.exitstatus ?? ""))
        return { upid, exitstatus: st.exitstatus };
      throw new Fail("task", `task failed: ${st.exitstatus ?? "no exit status"}`, { upid, exitstatus: st.exitstatus ?? null });
    }
    const left = deadline - Date.now();
    if (left <= 0)
      throw new Fail("task", `task timed out after ${seconds} seconds`, { upid });
    await sleep(Math.min(pollMs, left));
  }
}
var base = (ctx, id, m) => ({ ok: true, command: ctx.parsed.command, vmid: id, node: m.node });
async function execute(ctx) {
  const { api, cfg, parsed } = ctx;
  const [first = "", second = ""] = parsed.positionals;
  const wait = (node, started, extraSeconds = 0) => waitTask(api, node, started, parsed.waitTimeout + extraSeconds, ctx.pollMs);
  switch (parsed.command) {
    case "list": {
      const vms = (await poolMembers(api, cfg.pool)).filter((m) => m.type === "qemu").sort((a, b) => a.vmid - b.vmid).map(({ vmid: id, name, node, status, maxmem, maxcpu, template }) => ({ vmid: id, name, node, status, maxmem, maxcpu, template }));
      return { ok: true, command: "list", pool: cfg.pool, vms };
    }
    case "clone":
      return clone(ctx, vmid(first, "template vmid"), vmid(second, "new vmid"));
  }
  const id = vmid(first, "vmid");
  checkRange(parsed.range, id, "vmid");
  const vm = requireVm(await poolMembers(api, cfg.pool), id, cfg.pool, "vmid");
  const path = `/nodes/${enc(vm.node)}/qemu/${id}`;
  switch (parsed.command) {
    case "status": {
      const cur = await api.get(`${path}/status/current`) ?? {};
      const n = member({ ...cur, vmid: id, node: vm.node });
      return {
        ...base(ctx, id, vm),
        name: n.name ?? vm.name,
        status: n.status ?? vm.status,
        maxmem: n.maxmem ?? vm.maxmem,
        maxcpu: n.maxcpu ?? vm.maxcpu,
        template: vm.template,
        uptime: typeof cur.uptime === "number" ? cur.uptime : null
      };
    }
    case "start":
      return { ...base(ctx, id, vm), task: await wait(vm.node, await api.post(`${path}/status/start`, {})) };
    case "stop": {
      const timeout = parsed.options.timeout === undefined ? DEFAULT_STOP_TIMEOUT : parseInteger(parsed.options.timeout, "--timeout", 1, 3600);
      const started = await api.post(`${path}/status/shutdown`, { timeout: String(timeout), forceStop: "1" });
      return { ...base(ctx, id, vm), task: await wait(vm.node, started, timeout) };
    }
    case "snapshot":
    case "rollback": {
      const started = parsed.command === "snapshot" ? await api.post(`${path}/snapshot`, { snapname: second }) : await api.post(`${path}/snapshot/${enc(second)}/rollback`, {});
      return { ...base(ctx, id, vm), snapshot: second, task: await wait(vm.node, started) };
    }
  }
  throw usage(`unknown command ${parsed.command}`);
}
var NIC_MODEL = /^(virtio|e1000|e1000e|e1000-82540em|e1000-82544gc|e1000-82545em|rtl8139|vmxnet3|ne2k_pci|ne2k_isa|i82551|i82557b|i82559er|pcnet)(=[0-9A-Fa-f:]{17})?$/;
async function clone(ctx, template, newid) {
  const { api, cfg, parsed } = ctx;
  const input = cloneInput(parsed.options);
  checkRange(parsed.range, newid, "new vmid");
  const members = await poolMembers(api, cfg.pool);
  const tpl = requireVm(members, template, cfg.pool, "template vmid");
  if (members.some((m) => m.vmid === newid))
    throw refused(`new vmid ${newid} already exists in pool ${cfg.pool}`);
  try {
    await api.get(`/cluster/nextid?vmid=${newid}`);
  } catch (error) {
    if (error instanceof Fail && error.extra.status === 400)
      throw refused(`new vmid ${newid} is not usable: ${error.message}`);
    throw error;
  }
  const started = await api.post(`/nodes/${enc(tpl.node)}/qemu/${template}/clone`, { newid: String(newid), name: input.name, pool: cfg.pool, full: "0" });
  const task = await waitTask(api, tpl.node, started, parsed.waitTimeout, ctx.pollMs);
  const result = { ok: true, command: "clone", vmid: newid, template, node: tpl.node, name: input.name, pool: cfg.pool, task, configured: [] };
  if (input.bridge === undefined && input.ip === undefined && input.sshkeys === undefined)
    return result;
  requireVm(await poolMembers(api, cfg.pool), newid, cfg.pool, "new vmid");
  const path = `/nodes/${enc(tpl.node)}/qemu/${newid}/config`;
  const form = {};
  if (input.bridge !== undefined) {
    const current = (await api.get(path) ?? {}).net0;
    const nic = typeof current === "string" ? current.split(",")[0] ?? "" : "";
    form.net0 = `${NIC_MODEL.test(nic) ? nic : "virtio"},bridge=${input.bridge}`;
  }
  if (input.ip !== undefined)
    form.ipconfig0 = input.gw === undefined ? `ip=${input.ip}` : `ip=${input.ip},gw=${input.gw}`;
  if (input.sshkeys !== undefined)
    form.sshkeys = input.sshkeys;
  await api.put(path, form);
  result.configured = Object.keys(form);
  return result;
}
async function run(args, env, deps = {}) {
  let secrets = [];
  const redact = (text) => redactWith(secrets, text);
  const fail = (e) => {
    const error = { kind: e.kind, message: e.message, ...e.extra };
    return {
      code: EXIT[e.kind],
      stdout: `${redact(JSON.stringify({ ok: false, error }))}
`,
      stderr: `pve_pool: ${redact(e.message).replace(/\s+/g, " ")}
`
    };
  };
  try {
    if (args.length === 1 && (args[0] === "--help" || args[0] === "-h"))
      return { code: 0, stdout: USAGE, stderr: "" };
    const parsed = parseArgs(args);
    const cfg = loadConfig(env);
    secrets = secretsOf(cfg.token);
    const body = await execute({ api: new Api(cfg), cfg, parsed, pollMs: deps.pollMs ?? 1000 });
    return { code: 0, stdout: `${redact(JSON.stringify(body))}
`, stderr: "" };
  } catch (error) {
    if (error instanceof Fail)
      return fail(error);
    return fail(new Fail("api", `unexpected error: ${error.message ?? String(error)}`));
  }
}
if (import.meta.main) {
  const out = await run(process.argv.slice(2), process.env);
  process.stdout.write(out.stdout);
  process.stderr.write(out.stderr);
  process.exitCode = out.code;
}
export {
  run
};
