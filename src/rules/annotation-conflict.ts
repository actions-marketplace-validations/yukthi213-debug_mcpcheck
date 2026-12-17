import { defineRule } from "./util.js";

export default defineRule({
  id: "annotation-conflict",
  category: "correctness",
  defaultSeverity: "error",
  description: "A tool cannot be both readOnlyHint and destructiveHint.",
  rationale: "Contradictory hints make clients pick one at random: either the user gets no confirmation prompt before data is deleted, or every harmless read asks for approval.",
  examples: { bad: '"annotations": { "readOnlyHint": true, "destructiveHint": true }', good: '"annotations": { "readOnlyHint": true }' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      const a = t.annotations;
      if (a?.readOnlyHint === true && a?.destructiveHint === true) {
        report({ tool: t.name, path: "annotations", message: "readOnlyHint and destructiveHint are both true." });
      }
    }
  },
});
