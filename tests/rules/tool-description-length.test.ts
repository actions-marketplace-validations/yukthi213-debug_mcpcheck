import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("tool-description-length", () => {
  it("passes normal descriptions", () => expect(run("tool-description-length", snapshot(tool()))).toEqual([]));
  it("flags short ones", () => expect(run("tool-description-length", snapshot(tool({ description: "Search." })))[0].message).toMatch(/min 20/));
  it("flags long ones and honours options", () => {
    expect(run("tool-description-length", snapshot(tool({ description: "x".repeat(2000) })))).toHaveLength(1);
    expect(run("tool-description-length", snapshot(tool({ description: "x".repeat(2000) })), { max: 5000 })).toEqual([]);
  });
});
