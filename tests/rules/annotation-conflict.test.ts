import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("annotation-conflict", () => {
  it("passes consistent hints", () => expect(run("annotation-conflict", snapshot(tool()))).toEqual([]));
  it("flags read-only + destructive", () =>
    expect(run("annotation-conflict", snapshot(tool({ annotations: { readOnlyHint: true, destructiveHint: true } })))).toHaveLength(1));
});
