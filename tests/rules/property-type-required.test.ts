import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("property-type-required", () => {
  it("accepts type, enum, $ref and combinators", () => {
    const props = { a: { type: "string" }, b: { enum: ["x"] }, c: { $ref: "#/$defs/x" }, d: { anyOf: [{ type: "string" }] } };
    expect(run("property-type-required", snapshot(tool({ inputSchema: { type: "object", properties: props } })))).toEqual([]);
  });
  it("flags untyped parameters", () =>
    expect(run("property-type-required", snapshot(tool({ inputSchema: { type: "object", properties: { limit: { description: "max" } } } })))).toHaveLength(1));
});
