// gettyBun of a package.json against the provider's schema (k24): the
// requirement.schema.json that skill getty-bun-integration ships in its
// assets, read from the render and never copied into this repository.
//
//   bun ts/requirement.ts SCHEMA PACKAGE
//
// Exit 0 when gettyBun is valid, 1 with one line per violation, 2 usage or
// an unreadable file. Run by ts/check-starters.sh.
//
// No validator library: violations() knows the JSON Schema keywords listed
// in check() and throws on any other, so a schema that grows a keyword
// fails this check instead of passing unread.

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const ANNOTATIONS = new Set(["$schema", "title", "description"]);

function typeOf(value: Json): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number" && Number.isInteger(value)) return "integer";
  return typeof value;
}

function isObject(value: Json): value is { [key: string]: Json } {
  return typeOf(value) === "object";
}

function same(a: Json, b: Json): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function check(schema: Json, value: Json, at: string, out: string[]): void {
  if (!isObject(schema)) throw new Error(`schema at ${at} is not an object`);
  for (const [keyword, arg] of Object.entries(schema)) {
    if (ANNOTATIONS.has(keyword)) continue;
    switch (keyword) {
      case "type": {
        const t = typeOf(value);
        if (t !== arg && !(arg === "number" && t === "integer")) out.push(`${at}: is ${t}, not ${String(arg)}`);
        break;
      }
      case "const":
        if (!same(value, arg)) out.push(`${at}: is not ${JSON.stringify(arg)}`);
        break;
      case "enum":
        if (!Array.isArray(arg)) throw new Error(`enum at ${at} is not a list`);
        if (!arg.some((e) => same(value, e))) out.push(`${at}: is none of ${JSON.stringify(arg)}`);
        break;
      case "pattern":
        if (typeof arg !== "string") throw new Error(`pattern at ${at} is not a string`);
        if (typeof value === "string" && !new RegExp(arg, "u").test(value)) out.push(`${at}: does not match ${arg}`);
        break;
      case "required":
        if (!Array.isArray(arg)) throw new Error(`required at ${at} is not a list`);
        if (isObject(value)) for (const key of arg) if (!Object.hasOwn(value, String(key))) out.push(`${at}: ${String(key)} is missing`);
        break;
      case "properties":
        if (!isObject(arg)) throw new Error(`properties at ${at} is not an object`);
        if (isObject(value)) for (const [key, sub] of Object.entries(arg)) if (Object.hasOwn(value, key)) check(sub, value[key] as Json, `${at}.${key}`, out);
        break;
      case "additionalProperties": {
        if (typeof arg !== "boolean") throw new Error(`additionalProperties at ${at} is not a boolean`);
        const known = schema["properties"];
        if (!arg && isObject(value))
          for (const key of Object.keys(value)) if (known === undefined || !isObject(known) || !Object.hasOwn(known, key)) out.push(`${at}: ${key} is not allowed`);
        break;
      }
      case "items":
        if (Array.isArray(value)) value.forEach((item, i) => check(arg, item, `${at}[${i}]`, out));
        break;
      case "minItems":
        if (typeof arg !== "number") throw new Error(`minItems at ${at} is not a number`);
        if (Array.isArray(value) && value.length < arg) out.push(`${at}: fewer than ${arg} items`);
        break;
      case "uniqueItems":
        if (typeof arg !== "boolean") throw new Error(`uniqueItems at ${at} is not a boolean`);
        if (arg && Array.isArray(value) && value.some((a, i) => value.some((b, j) => j < i && same(a, b)))) out.push(`${at}: items are not unique`);
        break;
      default:
        throw new Error(`schema keyword ${keyword} at ${at} is not known to this check`);
    }
  }
}

/** What `value` breaks in `schema`, one line each; throws on a keyword it does not know. */
export function violations(schema: Json, value: Json): string[] {
  const out: string[] = [];
  check(schema, value, "gettyBun", out);
  return out;
}

if (import.meta.main) {
  const [schemaFile, packageFile, ...rest] = process.argv.slice(2);
  let rc = 2;
  if (schemaFile === undefined || packageFile === undefined || rest.length > 0) {
    console.error("usage: bun ts/requirement.ts SCHEMA PACKAGE");
  } else {
    try {
      const schema = (await Bun.file(schemaFile).json()) as Json;
      const pkg = (await Bun.file(packageFile).json()) as Json;
      const value = isObject(pkg) ? pkg["gettyBun"] : undefined;
      const found = value === undefined ? ["gettyBun: is missing"] : violations(schema, value);
      for (const line of found) console.error(`${packageFile}: ${line}`);
      rc = found.length === 0 ? 0 : 1;
    } catch (e) {
      console.error(`requirement: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  process.exit(rc);
}
