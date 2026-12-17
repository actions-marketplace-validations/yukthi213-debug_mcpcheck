import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("destructive-tool-annotated", () => {
  it("passes annotated destructive tools", () =>
    expect(run("destructive-tool-annotated", snapshot(tool({ name: "delete_file", annotations: { destructiveHint: true } })))).toEqual([]));
  it.each(["delete_file", "dropTable", "purge-cache", "rm"])("flags %s without the hint", (name) =>
    expect(run("destructive-tool-annotated", snapshot(tool({ name, annotations: {} })))).toHaveLength(1));
  it("does not flag words that merely contain a verb", () =>
    expect(run("destructive-tool-annotated", snapshot(tool({ name: "get_removal_policy", annotations: {} })))).toEqual([]));
});
