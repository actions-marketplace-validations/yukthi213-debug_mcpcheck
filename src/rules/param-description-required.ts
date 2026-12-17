import { defineRule, walkProperties } from "./util.js";

export default defineRule<{ ignoreSelfExplanatory: boolean }>({
  id: "param-description-required",
  category: "quality",
  defaultSeverity: "warn",
  description: "Parameters should have descriptions.",
  rationale: "Models fill parameters from their names and descriptions. A description that gives the format, units and an example (\"ISO date, e.g. 2026-10-01\") prevents most wrong-argument errors.",
  defaultOptions: { ignoreSelfExplanatory: true },
  examples: { bad: '"since": { "type": "string" }', good: '"since": { "type": "string", "description": "Start date, inclusive, as YYYY-MM-DD" }' },
  check({ snapshot, report, options }) {
    // Parameters whose meaning is unambiguous from the name and an enum/const.
    for (const t of snapshot.tools) {
      for (const p of walkProperties(t.inputSchema)) {
        if (p.schema.description?.trim()) continue;
        if (options.ignoreSelfExplanatory && (p.schema.enum || p.schema.const !== undefined || p.schema.$ref)) continue;
        report({ tool: t.name, path: p.path, message: `Parameter "${p.name}" has no description.` });
      }
    }
  },
});
