import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("read-only-tool-annotated", () => {
  it("passes when readOnlyHint is set either way", () => {
    expect(run("read-only-tool-annotated", snapshot(tool()))).toEqual([]);
    expect(run("read-only-tool-annotated", snapshot(tool({ annotations: { readOnlyHint: false } })))).toEqual([]);
  });
  it("flags read-looking tools without the hint", () => expect(run("read-only-tool-annotated", snapshot(tool({ annotations: undefined })))).toHaveLength(1));
  it("ignores tools that also sound destructive", () =>
    expect(run("read-only-tool-annotated", snapshot(tool({ name: "get_and_delete", annotations: undefined })))).toEqual([]));
});
