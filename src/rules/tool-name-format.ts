import { defineRule } from "./util.js";

const VALID = /^[a-zA-Z0-9_-]{1,64}$/;

export default defineRule({
  id: "tool-name-format",
  category: "compatibility",
  defaultSeverity: "error",
  description: "Tool names should match ^[a-zA-Z0-9_-]{1,64}$.",
  rationale: "Major LLM tool-calling APIs only accept this pattern. Names with dots, spaces, slashes or more than 64 characters are rejected or silently dropped by some clients.",
  examples: { bad: '"name": "files.read"', good: '"name": "files_read"' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      if (typeof t.name !== "string" || !VALID.test(t.name)) {
        const why = typeof t.name !== "string" ? "is not a string" : t.name.length > 64 ? `is ${t.name.length} characters (max 64)` : "contains characters other than letters, digits, _ and -";
        report({ tool: String(t.name), path: "name", message: `Tool name ${JSON.stringify(t.name)} ${why}.` });
      }
    }
  },
});
