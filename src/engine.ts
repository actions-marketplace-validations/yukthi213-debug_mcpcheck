/**
 * The pure lint engine: no Node.js APIs, so it also runs in browsers (see the playground).
 * Config-file and plugin loading live in lint.ts.
 */
import { rules as builtInRules } from "./rules/index.js";
import { probeChecks } from "./probe/checks.js";
import type { CheckMeta, Config, Finding, LintResult, Rule, RuleSetting, ServerSnapshot, Severity, SeveritySetting } from "./types.js";

/** Ids that may appear in config besides lint rules (probe checks, config-scan rules). Registered at import time. */
const extraKnown: CheckMeta[] = [...probeChecks];
export function registerKnownChecks(metas: CheckMeta[]) {
  for (const m of metas) if (!extraKnown.some((k) => k.id === m.id)) extraKnown.push(m);
}

/** Effective severity and options for a check, applying the user's config. */
export function resolveSetting(meta: CheckMeta, config: Config = {}): { severity: SeveritySetting; options: Record<string, unknown> } {
  const setting = config.rules?.[meta.id];
  const parsed = setting !== undefined ? parseSetting(meta.id, setting) : { severity: meta.defaultSeverity, options: undefined };
  return { severity: parsed.severity, options: { ...(meta.defaultOptions ?? {}), ...(parsed.options ?? {}) } };
}

const SEVERITIES: SeveritySetting[] = ["off", "info", "warn", "error"];

function parseSetting(id: string, setting: RuleSetting): { severity: SeveritySetting; options?: Record<string, unknown> } {
  const [severity, options] = Array.isArray(setting) ? setting : [setting, undefined];
  if (!SEVERITIES.includes(severity)) throw new Error(`Rule "${id}": severity must be one of ${SEVERITIES.join(", ")} (got ${JSON.stringify(severity)})`);
  return { severity, options };
}

function globToRegExp(glob: string): RegExp {
  return new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
}

export function lint(snapshot: ServerSnapshot, config: Config = {}, extraRules: Rule<any>[] = []): LintResult {
  const all = [...builtInRules, ...extraRules];
  const ids = new Set<string>();
  for (const r of all) {
    if (ids.has(r.id)) throw new Error(`Two rules have the id "${r.id}"`);
    ids.add(r.id);
  }
  for (const k of extraKnown) ids.add(k.id);
  for (const id of Object.keys(config.rules ?? {})) {
    if (!ids.has(id)) throw new Error(`Unknown rule "${id}" in config. Run \`mcpcheck rules\` to list rules.`);
  }

  const ignore = (config.ignoreTools ?? []).map(globToRegExp);
  const tools = snapshot.tools.filter((t) => !ignore.some((re) => re.test(String(t.name))));
  const view: ServerSnapshot = { ...snapshot, tools };

  const findings: Finding[] = [];
  for (const rule of all) {
    const setting = config.rules?.[rule.id];
    const { severity, options } = setting !== undefined ? parseSetting(rule.id, setting) : { severity: rule.defaultSeverity, options: undefined };
    if (severity === "off") continue;
    const sev = severity as Severity;
    try {
      rule.check({
        snapshot: view,
        options: { ...(rule.defaultOptions ?? {}), ...(options ?? {}) },
        report: (f) => findings.push({ ruleId: rule.id, severity: sev, ...f }),
      });
    } catch (e) {
      findings.push({ ruleId: rule.id, severity: "error", message: `Rule crashed: ${(e as Error).message}. Please report this as a bug.` });
    }
  }

  const order: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
  findings.sort((a, b) => (a.tool ?? "").localeCompare(b.tool ?? "") || order[a.severity] - order[b.severity] || a.ruleId.localeCompare(b.ruleId));
  return {
    findings,
    errorCount: findings.filter((f) => f.severity === "error").length,
    warningCount: findings.filter((f) => f.severity === "warn").length,
    infoCount: findings.filter((f) => f.severity === "info").length,
    toolCount: tools.length,
    server: snapshot.server,
  };
}
