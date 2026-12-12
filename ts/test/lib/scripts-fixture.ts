// The listing fixture plus scripts: `hello` mapped into alpha/one (MANIFEST.json) and beta/three (SHA256SUMS).
import { copyFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { fixture, put } from "./fixture.js";

export const sha = (text: string) => createHash("sha256").update(text).digest("hex");

/** A SKILL.md with compatibility and the link to the generated page. */
export const withCompat = (name: string) =>
  `---\nname: ${name}\ndescription: Use when testing ${name}.\ncompatibility: Needs getty-bun.\n---\n\n# ${name}\n\nScripts: see [scripts](references/scripts.md).\n`;

/** The real template of this repository: the tests render with the text that ships. */
export const REAL_TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), "../../../script-src/scripts.md.tmpl");

export function scriptFixture(): string {
  const root = fixture();
  put(root, "package.json", JSON.stringify({ gettyBun: { contractVersion: 1, bunVersion: Bun.version } }) + "\n");
  put(root, "script-src/lib/greet.ts", 'export const greet = (who: string) => `hello ${who}`;\n');
  put(root, "script-src/hello.ts", 'import { greet } from "./lib/greet.js";\nconsole.log(greet("world"));\n');
  put(root, "script-src/scripts.json", JSON.stringify({ scripts: { hello: { skills: ["alpha/one", "beta/three"], summary: "Print a greeting." } } }));
  mkdirSync(join(root, "script-src"), { recursive: true });
  copyFileSync(REAL_TEMPLATE, join(root, "script-src/scripts.md.tmpl"));
  put(root, "alpha/one/SKILL.md", withCompat("one"));
  put(root, "beta/three/SKILL.md", withCompat("three"));
  put(root, "alpha/one/MANIFEST.json", JSON.stringify({ schema: "x/1", hash: "SHA-256", files: [{ path: "SKILL.md", sha256: sha(withCompat("one")), bytes: Buffer.byteLength(withCompat("one")) }] }, null, 2) + "\n");
  put(root, "beta/three/SHA256SUMS", `${sha(withCompat("three"))}  SKILL.md\n`);
  return root;
}
