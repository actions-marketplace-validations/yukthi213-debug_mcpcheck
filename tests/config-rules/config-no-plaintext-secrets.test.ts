import { describe, expect, it } from "vitest";
import { runConfig, server } from "../config-helpers.js";

const id = "config-no-plaintext-secrets";
describe(id, () => {
  it("allows env references and placeholders", () => {
    expect(runConfig(id, server({ command: "npx", env: { GITHUB_TOKEN: "${env:GITHUB_TOKEN}", API_KEY: "${input:api_key}", TOKEN: "<your token>", DEBUG: "true" } }))).toEqual([]);
  });
  it("flags known secret formats anywhere, masked", () => {
    const f = runConfig(id, server({ command: "npx", env: { GH: `ghp_${"a".repeat(36)}` }, headers: { Authorization: `Bearer ${"t".repeat(40)}` } }));
    expect(f).toHaveLength(2);
    expect(JSON.stringify(f)).not.toContain("a".repeat(20));
  });
  it("flags literal values under secret-looking names", () => {
    expect(runConfig(id, server({ command: "x", env: { STRIPE_SECRET: "s3cr3t-value-123" } }))[0].message).toMatch(/STRIPE_SECRET/);
  });
  it("checks args and URL query strings", () => {
    expect(runConfig(id, server({ command: "x", args: ["--api-key=abcd1234efgh5678"] }))).toHaveLength(1);
    expect(runConfig(id, server({ command: "x", args: ["--token", "abcd1234efgh5678"] }))).toHaveLength(1);
    expect(runConfig(id, server({ url: "https://mcp.x.dev/sse?api_key=abcd1234efgh5678" }))).toHaveLength(1);
  });
  it("reports the exact line", () => {
    const f = runConfig(id, server({ command: "npx", args: ["-y", "x"], env: { OTHER: "1", MY_TOKEN: "abcd1234efgh5678" } }));
    expect(f[0].file).toBe(".cursor/mcp.json");
    expect(f[0].line).toBe(11); // the MY_TOKEN line
  });
});
