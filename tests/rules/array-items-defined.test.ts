import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("array-items-defined", () => {
  it("passes arrays with items", () =>
    expect(run("array-items-defined", snapshot(tool({ inputSchema: { type: "object", properties: { tags: { type: "array", items: { type: "string" } } } } })))).toEqual([]));
  it("flags arrays without items", () =>
    expect(run("array-items-defined", snapshot(tool({ inputSchema: { type: "object", properties: { tags: { type: "array" } } } })))).toHaveLength(1));
});
