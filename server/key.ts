import { execFileSync } from "node:child_process";

export function getLocalKey() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  if (process.platform !== "darwin") return;
  try {
    return execFileSync(
      "/usr/bin/security",
      ["find-generic-password", "-s", "portfolio-4-openrouter", "-w"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 },
    ).trim();
  } catch {
    return;
  }
}
