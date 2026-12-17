import { defineRule, walkProperties } from "./util.js";
import type { JsonSchema } from "../types.js";

export default defineRule({
  id: "required-properties-exist",
  category: "correctness",
  defaultSeverity: "error",
  description: "Every name in a `required` list must be a defined property.",
  rationale: "A required parameter that is not in `properties` can never be filled correctly. Strict validators reject every call, and models invent values.",
  examples: { bad: '{ "type": "object", "properties": { "q": {} }, "required": ["query"] }', good: '{ "type": "object", "properties": { "query": {} }, "required": ["query"] }' },
  check({ snapshot, report }) {
    const checkSchema = (tool: string, s: JsonSchema, path: string) => {
      if (!Array.isArray(s.required)) return;
      const props = s.properties ?? {};
      for (const r of s.required) {
        if (!(r in props)) report({ tool, path: `${path}.required`, message: `"${r}" is required but not defined in properties.` });
      }
    };
    for (const t of snapshot.tools) {
      if (!t.inputSchema) continue;
      checkSchema(t.name, t.inputSchema, "inputSchema");
      for (const p of walkProperties(t.inputSchema)) checkSchema(t.name, p.schema, p.path);
    }
  },
});
