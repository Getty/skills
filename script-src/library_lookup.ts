// Find catalog routing entries without network access or modifying a project.
// Port of library_lookup.py: same JSON, same exit codes, same argparse lines (program name: the .js file).
import { readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fail, parse, type Spec } from "./lib/argparse.js";
import { casefold, dumps, osMessage, PyError, strip } from "./lib/python.js";

export interface Entry {
  name: string;
  category: string;
  packages: string[];
}

export function lookup(term: string, catalog: Entry[]): Entry[] {
  const needle = casefold(strip(term));
  if (!needle) throw new PyError("ValueError", "Supply a nonempty search term");
  return catalog.filter((entry) => casefold([entry.name, entry.category, ...entry.packages].join(" ")).includes(needle));
}

const spec = (prog: string): Spec => ({
  prog,
  description: "Find catalog routing entries without network access or modifying a project.",
  positional: "term",
  options: [],
});

/** `scriptFile` is the bundle itself, in <skill>/scripts/: the catalog is <skill>/assets/library-catalog.json. */
export function run(args: string[], prog: string, scriptFile: string): { code: number; stdout: string; stderr: string } {
  const s = spec(prog);
  const parsed = parse(s, args);
  if (!("positional" in parsed)) return parsed;
  let path = scriptFile;
  try {
    path = join(dirname(dirname(realpathSync(scriptFile))), "assets/library-catalog.json");
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    return { code: 0, stdout: `${dumps(lookup(parsed.positional, catalog), true)}\n`, stderr: "" };
  } catch (error) {
    if (error instanceof PyError) return fail(s, error.message);
    if ((error as { code?: string }).code) return fail(s, osMessage(error, path));
    if (error instanceof SyntaxError) return fail(s, error.message);
    throw error;
  }
}

if (import.meta.main) {
  const out = run(process.argv.slice(2), basename(process.argv[1] ?? "library_lookup.js"), import.meta.path);
  process.stdout.write(out.stdout);
  process.stderr.write(out.stderr);
  process.exitCode = out.code;
}
