import { defineRule, walkProperties } from "./util.js";

export default defineRule({
  id: "property-type-required",
  category: "compatibility",
  defaultSeverity: "warn",
  description: "Every parameter should declare a type (or enum, const, $ref or a combinator).",
  rationale: "Untyped parameters force the model to guess. Some clients also reject schemas whose properties have no type.",
  examples: { bad: '"limit": { "description": "Max results" }', good: '"limit": { "type": "integer", "description": "Max results" }' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      for (const p of walkProperties(t.inputSchema)) {
        const s = p.schema;
        const typed = s.type !== undefined || s.enum !== undefined || s.const !== undefined || s.$ref !== undefined || s.anyOf || s.oneOf || s.allOf;
        if (!typed) report({ tool: t.name, path: p.path, message: `Parameter "${p.name}" has no type.` });
      }
    }
  },
});
