import { defineRule, typesOf, walkProperties } from "./util.js";

export default defineRule({
  id: "string-length-bounded",
  category: "security",
  defaultSeverity: "off",
  description: "String parameters should limit their size with maxLength, enum, pattern or format. (Opt-in.)",
  rationale: "Unbounded strings let a confused or hijacked model send megabytes of data, or smuggle exfiltrated content through a free-text field. Bounds also document what is expected.",
  examples: { bad: '"query": { "type": "string" }', good: '"query": { "type": "string", "maxLength": 500 }' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      for (const p of walkProperties(t.inputSchema)) {
        const s = p.schema;
        if (!typesOf(s).includes("string")) continue;
        if (s.maxLength !== undefined || s.enum || s.const !== undefined || s.pattern || s.format) continue;
        report({ tool: t.name, path: p.path, message: `String parameter "${p.name}" has no maxLength, enum, pattern or format.` });
      }
    }
  },
});
