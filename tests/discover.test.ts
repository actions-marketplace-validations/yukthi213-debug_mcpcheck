import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { discover, globalConfigFiles, PROJECT_CONFIG_FILES } from "../src/config-scan/discover.js";

afterEach(() => vi.unstubAllEnvs());

describe("discover", () => {
  it("finds project config files that exist, and nothing else", () => {
    const dir = mkdtempSync(join(tmpdir(), "mcpcheck-disc-"));
    mkdirSync(join(dir, ".vscode"));
    mkdirSync(join(dir, ".claude"));
    writeFileSync(join(dir, ".mcp.json"), "{}");
    writeFileSync(join(dir, ".vscode", "mcp.json"), "{}");
    writeFileSync(join(dir, ".claude", "settings.json"), "{}");
    const found = discover(dir, false).map((f) => f.slice(dir.length + 1).replace(/\\/g, "/"));
    expect(found).toEqual([".mcp.json", ".vscode/mcp.json", ".claude/settings.json"]);
  });
  it("adds user-level files with --global, only if they exist", () => {
    const home = mkdtempSync(join(tmpdir(), "mcpcheck-home-"));
    vi.stubEnv("HOME", home);
    vi.stubEnv("USERPROFILE", home);
    vi.stubEnv("APPDATA", join(home, "AppData", "Roaming"));
    mkdirSync(join(home, ".cursor"));
    writeFileSync(join(home, ".cursor", "mcp.json"), "{}");
    const files = globalConfigFiles();
    expect(files.some((f) => f.endsWith(join(".cursor", "mcp.json")))).toBe(true);
    expect(files.some((f) => f.includes("claude_desktop_config.json"))).toBe(true);
    const project = mkdtempSync(join(tmpdir(), "mcpcheck-proj-"));
    expect(discover(project, false)).toEqual([]);
    expect(discover(project, true)).toEqual([join(home, ".cursor", "mcp.json")]);
  });
  it("knows the common clients", () => {
    for (const f of [".cursor/mcp.json", ".vscode/mcp.json", ".mcp.json", ".claude/settings.json"]) expect(PROJECT_CONFIG_FILES).toContain(f);
  });
});
