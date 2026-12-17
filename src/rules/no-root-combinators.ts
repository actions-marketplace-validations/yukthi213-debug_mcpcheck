import { defineRule } from "./util.js";

export default defineRule({
  id: "no-root-combinators",
  category: "compatibility",
  defaultSeverity: "error",
  description: "inputSchema must not use anyOf, oneOf or allOf at the top level.",
  rationale: "Several LLM APIs reject tool schemas with top-level combinators (for example: \"input_schema does not support oneOf, allOf, or anyOf at the top level\"), so the whole server can fail to load in those clients. Put the combinator on a property instead.",
  examples: {
    bad: '{ "type": "object", "oneOf": [{ "required": ["id"] }, { "required": ["email"] }] }',
    good: '{ "type": "object", "properties": { "lookup": { "oneOf": [ ... ] } } }',
  },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      for (const key of ["anyOf", "oneOf", "allOf"] as const) {
        if (t.inputSchema && key in t.inputSchema) {
          report({ tool: t.name, path: `inputSchema.${key}`, message: `Top-level ${key} in inputSchema is rejected by some LLM APIs.` });
        }
      }
    }
  },
});
