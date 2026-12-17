import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

const many = (n: number) => snapshot(...Array.from({ length: n }, (_, i) => tool({ name: `tool_${i}` })));

describe("max-tools", () => {
  it("passes small servers", () => expect(run("max-tools", many(10))).toEqual([]));
  it("flags large servers and honours options", () => {
    expect(run("max-tools", many(41))).toHaveLength(1);
    expect(run("max-tools", many(41), { max: 100 })).toEqual([]);
  });
});
