import { defineRule, nameWords } from "./util.js";
import { DESTRUCTIVE_VERBS } from "./destructive-tool-annotated.js";

const READ_VERBS = ["get", "list", "search", "find", "query", "read", "fetch", "lookup", "describe", "show", "view", "count", "check", "validate", "preview", "inspect", "status"];

export default defineRule({
  id: "read-only-tool-annotated",
  category: "security",
  defaultSeverity: "info",
  description: "Tools that only read data should set readOnlyHint: true.",
  rationale: "Clients can run read-only tools without asking the user and can parallelise them. Without the hint, every lookup may trigger an approval prompt and users learn to click \"allow\" without reading.",
  examples: { bad: '{ "name": "search_docs" }', good: '{ "name": "search_docs", "annotations": { "readOnlyHint": true } }' },
  check({ snapshot, report }) {
    const destructive = new Set(DESTRUCTIVE_VERBS);
    for (const t of snapshot.tools) {
      const words = nameWords(t.name);
      if (!words.length || !READ_VERBS.includes(words[0]) || words.some((w) => destructive.has(w))) continue;
      if (t.annotations?.readOnlyHint === undefined) {
        report({ tool: t.name, path: "annotations.readOnlyHint", message: `"${t.name}" looks read-only; set readOnlyHint: true (or false if it changes anything).` });
      }
    }
  },
});
