import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("context-budget", () => {
  it("passes small definitions", () => expect(run("context-budget", snapshot(tool()))).toEqual([]));
  it("flags a huge tool and the total", () => {
    const big = tool({ description: "word ".repeat(2000) });
    const f = run("context-budget", snapshot(big));
    expect(f.some((x) => x.tool === big.name)).toBe(true);
    expect(run("context-budget", snapshot(big), { maxToolTokens: 100_000, maxTotalTokens: 100 }).map((x) => x.tool)).toEqual([undefined]);
  });
});
