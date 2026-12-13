import { readFileSync } from "node:fs";
import { join } from "node:path";

const PIN = /^# >>> getty-bun pin: generated, do not edit >>>\r?\n# version ([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)\r?$/m;

export function compareLauncherPin(packagePin: string, installer: string): string {
  const latest = PIN.exec(installer)?.[1];
  if (latest === undefined) return "::warning::could not read a Bun pin from the downloaded agent-bun-runtime installer";
  if (latest === packagePin) return `latest launcher Bun pin ${latest} matches package.json`;
  return `::warning::latest agent-bun-runtime launcher pins Bun ${latest}, but package.json pins ${packagePin}`;
}

export function checkLauncherPin(root: string, installerPath: string): string {
  let packagePin: unknown;
  try {
    packagePin = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))?.gettyBun?.bunVersion;
  } catch {
    return "::warning::could not read gettyBun.bunVersion from package.json";
  }
  if (typeof packagePin !== "string") return "::warning::could not read gettyBun.bunVersion from package.json";
  try {
    return compareLauncherPin(packagePin, readFileSync(installerPath, "utf8"));
  } catch {
    return "::warning::could not read the downloaded agent-bun-runtime installer";
  }
}
