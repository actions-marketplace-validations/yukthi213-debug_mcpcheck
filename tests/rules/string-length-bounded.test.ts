import { describe, expect, it } from "vitest";
import { lint } from "../../src/lint.js";
import { run, snapshot, tool } from "../helpers.js";

describe("string-length-bounded", () => {
  it("is off by default", () =>
    expect(lint(snapshot(tool({ inputSchema: { type: "object", properties: { q: { type: "string" } } } }))).findings.filter((f) => f.ruleId === "string-length-bounded")).toEqual([]));
  it("passes bounded strings", () => expect(run("string-length-bounded", snapshot(tool()))).toEqual([]));
  it("flags unbounded strings when enabled", () =>
    expect(run("string-length-bounded", snapshot(tool({ inputSchema: { type: "object", properties: { q: { type: "string" }, d: { type: "string", format: "date" } } } })))).toHaveLength(1));
});
