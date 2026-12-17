import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("tool-description-required", () => {
  it("passes described tools", () => expect(run("tool-description-required", snapshot(tool()))).toEqual([]));
  it.each([undefined, "", "   "])("flags %j", (description) => expect(run("tool-description-required", snapshot(tool({ description })))).toHaveLength(1));
});
