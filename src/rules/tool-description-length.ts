import { defineRule } from "./util.js";

export default defineRule<{ min: number; max: number }>({
  id: "tool-description-length",
  category: "quality",
  defaultSeverity: "warn",
  description: "Tool descriptions should be long enough to be useful, and not so long they flood the context.",
  rationale: "Very short descriptions (\"Gets data\") don't tell the model when to use a tool. Very long ones use up context window on every request and bury the important part.",
  defaultOptions: { min: 20, max: 1500 },
  examples: { bad: '"description": "Search."', good: '"description": "Full-text search over the user\'s notes. Returns up to 20 matches with titles and snippets."' },
  check({ snapshot, report, options }) {
    for (const t of snapshot.tools) {
      const d = t.description?.trim();
      if (!d) continue; // tool-description-required covers this
      if (d.length < options.min) {
        report({ tool: t.name, path: "description", message: `Description is ${d.length} characters (min ${options.min}). Say what it does, when to use it and what it returns.` });
      } else if (d.length > options.max) {
        report({ tool: t.name, path: "description", message: `Description is ${d.length} characters (max ${options.max}). Move details into parameter descriptions.` });
      }
    }
  },
});
