import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { selectTools } from "../src/probe/run.js";
import { probe, type ProbeResult } from "../src/probe/run.js";
import { openSession, type Session } from "../src/snapshot.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const marker = join(mkdtempSync(join(tmpdir(), "mcpcheck-probe-")), "deleted");

describe("probe against a misbehaving server", { timeout: 60_000 }, () => {
  let session: Session;
  let result: ProbeResult;
  const ids = (tool: string) => result.findings.filter((f) => f.tool === tool).map((f) => f.ruleId).sort();

  beforeAll(async () => {
    session = await openSession({ kind: "stdio", command: "node", args: ["examples/runtime-demo-server.mjs"], cwd: root, env: { DELETE_MARKER: marker, SLOW_MS: "300" } });
    result = await probe(session.client, session.snapshot, { config: { rules: { "probe-slow": ["warn", { maxMs: 200 }] } } });
  });
  afterAll(() => session?.close());

  it("never calls tools that aren't read-only", () => {
    expect(existsSync(marker)).toBe(false);
    expect(result.skipped).toEqual(["delete_everything"]);
    expect(result.calls.some((c) => c.tool === "delete_everything")).toBe(false);
    expect(ids("delete_everything")).toEqual(["probe-skipped"]);
  });
  it("finds nothing wrong with a well-behaved tool", () => expect(ids("lookup_city")).toEqual([]));
  it("detects crashes", () => expect(ids("get_report")).toContain("probe-crash"));
  it("detects missing validation and leaked stack traces", () => {
    expect(ids("search_docs")).toEqual(expect.arrayContaining(["probe-invalid-input-accepted", "probe-error-leaks-internals"]));
  });
  it("detects indirect prompt injection in results", () => expect(ids("fetch_page")).toContain("probe-output-injection"));
  it("detects secrets in results without printing them", () => {
    const f = result.findings.filter((x) => x.tool === "get_settings" && x.ruleId === "probe-output-secrets");
    expect(f).toHaveLength(1);
    expect(f[0].message).toMatch(/AWS access key.*connection string with password/);
    expect(JSON.stringify(f)).not.toContain("hunter22");
  });
  it("validates structuredContent against outputSchema", () => expect(ids("count_orders")).toContain("probe-output-schema-mismatch"));
  it("measures latency against the configured threshold", () => expect(ids("slow_query")).toContain("probe-slow"));
  it("flags schemas that are looser than the code", () => expect(ids("list_by_date")).toContain("probe-valid-input-rejected"));
  it("records every call", () => expect(result.calls.length).toBeGreaterThan(10));
});

describe("probe safety", { timeout: 30_000 }, () => {
  it("calls a destructive tool only when explicitly allowed", async () => {
    const tools = [{ name: "a", annotations: { readOnlyHint: true } }, { name: "delete_all", annotations: { destructiveHint: true } }, { name: "b" }];
    expect(selectTools(tools).run.map((t) => t.name)).toEqual(["a"]);
    expect(selectTools(tools, ["delete_*"]).run.map((t) => t.name)).toEqual(["a", "delete_all"]);

    const m = join(mkdtempSync(join(tmpdir(), "mcpcheck-allow-")), "deleted");
    const s = await openSession({ kind: "stdio", command: "node", args: ["examples/runtime-demo-server.mjs"], cwd: root, env: { DELETE_MARKER: m, SLOW_MS: "0" } });
    try {
      await probe(s.client, s.snapshot, { allow: ["delete_everything"], config: { ignoreTools: ["slow_query"] } });
    } finally {
      await s.close();
    }
    expect(existsSync(m)).toBe(true);
  });
});

describe("probe budgets", { timeout: 30_000 }, () => {
  it("stops at the call limit and reports what it did not test", async () => {
    const s = await openSession({ kind: "stdio", command: "node", args: ["examples/runtime-demo-server.mjs"], cwd: root, env: { SLOW_MS: "0" } });
    try {
      const r = await probe(s.client, s.snapshot, { maxCalls: 5, concurrency: 2 });
      expect(r.calls.length).toBeLessThanOrEqual(5);
      const inc = r.findings.find((f) => f.ruleId === "probe-incomplete");
      expect(inc?.message).toMatch(/call limit of 5/);
    } finally {
      await s.close();
    }
  });
  it("finishes cleanly within limits", async () => {
    const s = await openSession({ kind: "stdio", command: "node", args: ["examples/runtime-demo-server.mjs"], cwd: root, env: { SLOW_MS: "0" } });
    try {
      const r = await probe(s.client, s.snapshot, { concurrency: 8 });
      expect(r.findings.some((f) => f.ruleId === "probe-incomplete")).toBe(false);
    } finally {
      await s.close();
    }
  });
});
