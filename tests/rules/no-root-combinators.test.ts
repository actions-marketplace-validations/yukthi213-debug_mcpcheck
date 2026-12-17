import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("no-root-combinators", () => {
  it("passes plain object schemas", () => expect(run("no-root-combinators", snapshot(tool()))).toEqual([]));
  it("flags top-level oneOf but not nested", () => {
    const f = run("no-root-combinators", snapshot(tool({
      inputSchema: { type: "object", oneOf: [{ required: ["a"] }], properties: { x: { anyOf: [{ type: "string" }, { type: "number" }] } } },
    })));
    expect(f).toHaveLength(1);
    expect(f[0].path).toBe("inputSchema.oneOf");
  });
});
