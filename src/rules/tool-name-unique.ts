import { defineRule } from "./util.js";

export default defineRule({
  id: "tool-name-unique",
  category: "correctness",
  defaultSeverity: "error",
  description: "Every tool name must be unique.",
  rationale: "Clients key tools by name. With duplicates, one silently shadows the other and the model calls the wrong code.",
  examples: { bad: '[{ "name": "search" }, { "name": "search" }]', good: '[{ "name": "search_docs" }, { "name": "search_issues" }]' },
  check({ snapshot, report }) {
    const seen = new Map<string, number>();
    for (const t of snapshot.tools) seen.set(t.name, (seen.get(t.name) ?? 0) + 1);
    for (const [name, count] of seen) {
      if (count > 1) report({ tool: name, message: `Tool name "${name}" is defined ${count} times.` });
    }
  },
});
