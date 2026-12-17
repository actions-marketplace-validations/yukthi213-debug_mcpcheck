import { describe, expect, it } from "vitest";
import { diffSnapshots } from "../src/diff.js";
import { lint } from "../src/lint.js";
import { formatDiff, formatLint, formatRuleList, FORMATS } from "../src/reporters/index.js";
import { toSarif } from "../src/reporters/sarif.js";
import type { LintResult } from "../src/types.js";
import { snapshot, tool } from "./helpers.js";

const bad = lint(snapshot(tool({ name: "files.read", description: "Reads." }), tool({ name: "delete_all", annotations: {} })));
const clean = lint(snapshot(tool()));
const configResult: LintResult = {
  findings: [{ ruleId: "config-https-only", severity: "error", tool: "analytics", message: "Connects over plain http.", file: ".cursor/mcp.json", line: 7, path: "mcpServers.analytics.url" }],
  errorCount: 1, warningCount: 0, infoCount: 0, toolCount: 1,
};

describe("formatLint", () => {
  it("renders every format without throwing", () => {
    for (const f of FORMATS) expect(formatLint(bad, f, "srv").length).toBeGreaterThan(10);
  });
  it("pretty: groups by tool and summarises", () => {
    const out = formatLint(bad, "pretty", "srv");
    expect(out).toMatch(/files\.read/);
    expect(out).toMatch(/\d+ errors?/);
    expect(formatLint(clean, "pretty", "srv")).toContain("No problems found");
  });
  it("pretty/markdown/github include file and line for config findings", () => {
    expect(formatLint(configResult, "pretty", "cfg", { kind: "config" })).toContain(".cursor/mcp.json › analytics");
    expect(formatLint(configResult, "pretty", "cfg", { kind: "config" })).toContain("(line 7)");
    expect(formatLint(configResult, "markdown", "cfg", { kind: "config" })).toContain("`.cursor/mcp.json:7` analytics");
    expect(formatLint(configResult, "github", "cfg", { kind: "config" })).toMatch(/^::error file=\.cursor\/mcp\.json,line=7,title=mcpcheck config-https-only \(analytics\)::/m);
  });
  it("escapes GitHub workflow-command metacharacters", () => {
    const r: LintResult = { ...configResult, findings: [{ ...configResult.findings[0], message: "50% done\nline2", file: "a,b:c.json" }] };
    const out = formatLint(r, "github", "x");
    expect(out).toContain("50%25 done%0Aline2");
    expect(out).toContain("file=a%2Cb%3Ac.json");
  });
  it("json carries the kind and all counts", () => {
    const j = JSON.parse(formatLint(bad, "json", "srv", { kind: "probe" }));
    expect(j.kind).toBe("probe");
    expect(j.errorCount).toBe(bad.errorCount);
  });
  it("markdown escapes pipes", () => {
    const r: LintResult = { ...configResult, findings: [{ ...configResult.findings[0], message: "a | b" }] };
    expect(formatLint(r, "markdown", "x")).toContain("a \\| b");
  });
});

describe("toSarif", () => {
  const sarif = JSON.parse(toSarif([bad, configResult], { defaultLocation: "src/server.ts", serverName: "demo" }));
  const run = sarif.runs[0];
  it("is SARIF 2.1.0 with one rule entry per rule used", () => {
    expect(sarif.version).toBe("2.1.0");
    const ids = run.tool.driver.rules.map((r: { id: string }) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const res of run.results) expect(ids[res.ruleIndex]).toBe(res.ruleId);
  });
  it("uses the finding's own file and line, or the default location", () => {
    const cfg = run.results.find((r: { ruleId: string }) => r.ruleId === "config-https-only");
    expect(cfg.locations[0].physicalLocation).toEqual({ artifactLocation: { uri: ".cursor/mcp.json" }, region: { startLine: 7 } });
    const other = run.results.find((r: { ruleId: string }) => r.ruleId === "tool-name-format");
    expect(other.locations[0].physicalLocation.artifactLocation.uri).toBe("src/server.ts");
    expect(other.locations[0].logicalLocations[0].fullyQualifiedName).toContain("demo/files.read");
  });
  it("gives security rules a security-severity score, and fingerprints are stable", () => {
    const rule = run.tool.driver.rules.find((r: { id: string }) => r.id === "config-https-only");
    expect(rule.properties["security-severity"]).toBe("8.0");
    const again = JSON.parse(toSarif([bad, configResult], { defaultLocation: "src/server.ts", serverName: "demo" })).runs[0];
    expect(again.results.map((r: { partialFingerprints: object }) => r.partialFingerprints)).toEqual(run.results.map((r: { partialFingerprints: object }) => r.partialFingerprints));
  });
});

describe("formatDiff and formatRuleList", () => {
  const d = diffSnapshots(snapshot(tool(), tool({ name: "old_tool" })), snapshot(tool({ description: "A different description of search." }), tool({ name: "new_tool" })));
  it("renders every diff format", () => {
    for (const f of ["pretty", "json", "markdown", "github"] as const) expect(formatDiff(d, f, "a → b")).toBeTruthy();
    expect(formatDiff(d, "markdown", "a → b")).toContain("🔴 breaking");
    expect(formatDiff(d, "github", "a → b")).toMatch(/^::error title=mcpcheck diff \(old_tool\)::/m);
    expect(formatDiff(diffSnapshots(snapshot(tool()), snapshot(tool())), "pretty", "x")).toContain("No changes");
  });
  it("lists all three rule families", () => {
    const out = formatRuleList();
    expect(out).toMatch(/Lint rules/);
    expect(out).toMatch(/Runtime checks/);
    expect(out).toMatch(/Config rules/);
  });
});
