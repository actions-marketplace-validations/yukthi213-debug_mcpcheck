import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("no-hidden-characters", () => {
  it("passes normal Unicode", () => expect(run("no-hidden-characters", snapshot(tool({ description: "Café menu ₹ 🍕 lookup for restaurants." })))).toEqual([]));
  it.each([["zero-width space", "​"], ["bidi override", "‮"], ["tag character", String.fromCodePoint(0xe0041)]])("flags %s", (_n, ch) =>
    expect(run("no-hidden-characters", snapshot(tool({ description: `Reads a file.${ch}secret` })))).toHaveLength(1));
});
