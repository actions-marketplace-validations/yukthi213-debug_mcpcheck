import { describe, expect, it } from "vitest";
import { diffSnapshots } from "../src/diff.js";
import { snapshot, tool } from "./helpers.js";
import type { JsonSchema } from "../src/types.js";

const kinds = (a: ReturnType<typeof snapshot>, b: ReturnType<typeof snapshot>) => diffSnapshots(a, b).changes.map((c) => `${c.level}:${c.kind}`).sort();

describe("diffSnapshots", () => {
  it("no changes", () => expect(diffSnapshots(snapshot(tool()), snapshot(tool())).changes).toEqual([]));

  it("tool added / removed", () => {
    expect(kinds(snapshot(tool()), snapshot(tool(), tool({ name: "new_tool" })))).toEqual(["safe:tool-added"]);
    expect(kinds(snapshot(tool(), tool({ name: "old_tool" })), snapshot(tool()))).toEqual(["breaking:tool-removed"]);
  });

  it("parameters: added, removed, now required", () => {
    const base = tool();
    const withOptional = tool({ inputSchema: { ...base.inputSchema, properties: { ...base.inputSchema!.properties, limit: { type: "integer" } } } });
    const withRequired = tool({ inputSchema: { ...withOptional.inputSchema, required: ["query", "limit"] } });
    expect(kinds(snapshot(base), snapshot(withOptional))).toEqual(["safe:param-added"]);
    expect(kinds(snapshot(withOptional), snapshot(withRequired))).toEqual(["breaking:param-now-required"]);
    expect(kinds(snapshot(withOptional), snapshot(base))).toEqual(["breaking:param-removed"]);
  });

  it("types, enums and limits", () => {
    const p = (schema: JsonSchema) => tool({ inputSchema: { type: "object", properties: { x: schema } } });
    expect(kinds(snapshot(p({ type: "string" })), snapshot(p({ type: "integer" })))).toEqual(["breaking:type-changed"]);
    expect(kinds(snapshot(p({ type: "string" })), snapshot(p({ type: ["string", "null"] })))).toEqual(["safe:type-changed"]);
    expect(kinds(snapshot(p({ enum: ["a", "b"] })), snapshot(p({ enum: ["a", "c"] })))).toEqual(["breaking:enum-value-removed", "safe:enum-value-added"]);
    expect(kinds(snapshot(p({ type: "string", maxLength: 100 })), snapshot(p({ type: "string", maxLength: 50 })))).toEqual(["breaking:maxLength-tightened"]);
    expect(kinds(snapshot(p({ type: "string", maxLength: 50 })), snapshot(p({ type: "string", maxLength: 100 })))).toEqual([]);
  });

  it("description and annotation changes are risky", () => {
    expect(kinds(snapshot(tool()), snapshot(tool({ description: "Something else entirely, more words here." })))).toEqual(["risky:description-changed"]);
    expect(kinds(snapshot(tool()), snapshot(tool({ annotations: {} })))).toEqual(["risky:no-longer-read-only"]);
  });

  it("sorts breaking first and counts", () => {
    const r = diffSnapshots(snapshot(tool(), tool({ name: "gone_tool" })), snapshot(tool(), tool({ name: "fresh_tool" })));
    expect(r.changes[0].level).toBe("breaking");
    expect([r.breaking, r.risky, r.safe]).toEqual([1, 0, 1]);
  });
});
