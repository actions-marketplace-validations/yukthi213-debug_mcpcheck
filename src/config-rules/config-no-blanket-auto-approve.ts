import { DESTRUCTIVE_VERBS } from "../rules/destructive-tool-annotated.js";
import { nameWords } from "../rules/util.js";
import { defineConfigRule } from "./util.js";

export default defineConfigRule({
  id: "config-no-blanket-auto-approve",
  category: "security",
  defaultSeverity: "warn",
  description: "Don't auto-approve every tool of a server, or destructive tools.",
  rationale: "Auto-approved tools run without the user seeing the call. A wildcard approves tools the server adds later, and approving delete/write tools means a single prompt injection can change or destroy data with no human in the loop.",
  examples: {
    bad: '"autoApprove": ["*"]   or Claude Code: "allow": ["mcp__github__*"]',
    good: '"autoApprove": ["search_issues", "get_issue"]',
  },
  check({ config, report }) {
    const destructive = new Set(DESTRUCTIVE_VERBS);
    for (const s of config.servers) {
      for (const t of s.autoApprove) {
        if (t.includes("*")) report({ server: s, key: t, path: `${s.path}.autoApprove`, message: `Auto-approves "${t}", including tools added in future versions.` });
        else if (nameWords(t).some((w) => destructive.has(w))) report({ server: s, key: t, path: `${s.path}.autoApprove`, message: `Auto-approves destructive-sounding tool "${t}".` });
      }
    }
    for (const g of config.grants) {
      const parts = g.pattern.split("__");
      const tool = parts[2];
      if (parts.length === 2 || !tool || tool.includes("*")) {
        report({ file: g.file, line: g.line, path: g.path, message: `Allows "${g.pattern}" without asking: every tool of server "${parts[1] ?? "?"}", now and in future versions.` });
      } else if (nameWords(tool).some((w) => destructive.has(w))) {
        report({ file: g.file, line: g.line, path: g.path, message: `Allows destructive-sounding tool "${g.pattern}" without asking.` });
      }
    }
  },
});
