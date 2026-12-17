import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("tool-name-format", () => {
  it.each(["search_notes", "get-user", "A1"])("accepts %s", (name) => expect(run("tool-name-format", snapshot(tool({ name })))).toEqual([]));
  it.each(["files.read", "read file", "a/b", "x".repeat(65)])("rejects %s", (name) => expect(run("tool-name-format", snapshot(tool({ name })))).toHaveLength(1));
});
