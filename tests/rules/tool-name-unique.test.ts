import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("tool-name-unique", () => {
  it("passes unique names", () => expect(run("tool-name-unique", snapshot(tool(), tool({ name: "get_note" })))).toEqual([]));
  it("flags duplicates once per name", () => {
    const f = run("tool-name-unique", snapshot(tool(), tool(), tool()));
    expect(f).toHaveLength(1);
    expect(f[0].message).toContain("3 times");
  });
});
