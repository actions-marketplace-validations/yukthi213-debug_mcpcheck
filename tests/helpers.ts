import { lint } from "../src/lint.js";
import { ruleMap } from "../src/rules/index.js";
import type { Finding, ServerSnapshot, SeveritySetting, ToolDefinition } from "../src/types.js";

/** A well-formed tool that passes every default rule. Override fields to make it bad. */
export function tool(overrides: Partial<ToolDefinition> = {}): ToolDefinition {
  return {
    name: "search_notes",
    description: "Full-text search over the user's notes. Returns up to 20 matches with title and snippet.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Words to search for", maxLength: 200 } },
      required: ["query"],
    },
    annotations: { readOnlyHint: true },
    ...overrides,
  };
}

export const snapshot = (...tools: ToolDefinition[]): ServerSnapshot => ({ tools });

/** Run exactly one rule (enabled at "warn" if it's opt-in) and return its findings. */
export function run(ruleId: string, snap: ServerSnapshot, options?: Record<string, unknown>): Finding[] {
  const rule = ruleMap.get(ruleId);
  if (!rule) throw new Error(`no rule ${ruleId}`);
  const rules: Record<string, SeveritySetting | [SeveritySetting, Record<string, unknown>]> = {};
  for (const id of ruleMap.keys()) rules[id] = "off";
  const sev: SeveritySetting = rule.defaultSeverity === "off" ? "warn" : rule.defaultSeverity;
  rules[ruleId] = options ? [sev, options] : sev;
  return lint(snap, { rules }).findings;
}
