import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildConfigSnapshot, parseClientConfig, stripJsonc } from "../src/config-scan/parse.js";
import { scanConfig } from "../src/config-scan/scan.js";
import { lint } from "../src/lint.js";
import { snapshot, tool } from "./helpers.js";

describe("parseClientConfig", () => {
  it("understands every client layout", () => {
    const n = (o: unknown) => parseClientConfig(JSON.stringify(o), "f.json").servers.map((s) => s.name);
    expect(n({ mcpServers: { a: { command: "x" } } })).toEqual(["a"]);
    expect(n({ servers: { b: { type: "http", url: "https://x" } } })).toEqual(["b"]);
    expect(n({ mcp: { servers: { c: { command: "x" } } } })).toEqual(["c"]);
    const zed = parseClientConfig(JSON.stringify({ context_servers: { d: { command: { path: "npx", args: ["y"], env: { A: "1" } } } } }), "z.json").servers[0];
    expect([zed.command, zed.args, zed.env]).toEqual(["npx", ["y"], { A: "1" }]);
  });
  it("handles JSONC comments and trailing commas without touching strings", () => {
    const text = '{\n  // comment\n  "servers": { "a": { "url": "https://x.dev/a//b", /* note */ "type": "http", }, },\n}';
    expect(JSON.parse(stripJsonc(text)).servers.a.url).toBe("https://x.dev/a//b");
  });
  it("reports invalid JSON with the file name", () => expect(() => parseClientConfig("{ nope", "bad.json")).toThrow(/bad\.json/));
});

describe("scanConfig", () => {
  it("finds every planted problem in the insecure example, and nothing in the safe one", () => {
    const bad = buildConfigSnapshot([{ file: "examples/configs/insecure.cursor-mcp.json", text: readFileSync("examples/configs/insecure.cursor-mcp.json", "utf8") }]);
    const r = scanConfig(bad);
    const ids = new Set(r.findings.map((f) => f.ruleId));
    expect([...ids].sort()).toEqual([
      "config-docker-hardening",
      "config-https-only",
      "config-no-blanket-auto-approve",
      "config-no-broad-filesystem",
      "config-no-plaintext-secrets",
      "config-no-remote-script",
      "config-no-shell-wrapper",
      "config-pin-packages",
    ]);
    expect(r.findings.every((f) => f.line && f.line > 1)).toBe(true);
    const good = buildConfigSnapshot([{ file: "safe", text: readFileSync("examples/configs/safe.vscode-mcp.json", "utf8") }]);
    expect(scanConfig(good).findings).toEqual([]);
  });
  it("skips disabled servers and honours config", () => {
    const snap = buildConfigSnapshot([{ file: "f", text: JSON.stringify({ mcpServers: { a: { url: "http://x.dev", disabled: true }, b: { url: "http://y.dev" } } }) }]);
    expect(scanConfig(snap).findings.map((f) => f.tool)).toEqual(["b"]);
    expect(scanConfig(snap, { rules: { "config-https-only": "off" } }).findings).toEqual([]);
  });
  it("config-rule ids are accepted in the shared config file", () => {
    expect(() => lint(snapshot(tool()), { rules: { "config-https-only": "warn", "probe-slow": ["warn", { maxMs: 1 }] } })).not.toThrow();
  });
});
