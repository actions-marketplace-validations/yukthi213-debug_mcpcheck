import { defineRule, nameWords } from "./util.js";

export const DESTRUCTIVE_VERBS = ["delete", "remove", "drop", "destroy", "purge", "truncate", "wipe", "erase", "revoke", "terminate", "kill", "reset", "overwrite", "uninstall", "deprovision", "cancel", "archive", "unlink", "rm"];

export default defineRule<{ verbs: string[] }>({
  id: "destructive-tool-annotated",
  category: "security",
  defaultSeverity: "warn",
  description: "Tools whose names say they delete or overwrite data should set destructiveHint: true.",
  rationale: "Clients use destructiveHint to ask the user before running a tool. Without it, an agent can delete data with no confirmation. Per the MCP spec, destructiveHint defaults to true only when readOnlyHint is false, and many clients only prompt when it's explicit.",
  defaultOptions: { verbs: DESTRUCTIVE_VERBS },
  examples: { bad: '{ "name": "delete_file" }', good: '{ "name": "delete_file", "annotations": { "destructiveHint": true } }' },
  check({ snapshot, report, options }) {
    const verbs = new Set(options.verbs);
    for (const t of snapshot.tools) {
      const hit = nameWords(t.name).find((w) => verbs.has(w));
      if (hit && t.annotations?.destructiveHint !== true) {
        report({ tool: t.name, path: "annotations.destructiveHint", message: `Name contains "${hit}" but destructiveHint is not true.` });
      }
    }
  },
});
