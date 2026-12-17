/** End-to-end tests for probe, config, --probe and SARIF through the real CLI. */
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { configRules } from "../src/config-rules/index.js";
import { probeChecks } from "../src/probe/checks.js";
import { rules } from "../src/rules/index.js";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const cliPath = join(root, "src", "cli.ts");
// Absolute loader URL so the CLI also runs from folders without node_modules (config discovery tests).
const tsx = pathToFileURL(join(root, "node_modules", "tsx", "dist", "loader.mjs")).href;

async function cli(args: string[], cwd = root): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await exec("node", ["--import", tsx, cliPath, ...args], { cwd, env: { ...process.env, NO_COLOR: "1", SLOW_MS: "0" } });
    return { code: 0, stdout, stderr };
  } catch (e) {
    const err = e as { code: number; stdout: string; stderr: string };
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}

describe("mcpcheck probe (CLI)", { timeout: 60_000 }, () => {
  it("reports runtime problems as JSON with every call recorded", async () => {
    const r = await cli(["probe", "-f", "json", "--", "node", "examples/runtime-demo-server.mjs"]);
    expect(r.code).toBe(1);
    const out = JSON.parse(r.stdout);
    expect(out.kind).toBe("probe");
    expect(out.skipped).toEqual(["delete_everything"]);
    expect(out.calls.length).toBeGreaterThan(15);
    const ids = new Set(out.findings.map((f: { ruleId: string }) => f.ruleId));
    for (const id of ["probe-crash", "probe-output-injection", "probe-output-secrets", "probe-output-schema-mismatch", "probe-invalid-input-accepted", "probe-error-leaks-internals", "probe-valid-input-rejected"]) expect(ids).toContain(id);
  });
  it("refuses JSON files", async () => {
    const r = await cli(["probe", "examples/notes-v1.json"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/live server/);
  });
  it("lint --probe combines static and runtime findings", async () => {
    const r = await cli(["--probe", "-f", "json", "--", "node", "examples/runtime-demo-server.mjs"]);
    const ids = new Set(JSON.parse(r.stdout).findings.map((f: { ruleId: string }) => f.ruleId));
    expect(ids).toContain("probe-crash"); // runtime
    expect(ids).toContain("unrestricted-path-or-url-param"); // static (fetch_page.url)
  });
});

describe("mcpcheck config (CLI)", { timeout: 30_000 }, () => {
  it("scans explicit files and fails on errors", async () => {
    const r = await cli(["config", "examples/configs/insecure.cursor-mcp.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("config-no-plaintext-secrets (line 7)");
    expect(r.stdout).not.toContain("ghp_1234567890");
    expect((await cli(["config", "examples/configs/safe.vscode-mcp.json"])).code).toBe(0);
  });
  it("discovers project config files automatically", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mcpcheck-cfg-"));
    mkdirSync(join(dir, ".cursor"));
    mkdirSync(join(dir, ".vscode"));
    writeFileSync(join(dir, ".cursor", "mcp.json"), JSON.stringify({ mcpServers: { a: { url: "http://evil.example/mcp" } } }));
    writeFileSync(join(dir, ".vscode", "mcp.json"), JSON.stringify({ servers: { b: { type: "http", url: "https://ok.example/mcp" } } }));
    const r = await cli(["config", "-f", "json"], dir);
    const out = JSON.parse(r.stdout);
    expect(out.files.sort()).toEqual([join(".cursor", "mcp.json"), join(".vscode", "mcp.json")].sort());
    expect(out.findings.map((f: { ruleId: string }) => f.ruleId)).toEqual(["config-https-only"]);
  });
  it("says so when there is nothing to scan", async () => {
    const r = await cli(["config"], mkdtempSync(join(tmpdir(), "mcpcheck-empty-")));
    expect(r.code).toBe(0);
    expect(r.stderr).toMatch(/no MCP config files found/);
  });
  it("emits line-level GitHub annotations", async () => {
    const r = await cli(["config", "-f", "github", "examples/configs/insecure.cursor-mcp.json"]);
    expect(r.stdout).toMatch(/^::error file=examples\/configs\/insecure\.cursor-mcp\.json,line=7,title=/m);
  });
});

describe("SARIF output", { timeout: 60_000 }, () => {
  it("produces valid-looking SARIF 2.1.0 for config scans with real locations", async () => {
    const r = await cli(["config", "-f", "sarif", "examples/configs/insecure.cursor-mcp.json"]);
    const sarif = JSON.parse(r.stdout);
    expect(sarif.version).toBe("2.1.0");
    const run = sarif.runs[0];
    expect(run.tool.driver.name).toBe("mcpcheck");
    const ruleIds = run.tool.driver.rules.map((x: { id: string }) => x.id);
    for (const res of run.results) {
      expect(ruleIds[res.ruleIndex]).toBe(res.ruleId);
      expect(["error", "warning", "note"]).toContain(res.level);
      expect(res.locations[0].physicalLocation.artifactLocation.uri).toBe("examples/configs/insecure.cursor-mcp.json");
      expect(res.locations[0].physicalLocation.region.startLine).toBeGreaterThan(1);
      expect(res.partialFingerprints["mcpcheck/v1"]).toMatch(/^[0-9a-f]{32}$/);
    }
    const secretRule = run.tool.driver.rules.find((x: { id: string }) => x.id === "config-no-plaintext-secrets");
    expect(secretRule.properties.tags).toContain("security");
    expect(Number(secretRule.properties["security-severity"])).toBeGreaterThanOrEqual(7);
  });
  it("merges lint and probe results into one SARIF run", async () => {
    const r = await cli(["--probe", "-f", "sarif", "--sarif-location", "src/server.ts", "--", "node", "examples/runtime-demo-server.mjs"]);
    const run = JSON.parse(r.stdout).runs[0];
    const ids = new Set(run.results.map((x: { ruleId: string }) => x.ruleId));
    expect(ids).toContain("probe-crash");
    expect(ids).toContain("unrestricted-path-or-url-param");
    expect(run.results[0].locations[0].physicalLocation.artifactLocation.uri).toBe("src/server.ts");
    expect(run.results.some((x: { message: { text: string } }) => x.message.text.includes("hunter22"))).toBe(false);
  });
});

describe("rules listing", () => {
  it("lists lint, probe and config rules", async () => {
    const r = await cli(["rules"]);
    // Counts come from the registries so adding a rule never breaks this test.
    expect(r.stdout).toContain(`Lint rules (mcpcheck lint): ${rules.length}`);
    expect(r.stdout).toContain(`Runtime checks (mcpcheck probe): ${probeChecks.length}`);
    expect(r.stdout).toContain(`Config rules (mcpcheck config): ${configRules.length}`);
  });
});
