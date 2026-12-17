import { configRuleMap } from "../src/config-rules/index.js";
import { buildConfigSnapshot } from "../src/config-scan/parse.js";
import { scanConfig } from "../src/config-scan/scan.js";
import type { Finding, SeveritySetting } from "../src/types.js";

/** Build a config snapshot from one server definition (Claude Desktop / Cursor layout). */
export const server = (def: Record<string, unknown>, name = "svc") =>
  buildConfigSnapshot([{ file: ".cursor/mcp.json", text: JSON.stringify({ mcpServers: { [name]: def } }, null, 2) }]);

export const fromJson = (obj: unknown, file = ".mcp.json") => buildConfigSnapshot([{ file, text: JSON.stringify(obj, null, 2) }]);

export function runConfig(ruleId: string, snap: ReturnType<typeof server>): Finding[] {
  if (!configRuleMap.has(ruleId)) throw new Error(`no config rule ${ruleId}`);
  const rules: Record<string, SeveritySetting> = {};
  for (const id of configRuleMap.keys()) rules[id] = "off";
  rules[ruleId] = "warn";
  return scanConfig(snap, { rules }).findings;
}
