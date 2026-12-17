/**
 * A small, dependency-free JSON Schema validator covering the keywords MCP tools actually use.
 * It is deliberately conservative: unknown keywords are ignored, so it never reports a false mismatch
 * because of a feature it doesn't implement.
 */
import type { JsonSchema } from "../types.js";

export interface SchemaError {
  path: string;
  message: string;
}

const typeOf = (v: unknown): string =>
  v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;

function matchesType(v: unknown, t: string): boolean {
  const actual = typeOf(v);
  if (t === "number") return actual === "number" || actual === "integer";
  return actual === t;
}

export function validate(value: unknown, schema: JsonSchema | undefined, path = "$", depth = 0): SchemaError[] {
  if (!schema || typeof schema !== "object" || depth > 20) return [];
  const errors: SchemaError[] = [];
  const err = (message: string, p = path) => errors.push({ path: p, message });

  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (types.length && !types.some((t) => matchesType(value, t))) {
    err(`expected ${types.join(" or ")}, got ${typeOf(value)}`);
    return errors; // further checks would only add noise
  }
  if (schema.const !== undefined && JSON.stringify(value) !== JSON.stringify(schema.const)) err(`must equal ${JSON.stringify(schema.const)}`);
  if (Array.isArray(schema.enum) && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    err(`must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}`);
  }

  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) err(`shorter than minLength ${schema.minLength}`);
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) err(`longer than maxLength ${schema.maxLength}`);
    if (typeof schema.pattern === "string") {
      try {
        if (!new RegExp(schema.pattern, "u").test(value)) err(`does not match pattern /${schema.pattern}/`);
      } catch {
        /* invalid pattern in the schema itself: not the value's fault */
      }
    }
  }
  if (typeof value === "number") {
    const n = (k: string) => (typeof schema[k] === "number" ? (schema[k] as number) : undefined);
    if (n("minimum") !== undefined && value < n("minimum")!) err(`less than minimum ${n("minimum")}`);
    if (n("maximum") !== undefined && value > n("maximum")!) err(`greater than maximum ${n("maximum")}`);
    if (n("exclusiveMinimum") !== undefined && value <= n("exclusiveMinimum")!) err(`not greater than ${n("exclusiveMinimum")}`);
    if (n("exclusiveMaximum") !== undefined && value >= n("exclusiveMaximum")!) err(`not less than ${n("exclusiveMaximum")}`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) err(`fewer than ${schema.minItems} items`);
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) err(`more than ${schema.maxItems} items`);
    if (schema.items && !Array.isArray(schema.items)) value.forEach((v, i) => errors.push(...validate(v, schema.items as JsonSchema, `${path}[${i}]`, depth + 1)));
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    for (const r of Array.isArray(schema.required) ? schema.required : []) {
      if (!(r in obj)) err(`missing required property "${r}"`);
    }
    const props = schema.properties ?? {};
    for (const [k, v] of Object.entries(obj)) {
      if (props[k]) errors.push(...validate(v, props[k], `${path}.${k}`, depth + 1));
      else if (schema.additionalProperties === false) err(`unexpected property "${k}"`);
    }
  }
  if (Array.isArray(schema.allOf)) for (const s of schema.allOf) errors.push(...validate(value, s, path, depth + 1));
  if (Array.isArray(schema.anyOf) && !schema.anyOf.some((s) => validate(value, s, path, depth + 1).length === 0)) err("matches none of anyOf");
  if (Array.isArray(schema.oneOf) && schema.oneOf.filter((s) => validate(value, s, path, depth + 1).length === 0).length !== 1) err("must match exactly one of oneOf");
  return errors;
}
