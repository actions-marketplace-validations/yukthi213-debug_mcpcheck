import { describe, expect, it } from "vitest";
import type { JsonSchema } from "../../src/types.js";
import { run, snapshot, tool } from "../helpers.js";

const id = "unrestricted-path-or-url-param";
const props = (properties: Record<string, JsonSchema>) => snapshot(tool({ inputSchema: { type: "object", properties } }));
describe(id, () => {
  it("passes constrained or unrelated params", () => {
    expect(run(id, props({ path: { type: "string", pattern: "^[\\w./-]+$" }, url: { type: "string", enum: ["https://a.dev"] }, query: { type: "string" } }))).toEqual([]);
  });
  it.each([["path"], ["file_path"], ["output_dir"], ["url"], ["webhook_url"]])("flags %s", (name) => expect(run(id, props({ [name]: { type: "string" } }))).toHaveLength(1));
  it("flags format: uri", () => expect(run(id, props({ target: { type: "string", format: "uri" } }))[0].message).toMatch(/SSRF/));
});
