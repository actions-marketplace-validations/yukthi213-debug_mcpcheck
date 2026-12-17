import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lint, loadConfig, loadPlugins } from "../src/lint.js";
import { snapshot, tool } from "./helpers.js";

describe("lint", () => {
  it("a well-formed tool has no findings", () => {
    expect(lint(snapshot(tool())).findings).toEqual([]);
  });
  it("counts severities", () => {
    const r = lint(snapshot(tool({ description: undefined, annotations: { destructiveHint: true, readOnlyHint: true } })));
    expect(r.errorCount).toBe(2);
  });
  it("lets config turn rules off, change severity and pass options", () => {
    const s = snapshot(tool({ description: "Too short" }));
    expect(lint(s).warningCount).toBe(1);
    expect(lint(s, { rules: { "tool-description-length": "off" } }).findings).toEqual([]);
    expect(lint(s, { rules: { "tool-description-length": "error" } }).errorCount).toBe(1);
    expect(lint(s, { rules: { "tool-description-length": ["warn", { min: 5 }] } }).findings).toEqual([]);
  });
  it("rejects unknown rules and bad severities", () => {
    expect(() => lint(snapshot(tool()), { rules: { "no-such-rule": "warn" } })).toThrow(/Unknown rule/);
    expect(() => lint(snapshot(tool()), { rules: { "max-tools": "loud" as never } })).toThrow(/severity/);
  });
  it("ignores tools by glob", () => {
    const s = snapshot(tool(), tool({ name: "internal_debug", description: undefined }));
    expect(lint(s, { ignoreTools: ["internal_*"] }).errorCount).toBe(0);
  });
  it("reports a crashing rule instead of crashing", () => {
    const bad = { id: "boom", category: "quality" as const, defaultSeverity: "warn" as const, description: "x", rationale: "x", check: () => { throw new Error("oops"); } };
    expect(lint(snapshot(tool()), {}, [bad]).findings[0].message).toMatch(/Rule crashed: oops/);
  });
});

describe("config and plugins", () => {
  it("finds mcpcheck.config.json and loads plugin rules relative to it", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mcpcheck-"));
    await writeFile(
      join(dir, "plugin.mjs"),
      `export default { id: "acme-prefix", category: "quality", defaultSeverity: "error", description: "Names start with acme_", rationale: "House style",
        check({ snapshot, report }) { for (const t of snapshot.tools) if (!t.name.startsWith("acme_")) report({ tool: t.name, message: "missing acme_ prefix" }); } };`,
    );
    await writeFile(join(dir, "mcpcheck.config.json"), JSON.stringify({ plugins: ["./plugin.mjs"], rules: { "read-only-tool-annotated": "off" } }));
    const config = await loadConfig(undefined, dir);
    const extra = await loadPlugins(config);
    const r = lint(snapshot(tool()), config, extra);
    expect(r.findings.map((f) => f.ruleId)).toEqual(["acme-prefix"]);
  });
});

describe("plugin API version", () => {
  it("rejects plugins built for a different API version", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mcpcheck-v-"));
    await writeFile(join(dir, "p.mjs"), `export default { id: "x-rule", apiVersion: 99, category: "quality", defaultSeverity: "warn", description: "d", rationale: "r", check() {} };`);
    await writeFile(join(dir, "mcpcheck.config.json"), JSON.stringify({ plugins: ["./p.mjs"] }));
    await expect(loadPlugins(await loadConfig(undefined, dir))).rejects.toThrow(/plugin API v99/);
  });
});
