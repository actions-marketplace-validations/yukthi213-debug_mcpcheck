import { defineRule } from "./util.js";

export default defineRule({
  id: "tool-description-required",
  category: "quality",
  defaultSeverity: "error",
  description: "Every tool needs a description.",
  rationale: "The description is the only thing the model reads to decide when to call a tool. Without one, the tool is either ignored or called at random.",
  examples: { bad: '{ "name": "sync" }', good: '{ "name": "sync", "description": "Upload local changes to the remote workspace. Call after edit_file." }' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      if (typeof t.description !== "string" || !t.description.trim()) {
        report({ tool: t.name, path: "description", message: "Tool has no description." });
      }
    }
  },
});
