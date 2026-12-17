import { describe, expect, it } from "vitest";
import { expandEnv, parseSnapshot, resolveTarget } from "../src/snapshot.js";

describe("parseSnapshot", () => {
  const t = { name: "a", inputSchema: { type: "object" } };
  it("accepts snapshots, tools/list results, JSON-RPC responses and bare arrays", () => {
    expect(parseSnapshot({ server: { name: "s" }, tools: [t] }).server?.name).toBe("s");
    expect(parseSnapshot({ tools: [t] }).tools).toHaveLength(1);
    expect(parseSnapshot({ jsonrpc: "2.0", id: 1, result: { tools: [t] } }).tools).toHaveLength(1);
    expect(parseSnapshot([t]).tools).toHaveLength(1);
  });
  it("rejects other shapes", () => {
    expect(() => parseSnapshot({ foo: 1 })).toThrow(/tools/);
    expect(() => parseSnapshot([1])).toThrow(/not an object/);
  });
});

describe("resolveTarget", () => {
  it("detects URLs, files and stdio", () => {
    expect(resolveTarget("https://x.dev/mcp").kind).toBe("http");
    expect(resolveTarget("tools.json").kind).toBe("file");
    expect(resolveTarget(undefined, { stdioCommand: ["node", "s.js"] })).toEqual({ kind: "stdio", command: "node", args: ["s.js"], env: {} });
    expect(() => resolveTarget(undefined)).toThrow(/No target/);
  });
  it("parses headers and expands env vars", () => {
    process.env.MCPCHECK_TEST_TOKEN = "abc";
    const t = resolveTarget("https://x.dev/mcp", { headers: ["Authorization: Bearer ${MCPCHECK_TEST_TOKEN}"] });
    expect(t.kind === "http" && t.headers).toEqual({ Authorization: "Bearer abc" });
    expect(() => expandEnv("${MCPCHECK_MISSING_VAR}")).toThrow(/not set/);
    expect(() => resolveTarget("https://x.dev", { headers: ["nocolon"] })).toThrow(/Invalid --header/);
  });
});
