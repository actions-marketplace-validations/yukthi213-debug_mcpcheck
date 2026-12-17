import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("param-description-required", () => {
  it("passes described params", () => expect(run("param-description-required", snapshot(tool()))).toEqual([]));
  it("flags undescribed params but skips enums by default", () => {
    const t = tool({ inputSchema: { type: "object", properties: { since: { type: "string" }, sort: { enum: ["asc", "desc"] } } } });
    expect(run("param-description-required", snapshot(t)).map((f) => f.path)).toEqual(["inputSchema.properties.since"]);
    expect(run("param-description-required", snapshot(t), { ignoreSelfExplanatory: false })).toHaveLength(2);
  });
});
