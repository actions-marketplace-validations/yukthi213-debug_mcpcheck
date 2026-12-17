import { defineRule, estimateTokens } from "./util.js";

export default defineRule<{ maxTotalTokens: number; maxToolTokens: number }>({
  id: "context-budget",
  category: "performance",
  defaultSeverity: "warn",
  description: "Tool definitions should fit in a reasonable token budget, both in total and per tool.",
  rationale: "Tool definitions take up the model's context window on every request, which costs money, adds latency, and leaves less room for the user's actual task. The estimate uses about 4 characters per token.",
  defaultOptions: { maxTotalTokens: 10_000, maxToolTokens: 1_500 },
  examples: { bad: "One tool with a 9,000-token schema", good: "Short descriptions, details in parameter descriptions, rarely used options removed" },
  check({ snapshot, report, options }) {
    let total = estimateTokens(snapshot.instructions ?? "");
    for (const t of snapshot.tools) {
      const n = estimateTokens({ name: t.name, description: t.description, inputSchema: t.inputSchema });
      total += n;
      if (n > options.maxToolTokens) report({ tool: t.name, message: `Definition is about ${n.toLocaleString("en-US")} tokens (max ${options.maxToolTokens.toLocaleString("en-US")}).` });
    }
    if (total > options.maxTotalTokens) {
      report({ message: `All tool definitions together are about ${total.toLocaleString("en-US")} tokens (max ${options.maxTotalTokens.toLocaleString("en-US")}).` });
    }
  },
});
