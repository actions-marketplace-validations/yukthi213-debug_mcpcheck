import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

const id = "open-world-tool-annotated";
describe(id, () => {
  it("passes when openWorldHint is set either way", () => {
    expect(run(id, snapshot(tool({ name: "fetch_url", annotations: { readOnlyHint: true, openWorldHint: true } })))).toEqual([]);
    expect(run(id, snapshot(tool({ name: "send_email", annotations: { openWorldHint: false } })))).toEqual([]);
  });
  it.each(["fetch_url", "send_email", "post_to_slack", "webBrowse"])("flags %s", (name) => expect(run(id, snapshot(tool({ name, annotations: {} })))).toHaveLength(1));
  it("ignores internal tools", () => expect(run(id, snapshot(tool()))).toEqual([]));
});
