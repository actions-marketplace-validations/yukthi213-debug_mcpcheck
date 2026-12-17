import { defineRule, nameWords } from "./util.js";

const NAME_WORDS = new Set(["exec", "execute", "eval", "shell", "bash", "powershell", "cmd", "terminal", "subprocess", "spawn", "sql"]);
const NAME_PAIRS = [["run", "command"], ["run", "script"], ["run", "code"], ["run", "query"], ["raw", "query"], ["execute", "query"]];
const DESC = /\b(execute|run|evaluate)s?\b.{0,30}\b(arbitrary|any|shell|bash|terminal|system)?\s*(commands?|code|scripts?|sql( queries| statements)?|python|javascript)\b/i;

export default defineRule({
  id: "code-execution-tool",
  category: "security",
  defaultSeverity: "warn",
  description: "Tools that run shell commands, code or raw SQL must not claim to be read-only, and should be marked destructive.",
  rationale: "A tool that executes arbitrary commands or SQL is the highest-risk capability an agent can have: one prompt injection turns it into remote code execution or data loss. Clients rely on annotations to decide when to ask the user. Claiming read-only, or omitting destructiveHint, removes that safety prompt. Prefer narrow tools (\"get_order\") over generic ones (\"run_sql\").",
  examples: {
    bad: '{ "name": "run_command", "annotations": { "readOnlyHint": true } }',
    good: '{ "name": "run_command", "annotations": { "readOnlyHint": false, "destructiveHint": true, "openWorldHint": true } }',
  },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      const words = nameWords(t.name);
      const byName = words.some((w) => NAME_WORDS.has(w)) || NAME_PAIRS.some(([a, b]) => words.includes(a) && words.includes(b));
      const byDesc = DESC.test(t.description ?? "");
      if (!byName && !byDesc) continue;
      const a = t.annotations ?? {};
      if (a.readOnlyHint === true) {
        report({ tool: t.name, path: "annotations.readOnlyHint", message: "Executes commands/code/SQL but is marked readOnlyHint: true, so clients may run it without asking." });
      } else if (a.destructiveHint !== true) {
        report({ tool: t.name, path: "annotations.destructiveHint", message: "Executes commands/code/SQL; set destructiveHint: true so clients ask before running it." });
      }
    }
  },
});
