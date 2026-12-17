/**
 * `mcpcheck probe`: calls a live server's tools with generated inputs and checks how they behave.
 *
 * Safety model: by default only tools annotated readOnlyHint: true are called. Anything else must be
 * opted in by name with --allow, and should only ever be pointed at a test environment.
 */
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CallToolResultSchema, ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import { resolveSetting } from "../engine.js";
import { HIDDEN } from "../rules/no-hidden-characters.js";
import { INJECTION_PATTERNS } from "../rules/no-prompt-injection.js";
import { SECRET_PATTERNS } from "../rules/no-secrets.js";
import { truncate } from "../rules/util.js";
import { invalidInputs, sampleValue, validInput } from "../schema/sample.js";
import { validate } from "../schema/validate.js";
import type { Config, Finding, LintResult, ServerSnapshot, Severity, ToolDefinition } from "../types.js";
import { checkAuth } from "./auth.js";
import { probeCheckMap } from "./checks.js";

export interface ProbeOptions {
  /** Tool names or globs to call even though they are not read-only. */
  allow?: string[];
  config?: Config;
  /** Per-call timeout in ms (default 15000). */
  callTimeoutMs?: number;
  /** Called before each tool call, e.g. for progress output. */
  onCall?: (tool: string, label: string) => void;
  /** Tools probed in parallel (default 4). Calls to one tool stay sequential. */
  concurrency?: number;
  /** Stop after this many calls in total (default 5000). */
  maxCalls?: number;
  /** Stop after this many ms in total (default 300000). */
  budgetMs?: number;
  /** For HTTP servers: run authentication checks against this URL with these headers. */
  http?: { url: string; headers: Record<string, string> };
}

class BudgetExceeded extends Error {}

export interface CallRecord {
  tool: string;
  label: string;
  input: Record<string, unknown>;
  outcome: "ok" | "tool-error" | "invalid-params" | "crash" | "timeout";
  ms: number;
  bytes: number;
  message?: string;
}

export interface ProbeResult extends LintResult {
  calls: CallRecord[];
  skipped: string[];
}

export const LEAK_PATTERNS: Array<{ label: string; re: RegExp }> = [
  { label: "JavaScript stack trace", re: /\n\s+at [^\n]+?[:(][^\n]*\d+:\d+\)?/ },
  { label: "Python traceback", re: /Traceback \(most recent call last\)|File "[^"]+", line \d+/ },
  { label: "Java stack trace", re: /\bat [\w$.]+\([\w$]+\.java:\d+\)/ },
  { label: "Go panic", re: /goroutine \d+ \[running\]|panic: runtime error/ },
  { label: "server file path", re: /(?:^|[\s("'])(?:\/(?:home|Users|srv|var|opt|app|usr|root)\/[\w.@-]+\/[\w./@-]+|[A-Z]:\\(?:Users|Program Files|inetpub|srv)\\[^\s"']+)/ },
  { label: "database error", re: /syntax error at or near|SQLSTATE|\bORA-\d{5}|SQLITE_ERROR|violates (?:unique|foreign key|not-null) constraint|relation "[^"]+" does not exist|You have an error in your SQL syntax/i },
  { label: "internal network address", re: /ECONNREFUSED (?:10|127|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d+\.\d+/ },
];

const globRe = (g: string) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);

export function selectTools(tools: ToolDefinition[], allow: string[] = []) {
  const allowed = allow.map(globRe);
  const run: ToolDefinition[] = [];
  const skipped: ToolDefinition[] = [];
  for (const t of tools) {
    if (t.annotations?.readOnlyHint === true || allowed.some((re) => re.test(t.name))) run.push(t);
    else skipped.push(t);
  }
  return { run, skipped };
}

const textOf = (content: unknown): string =>
  Array.isArray(content) ? content.map((c) => (c && typeof c === "object" && "text" in c ? String((c as { text: unknown }).text) : "")).join("\n") : "";

async function rawCall(client: Client, tool: ToolDefinition, label: string, input: Record<string, unknown>, timeout: number) {
  const started = performance.now();
  try {
    const result = await client.request({ method: "tools/call", params: { name: tool.name, arguments: input } }, CallToolResultSchema, { timeout });
    const text = textOf(result.content);
    const structured = result.structuredContent;
    const body = structured !== undefined ? `${text}\n${JSON.stringify(structured)}` : text;
    return {
      record: { tool: tool.name, label, input, outcome: result.isError ? "tool-error" : "ok", ms: Math.round(performance.now() - started), bytes: Buffer.byteLength(body), message: result.isError ? text : undefined } as CallRecord,
      text: body,
      structured,
      isError: Boolean(result.isError),
    };
  } catch (e) {
    const ms = Math.round(performance.now() - started);
    const code = e instanceof McpError ? e.code : undefined;
    const outcome: CallRecord["outcome"] = code === ErrorCode.RequestTimeout ? "timeout" : code === ErrorCode.InvalidParams ? "invalid-params" : "crash";
    const message = (e as Error).message;
    return { record: { tool: tool.name, label, input, outcome, ms, bytes: 0, message } as CallRecord, text: message, structured: undefined, isError: true };
  }
}

export async function probe(client: Client, snapshot: ServerSnapshot, opts: ProbeOptions = {}): Promise<ProbeResult> {
  const config = opts.config ?? {};
  const timeout = opts.callTimeoutMs ?? 15_000;
  const maxCalls = opts.maxCalls ?? 5000;
  const budgetMs = opts.budgetMs ?? 300_000;
  const started = Date.now();
  let issued = 0;
  /** Every tool call goes through here, so the budget and call limit are enforced in one place. */
  const call = (c: Client, tool: ToolDefinition, label: string, input: Record<string, unknown>, t: number) => {
    if (issued >= maxCalls || Date.now() - started > budgetMs) throw new BudgetExceeded();
    issued++;
    return rawCall(c, tool, label, input, Math.min(t, Math.max(1000, budgetMs - (Date.now() - started))));
  };
  const findings: Finding[] = [];
  const calls: CallRecord[] = [];
  const report = (id: string, tool: string | undefined, message: string, path?: string) => {
    const meta = probeCheckMap.get(id)!;
    const { severity } = resolveSetting(meta, config);
    if (severity !== "off") findings.push({ ruleId: id, severity: severity as Severity, tool, message, path });
  };
  const opt = (id: string) => resolveSetting(probeCheckMap.get(id)!, config).options;
  const once = new Set<string>();
  const reportOnce = (id: string, tool: string, message: string, path?: string) => {
    const k = `${id}|${tool}|${message}`;
    if (!once.has(k)) (once.add(k), report(id, tool, message, path));
  };
  // Grouped findings: one per check per tool, listing every distinct detail.
  const buckets = new Map<string, { id: string; tool: string; header: string; details: string[] }>();
  const collect = (id: string, tool: string, header: string, detail: string) => {
    const k = `${id}|${tool}|${header}`;
    const b = buckets.get(k) ?? { id, tool, header, details: [] };
    if (!b.details.includes(detail)) b.details.push(detail);
    buckets.set(k, b);
  };

  if (opts.http) {
    for (const f of await checkAuth(opts.http.url, opts.http.headers, Math.min(timeout, 10_000))) report(f.id, undefined, f.message);
  }

  const ignore = (config.ignoreTools ?? []).map(globRe);
  const tools = snapshot.tools.filter((t) => !ignore.some((re) => re.test(t.name)));
  const { run, skipped } = selectTools(tools, opts.allow);
  for (const t of skipped) report("probe-skipped", t.name, "Not called: not marked readOnlyHint: true. Use --allow to test it against a test environment.");

  const scanErrorText = (tool: string, text: string) => {
    for (const { label, re } of LEAK_PATTERNS) {
      const m = text.match(re);
      if (m) collect("probe-error-leaks-internals", tool, "Error messages expose internals", `${label} "${truncate(m[0].trim().replace(/^[("']+/, ""), 60)}"`);
    }
  };
  const scanOutput = (tool: string, text: string, label: string) => {
    for (const { name, re } of SECRET_PATTERNS) {
      const m = text.match(re);
      if (m) collect("probe-output-secrets", tool, "Result contains possible secrets", `${name} "${m[0].slice(0, 6)}…"`);
    }
    for (const { label: what, re } of INJECTION_PATTERNS) {
      const m = text.match(re);
      if (m) collect("probe-output-injection", tool, "Result contains text aimed at the model (indirect prompt injection)", `${what} ("${truncate(m[0], 50)}")`);
    }
    const h = text.match(HIDDEN);
    if (h) reportOnce("probe-output-hidden-characters", tool, `Result (${label}) contains invisible character U+${h[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}.`);
  };

  const testTool = async (tool: ToolDefinition) => {
    const schema = tool.inputSchema ?? { type: "object" };
    const minimal = validInput(schema);
    const full = sampleValue(schema, "", 0, true) as Record<string, unknown>;
    const valid: Array<[string, Record<string, unknown>]> = [["valid input", minimal]];
    if (JSON.stringify(full) !== JSON.stringify(minimal) && validate(full, schema).length === 0) valid.push(["valid input with optional fields", full]);

    for (const [label, input] of valid) {
      opts.onCall?.(tool.name, label);
      const r = await call(client, tool, label, input, timeout);
      calls.push(r.record);
      const shown = truncate(JSON.stringify(input), 80);
      if (r.record.outcome === "timeout") reportOnce("probe-timeout", tool.name, `No response within ${timeout / 1000}s for ${shown}.`);
      else if (r.record.outcome === "crash") reportOnce("probe-crash", tool.name, `Crashed on ${label} ${shown}: ${truncate(r.text, 100)}`);
      else if (r.isError) reportOnce("probe-valid-input-rejected", tool.name, `Rejected ${label} ${shown}: "${truncate(r.text, 100)}". Tighten the schema to match what the code accepts.`);
      if (r.isError) scanErrorText(tool.name, r.text);
      else {
        scanOutput(tool.name, r.text, label);
        if (tool.outputSchema) {
          if (r.structured === undefined) reportOnce("probe-output-schema-mismatch", tool.name, "Declares an outputSchema but returned no structuredContent.", "outputSchema");
          else {
            const errs = validate(r.structured, tool.outputSchema);
            if (errs.length) reportOnce("probe-output-schema-mismatch", tool.name, `structuredContent does not match outputSchema: ${errs.slice(0, 3).map((e) => `${e.path} ${e.message}`).join("; ")}.`, "outputSchema");
          }
        }
      }
      const maxMs = Number(opt("probe-slow").maxMs);
      if (r.record.outcome !== "timeout" && r.record.ms > maxMs) reportOnce("probe-slow", tool.name, `Took ${(r.record.ms / 1000).toFixed(1)}s (max ${(maxMs / 1000).toFixed(1)}s).`);
      const maxBytes = Number(opt("probe-large-output").maxBytes);
      if (r.record.bytes > maxBytes) reportOnce("probe-large-output", tool.name, `Returned ${Math.round(r.record.bytes / 1024)} KB (max ${Math.round(maxBytes / 1024)} KB), about ${Math.round(r.record.bytes / 4).toLocaleString("en-US")} tokens.`);
    }

    // Looseness check: the generator uses name hints ("day" -> a date). If a hinted value works but a plain
    // string that equally satisfies the schema is rejected, the schema allows more than the code accepts.
    const firstOk = calls.find((c) => c.tool === tool.name && c.label === "valid input")?.outcome === "ok";
    if (firstOk) {
      const loose = Object.entries(schema.properties ?? {})
        .filter(([k, s]) => k in minimal && typeof minimal[k] === "string" && minimal[k] !== "test" && s.type === "string" && !s.format && !s.pattern && !s.enum && s.const === undefined)
        .slice(0, 3);
      for (const [k] of loose) {
        const input = { ...minimal, [k]: "test" };
        if (validate(input, schema).length) continue;
        const label = `plain string for "${k}"`;
        opts.onCall?.(tool.name, label);
        const r = await call(client, tool, label, input, timeout);
        calls.push(r.record);
        if (r.isError && r.record.outcome !== "timeout") {
          reportOnce("probe-valid-input-rejected", tool.name, `Accepts ${JSON.stringify(minimal[k])} for "${k}" but rejects "test", which its schema allows ("${truncate(r.text, 60)}"). Add a format, pattern or enum to "${k}".`, `inputSchema.properties.${k}`);
          scanErrorText(tool.name, r.text);
        }
      }
    }

    for (const c of invalidInputs(schema)) {
      opts.onCall?.(tool.name, c.label);
      const r = await call(client, tool, c.label, c.input, timeout);
      calls.push(r.record);
      if (r.record.outcome === "ok") collect("probe-invalid-input-accepted", tool.name, "Accepted invalid input without an error", c.label);
      else if (r.record.outcome === "crash") collect("probe-crash", tool.name, "Crashed on invalid input instead of returning a validation error", c.label);
      else if (r.record.outcome === "timeout") reportOnce("probe-timeout", tool.name, `No response within ${timeout / 1000}s for invalid input (${c.label}).`);
      if (r.isError) scanErrorText(tool.name, r.text);
    }
  };

  // Probe tools in parallel; each tool's own calls stay sequential.
  const queue = [...run];
  const untested: string[] = [];
  const workers = Array.from({ length: Math.max(1, Math.min(opts.concurrency ?? 4, queue.length)) }, async () => {
    while (queue.length) {
      const tool = queue.shift()!;
      try {
        await testTool(tool);
      } catch (e) {
        if (!(e instanceof BudgetExceeded)) throw e;
        untested.push(tool.name, ...queue.splice(0).map((t) => t.name));
      }
    }
  });
  await Promise.all(workers);
  if (untested.length) {
    const why = issued >= maxCalls ? `call limit of ${maxCalls} reached` : `time budget of ${Math.round(budgetMs / 1000)}s used up`;
    report("probe-incomplete", undefined, `Stopped early (${why}); ${untested.length} tool${untested.length === 1 ? "" : "s"} not fully tested: ${untested.slice(0, 10).join(", ")}${untested.length > 10 ? ", …" : ""}.`);
  }

  for (const b of buckets.values()) report(b.id, b.tool, `${b.header}: ${b.details.join("; ")}.`);

  const order: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
  findings.sort((a, b) => (a.tool ?? "").localeCompare(b.tool ?? "") || order[a.severity] - order[b.severity] || a.ruleId.localeCompare(b.ruleId));
  return {
    findings,
    errorCount: findings.filter((f) => f.severity === "error").length,
    warningCount: findings.filter((f) => f.severity === "warn").length,
    infoCount: findings.filter((f) => f.severity === "info").length,
    toolCount: run.length,
    server: snapshot.server,
    calls,
    skipped: skipped.map((t) => t.name),
  };
}
