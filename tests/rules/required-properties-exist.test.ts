import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("required-properties-exist", () => {
  it("passes when required names exist", () => expect(run("required-properties-exist", snapshot(tool()))).toEqual([]));
  it("flags a missing required property, including nested ones", () => {
    const f = run("required-properties-exist", snapshot(tool({
      inputSchema: {
        type: "object",
        properties: { q: { type: "string" }, filter: { type: "object", properties: { a: { type: "string" } }, required: ["b"] } },
        required: ["query"],
      },
    })));
    expect(f.map((x) => x.message)).toEqual([expect.stringContaining('"query"'), expect.stringContaining('"b"')]);
  });
});
