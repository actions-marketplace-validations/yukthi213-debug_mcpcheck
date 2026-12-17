import { defineRule, typesOf, walkProperties } from "./util.js";

export default defineRule({
  id: "array-items-defined",
  category: "compatibility",
  defaultSeverity: "warn",
  description: 'Array parameters should define "items".',
  rationale: 'Without "items" the model does not know what to put in the array. Some strict schema validators used by LLM APIs reject arrays without items.',
  examples: { bad: '"tags": { "type": "array" }', good: '"tags": { "type": "array", "items": { "type": "string" } }' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      for (const p of walkProperties(t.inputSchema)) {
        if (typesOf(p.schema).includes("array") && p.schema.items === undefined) {
          report({ tool: t.name, path: p.path, message: `Array parameter "${p.name}" has no "items" schema.` });
        }
      }
    }
  },
});
