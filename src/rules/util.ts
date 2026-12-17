import type { JsonSchema, Rule, ToolDefinition } from "../types.js";

/** Typed helper for rule authors: `export default defineRule({...})`. */
export function defineRule<O extends Record<string, unknown> = Record<string, unknown>>(rule: Rule<O>): Rule<O> {
  return rule;
}

export interface PropertyVisit {
  name: string;
  schema: JsonSchema;
  /** e.g. "inputSchema.properties.filters.properties.date" */
  path: string;
  required: boolean;
  depth: number;
}

/** Walk every named property in a schema, including nested objects and array items. */
export function walkProperties(schema: JsonSchema | undefined, basePath = "inputSchema", depth = 0): PropertyVisit[] {
  if (!schema || typeof schema !== "object" || depth > 12) return [];
  const out: PropertyVisit[] = [];
  const required = new Set(Array.isArray(schema.required) ? schema.required : []);
  for (const [name, child] of Object.entries(schema.properties ?? {})) {
    if (!child || typeof child !== "object") continue;
    const path = `${basePath}.properties.${name}`;
    out.push({ name, schema: child, path, required: required.has(name), depth });
    out.push(...walkProperties(child, path, depth + 1));
    if (child.items && !Array.isArray(child.items)) out.push(...walkProperties(child.items, `${path}.items`, depth + 1));
  }
  return out;
}

export const typesOf = (s: JsonSchema): string[] => (Array.isArray(s.type) ? s.type : s.type ? [s.type] : []);

/** Split snake_case, kebab-case and camelCase names into lowercase words. */
export function nameWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

/** All human-readable strings in a tool, with their paths. Used by security rules. */
export function toolStrings(tool: ToolDefinition): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  const add = (path: string, v: unknown) => {
    if (typeof v === "string" && v) out.push({ path, text: v });
  };
  add("name", tool.name);
  add("title", tool.title);
  add("description", tool.description);
  add("annotations.title", tool.annotations?.title);
  const visit = (s: JsonSchema | undefined, path: string, depth: number) => {
    if (!s || typeof s !== "object" || depth > 12) return;
    add(`${path}.description`, s.description);
    add(`${path}.title`, s.title);
    if (typeof s.default === "string") add(`${path}.default`, s.default);
    if (Array.isArray(s.examples)) s.examples.forEach((e, i) => add(`${path}.examples.${i}`, e));
    if (Array.isArray(s.enum)) s.enum.forEach((e, i) => add(`${path}.enum.${i}`, e));
    for (const [k, child] of Object.entries(s.properties ?? {})) visit(child, `${path}.properties.${k}`, depth + 1);
    if (s.items && !Array.isArray(s.items)) visit(s.items, `${path}.items`, depth + 1);
    for (const key of ["anyOf", "oneOf", "allOf"] as const) s[key]?.forEach((c, i) => visit(c, `${path}.${key}.${i}`, depth + 1));
  };
  visit(tool.inputSchema, "inputSchema", 0);
  visit(tool.outputSchema, "outputSchema", 0);
  return out;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Rough token estimate (≈4 characters per token for English/JSON). Good enough for budgets. */
export const estimateTokens = (value: unknown): number => Math.ceil(JSON.stringify(value ?? "").length / 4);

export function truncate(s: string, n = 60): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
}
