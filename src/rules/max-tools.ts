import { defineRule } from "./util.js";

export default defineRule<{ max: number }>({
  id: "max-tools",
  category: "performance",
  defaultSeverity: "warn",
  description: "Servers with very many tools make tool selection worse.",
  rationale: "Every tool definition is sent with every request. Past a few dozen tools, models pick the wrong one more often and some clients cap the total. Group related operations or split the server.",
  defaultOptions: { max: 40 },
  examples: { bad: "120 tools in one server", good: "15 focused tools; rarely-used ones moved to a second server" },
  check({ snapshot, report, options }) {
    if (snapshot.tools.length > options.max) {
      report({ message: `Server exposes ${snapshot.tools.length} tools (max ${options.max}).` });
    }
  },
});
