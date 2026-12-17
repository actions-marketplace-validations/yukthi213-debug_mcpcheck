import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("input-schema-object", () => {
  it("passes object schemas", () => expect(run("input-schema-object", snapshot(tool()))).toEqual([]));
  it("flags a missing schema", () => expect(run("input-schema-object", snapshot(tool({ inputSchema: undefined }))) [0].message).toMatch(/Missing/));
  it("flags non-object schemas", () => expect(run("input-schema-object", snapshot(tool({ inputSchema: { type: "string" } })))).toHaveLength(1));
});
