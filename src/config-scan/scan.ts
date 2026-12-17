/** Runs config rules over parsed client configs. Pure: works in Node and the browser. */
import { configRules } from "../config-rules/index.js";
import type { ConfigRule } from "../config-rules/util.js";
import { registerKnownChecks, resolveSetting } from "../engine.js";
import type { Config, Finding, LintResult, Severity } from "../types.js";
import { lineOf, type ConfigSnapshot } from "./parse.js";

registerKnownChecks(configRules);

export interface ConfigScanResult extends LintResult {
  files: string[];
  serverCount: number;
}

export function scanConfig(snapshot: ConfigSnapshot, config: Config = {}, extraRules: ConfigRule<any>[] = []): ConfigScanResult {
  const findings: Finding[] = [];
  const ignore = (config.ignoreTools ?? []).map((g) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`));
  const servers = snapshot.servers.filter((s) => !s.disabled && !ignore.some((re) => re.test(s.name)));
  const view: ConfigSnapshot = { ...snapshot, servers };
  for (const rule of [...configRules, ...extraRules]) {
    const { severity, options } = resolveSetting(rule, config);
    if (severity === "off") continue;
    try {
      rule.check({
        config: view,
        options,
        report: ({ server, file, line, path, key, message }) => {
          const f = server?.file ?? file;
          const text = f ? snapshot.sources[f] ?? "" : "";
          const at = line ?? (server ? (key ? lineOf(text, key, server.line) : server.line) : undefined);
          findings.push({ ruleId: rule.id, severity: severity as Severity, tool: server?.name, message, path, file: f, line: at });
        },
      });
    } catch (e) {
      findings.push({ ruleId: rule.id, severity: "error", message: `Rule crashed: ${(e as Error).message}. Please report this as a bug.` });
    }
  }
  const order: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
  findings.sort((a, b) => (a.file ?? "").localeCompare(b.file ?? "") || (a.line ?? 0) - (b.line ?? 0) || order[a.severity] - order[b.severity]);
  return {
    findings,
    errorCount: findings.filter((f) => f.severity === "error").length,
    warningCount: findings.filter((f) => f.severity === "warn").length,
    infoCount: findings.filter((f) => f.severity === "info").length,
    toolCount: servers.length,
    serverCount: servers.length,
    files: snapshot.files,
  };
}
