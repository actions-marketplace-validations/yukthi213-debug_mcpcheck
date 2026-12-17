import { typesOf, walkProperties } from "./rules/util.js";
import type { JsonSchema, ServerSnapshot, ToolDefinition } from "./types.js";

export type ChangeLevel = "breaking" | "risky" | "safe";

export interface Change {
  level: ChangeLevel;
  tool: string;
  kind: string;
  message: string;
}

export interface DiffResult {
  changes: Change[];
  breaking: number;
  risky: number;
  safe: number;
}

/**
 * Compares two snapshots of the same server and classifies every change from the point of view of
 * existing callers (agents, prompts, workflows, other code that already calls these tools):
 *  - breaking: calls that used to work can now fail
 *  - risky:    calls still work but behaviour or model choices may change
 *  - safe:     purely additive
 */
export function diffSnapshots(before: ServerSnapshot, after: ServerSnapshot): DiffResult {
  const changes: Change[] = [];
  const add = (level: ChangeLevel, tool: string, kind: string, message: string) => changes.push({ level, tool, kind, message });
  const oldTools = new Map(before.tools.map((t) => [t.name, t]));
  const newTools = new Map(after.tools.map((t) => [t.name, t]));

  for (const [name] of oldTools) {
    if (!newTools.has(name)) add("breaking", name, "tool-removed", `Tool "${name}" was removed.`);
  }
  for (const [name] of newTools) {
    if (!oldTools.has(name)) add("safe", name, "tool-added", `Tool "${name}" was added.`);
  }
  for (const [name, oldTool] of oldTools) {
    const newTool = newTools.get(name);
    if (newTool) compareTool(oldTool, newTool, add);
  }

  const rank: Record<ChangeLevel, number> = { breaking: 0, risky: 1, safe: 2 };
  changes.sort((a, b) => rank[a.level] - rank[b.level] || a.tool.localeCompare(b.tool));
  return {
    changes,
    breaking: changes.filter((c) => c.level === "breaking").length,
    risky: changes.filter((c) => c.level === "risky").length,
    safe: changes.filter((c) => c.level === "safe").length,
  };
}

type Add = (level: ChangeLevel, tool: string, kind: string, message: string) => void;

function compareTool(a: ToolDefinition, b: ToolDefinition, add: Add) {
  const name = a.name;
  const oldProps = new Map(walkProperties(a.inputSchema).map((p) => [p.path, p]));
  const newProps = new Map(walkProperties(b.inputSchema).map((p) => [p.path, p]));
  const label = (path: string) => path.replace(/^inputSchema\.properties\./, "").replace(/\.properties\./g, ".");

  for (const [path, p] of oldProps) {
    if (!newProps.has(path)) add("breaking", name, "param-removed", `Parameter "${label(path)}" was removed${p.required ? "" : " (callers that send it may now fail validation)"}.`);
  }
  for (const [path, p] of newProps) {
    const old = oldProps.get(path);
    if (!old) {
      if (p.required) add("breaking", name, "required-param-added", `New required parameter "${label(path)}". Existing calls don't send it.`);
      else add("safe", name, "param-added", `New optional parameter "${label(path)}".`);
      continue;
    }
    if (!old.required && p.required) add("breaking", name, "param-now-required", `Parameter "${label(path)}" is now required.`);
    if (old.required && !p.required) add("safe", name, "param-now-optional", `Parameter "${label(path)}" is now optional.`);
    compareSchema(name, label(path), old.schema, p.schema, add);
  }

  if (a.inputSchema?.additionalProperties !== false && b.inputSchema?.additionalProperties === false) {
    add("breaking", name, "additional-properties-closed", "inputSchema now sets additionalProperties: false; calls with extra arguments will be rejected.");
  }

  const wasDestructive = a.annotations?.destructiveHint === true;
  const isDestructive = b.annotations?.destructiveHint === true;
  if (!wasDestructive && isDestructive) add("risky", name, "now-destructive", "Tool is now marked destructive; clients may start asking users for confirmation.");
  if (wasDestructive && !isDestructive) add("risky", name, "no-longer-destructive", "destructiveHint was removed; clients may stop asking users before running this tool.");
  if (a.annotations?.readOnlyHint === true && b.annotations?.readOnlyHint !== true) add("risky", name, "no-longer-read-only", "Tool is no longer marked read-only.");

  if ((a.description ?? "") !== (b.description ?? "")) {
    add("risky", name, "description-changed", "Description changed. Models choose tools from descriptions, so re-run your evals.");
  }
}

function compareSchema(tool: string, param: string, a: JsonSchema, b: JsonSchema, add: Add) {
  const ta = typesOf(a).sort().join("|");
  const tb = typesOf(b).sort().join("|");
  if (ta && tb && ta !== tb) {
    const widened = typesOf(a).every((t) => typesOf(b).includes(t));
    add(widened ? "safe" : "breaking", tool, "type-changed", `Parameter "${param}" type changed from ${ta} to ${tb}.`);
  }
  if (Array.isArray(a.enum) && Array.isArray(b.enum)) {
    const removed = a.enum.filter((v) => !b.enum!.some((w) => JSON.stringify(w) === JSON.stringify(v)));
    const added = b.enum.filter((v) => !a.enum!.some((w) => JSON.stringify(w) === JSON.stringify(v)));
    if (removed.length) add("breaking", tool, "enum-value-removed", `Parameter "${param}" no longer accepts ${removed.map((v) => JSON.stringify(v)).join(", ")}.`);
    if (added.length) add("safe", tool, "enum-value-added", `Parameter "${param}" now also accepts ${added.map((v) => JSON.stringify(v)).join(", ")}.`);
  } else if (!Array.isArray(a.enum) && Array.isArray(b.enum)) {
    add("breaking", tool, "enum-added", `Parameter "${param}" is now restricted to ${b.enum.map((v) => JSON.stringify(v)).join(", ")}.`);
  }
  for (const key of ["maxLength", "maximum", "maxItems"] as const) {
    const x = a[key] as number | undefined;
    const y = b[key] as number | undefined;
    if (y !== undefined && (x === undefined || y < x)) add("breaking", tool, `${key}-tightened`, `Parameter "${param}" ${key} tightened to ${y}${x !== undefined ? ` (was ${x})` : ""}.`);
  }
  for (const key of ["minLength", "minimum", "minItems"] as const) {
    const x = a[key] as number | undefined;
    const y = b[key] as number | undefined;
    if (y !== undefined && (x === undefined || y > x)) add("breaking", tool, `${key}-tightened`, `Parameter "${param}" ${key} raised to ${y}${x !== undefined ? ` (was ${x})` : ""}.`);
  }
  if (b.pattern && a.pattern !== b.pattern) add("breaking", tool, "pattern-changed", `Parameter "${param}" pattern changed to /${b.pattern}/.`);
}
