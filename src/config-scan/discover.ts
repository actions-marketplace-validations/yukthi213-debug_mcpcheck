/** Finds MCP client config files on disk. Node-only. */
import { existsSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";

/** Project-level files, relative to the repo root. These are what CI should scan. */
export const PROJECT_CONFIG_FILES = [
  ".mcp.json",
  "mcp.json",
  ".cursor/mcp.json",
  ".vscode/mcp.json",
  ".vscode/settings.json",
  ".roo/mcp.json",
  ".windsurf/mcp_config.json",
  ".claude/settings.json",
  ".claude/settings.local.json",
  ".zed/settings.json",
];

/** User-level files on this machine (`mcpcheck config --global`). */
export function globalConfigFiles(): string[] {
  const h = homedir();
  const appData = process.env.APPDATA ?? join(h, "AppData", "Roaming");
  const claudeDesktop =
    platform() === "win32" ? join(appData, "Claude", "claude_desktop_config.json")
    : platform() === "darwin" ? join(h, "Library", "Application Support", "Claude", "claude_desktop_config.json")
    : join(h, ".config", "Claude", "claude_desktop_config.json");
  const vscodeUser =
    platform() === "win32" ? join(appData, "Code", "User", "mcp.json")
    : platform() === "darwin" ? join(h, "Library", "Application Support", "Code", "User", "mcp.json")
    : join(h, ".config", "Code", "User", "mcp.json");
  return [claudeDesktop, vscodeUser, join(h, ".cursor", "mcp.json"), join(h, ".claude.json"), join(h, ".codeium", "windsurf", "mcp_config.json")];
}

export function discover(cwd: string, global: boolean): string[] {
  const local = PROJECT_CONFIG_FILES.map((f) => join(cwd, f)).filter((f) => existsSync(f));
  return global ? [...local, ...globalConfigFiles().filter((f) => existsSync(f))] : local;
}
