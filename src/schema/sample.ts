/**
 * Generates test inputs from a tool's inputSchema for `mcpcheck probe`.
 *  - validInput: the smallest input that satisfies the schema, using defaults, examples, enums,
 *    formats and parameter-name hints ("date", "email", "url", ...) so real servers accept it.
 *  - invalidInputs: inputs a correct server must reject (missing required field, wrong type, too long).
 */
import type { JsonSchema } from "../types.js";
import { validate } from "./validate.js";

const today = () => new Date().toISOString().slice(0, 10);

const NAME_HINTS: Array<[RegExp, () => unknown]> = [
  [/(^|_)(date|day|since|until|from|to|start|end)(_|$)|date/i, today],
  [/month/i, () => today().slice(0, 7)],
  [/year/i, () => today().slice(0, 4)],
  [/time|timestamp/i, () => new Date().toISOString()],
  [/e-?mail/i, () => "test@example.com"],
  [/ur[il]|link|endpoint|website/i, () => "https://example.com"],
  [/phone/i, () => "+15555550100"],
  [/(^|_)(lang|language|locale)(_|$)/i, () => "en"],
  [/currency/i, () => "USD"],
  [/country/i, () => "US"],
  [/(^|_)(path|file|filename|dir|directory)(_|$)/i, () => "README.md"],
  [/(^|_)(q|query|search|term|keyword|text|prompt|message)(_|$)/i, () => "test"],
  [/(^|_)(id|uuid)$/i, () => "1"],
  [/(^|_)(name|title|label)(_|$)/i, () => "test"],
];

const FORMATS: Record<string, () => string> = {
  date: today,
  "date-time": () => new Date().toISOString(),
  time: () => "12:00:00",
  email: () => "test@example.com",
  uri: () => "https://example.com",
  url: () => "https://example.com",
  uuid: () => "00000000-0000-4000-8000-000000000000",
  ipv4: () => "192.0.2.1",
  hostname: () => "example.com",
};

function pick(s: JsonSchema): unknown {
  if (s.const !== undefined) return s.const;
  if (s.default !== undefined) return s.default;
  if (Array.isArray(s.examples) && s.examples.length) return s.examples[0];
  if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
  return undefined;
}

export function sampleValue(schema: JsonSchema | undefined, name = "", depth = 0, includeOptional = false): unknown {
  if (!schema || typeof schema !== "object" || depth > 8) return "test";
  const preset = pick(schema);
  if (preset !== undefined) return preset;
  for (const k of ["anyOf", "oneOf"] as const) {
    const first = schema[k]?.find((s) => !(s.type === "null"));
    if (first) return sampleValue({ ...first, description: schema.description }, name, depth + 1, includeOptional);
  }
  if (schema.allOf?.length) return sampleValue(Object.assign({}, ...schema.allOf), name, depth + 1, includeOptional);

  const types = Array.isArray(schema.type) ? schema.type.filter((t) => t !== "null") : schema.type ? [schema.type] : [];
  const type = types[0] ?? (schema.properties ? "object" : "string");
  switch (type) {
    case "object": {
      const out: Record<string, unknown> = {};
      const required = new Set(schema.required ?? []);
      for (const [k, v] of Object.entries(schema.properties ?? {})) {
        if (required.has(k) || includeOptional) out[k] = sampleValue(v, k, depth + 1, includeOptional);
      }
      return out;
    }
    case "array": {
      const min = typeof schema.minItems === "number" ? schema.minItems : 1;
      const items = Array.isArray(schema.items) ? schema.items[0] : schema.items;
      return Array.from({ length: Math.max(1, min) }, () => sampleValue(items, name, depth + 1, includeOptional));
    }
    case "integer":
    case "number": {
      const lo = typeof schema.minimum === "number" ? schema.minimum : typeof schema.exclusiveMinimum === "number" ? (schema.exclusiveMinimum as number) + 1 : 1;
      const hi = typeof schema.maximum === "number" ? schema.maximum : undefined;
      const v = hi !== undefined ? Math.min(lo, hi) : lo;
      return type === "integer" ? Math.ceil(v) : v;
    }
    case "boolean":
      return false;
    case "null":
      return null;
    default: {
      const candidates: unknown[] = [];
      if (typeof schema.format === "string" && FORMATS[schema.format]) candidates.push(FORMATS[schema.format]());
      for (const [re, gen] of NAME_HINTS) if (re.test(name)) candidates.push(gen());
      candidates.push("test");
      const ok = candidates.find((c) => typeof c === "string" && validate(c, schema).length === 0);
      let s = (ok ?? candidates[0]) as string;
      if (typeof schema.minLength === "number" && s.length < schema.minLength) s = s.padEnd(schema.minLength, "x");
      if (typeof schema.maxLength === "number" && s.length > schema.maxLength) s = s.slice(0, schema.maxLength);
      return s;
    }
  }
}

export function validInput(schema: JsonSchema | undefined): Record<string, unknown> {
  const v = sampleValue(schema ?? { type: "object" }, "", 0, false);
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export interface InvalidCase {
  label: string;
  input: Record<string, unknown>;
}

const wrongTypeValue = (schema: JsonSchema): unknown => {
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (!types.length || types.includes("string")) return types.includes("number") || types.includes("integer") ? { not: "valid" } : 12345;
  return "not-a-valid-value";
};

/** Inputs a server must reject. Only cases the schema clearly rules out, so a "not rejected" finding is fair. */
export function invalidInputs(schema: JsonSchema | undefined): InvalidCase[] {
  if (!schema?.properties) return [];
  const base = validInput(schema);
  const cases: InvalidCase[] = [];
  const required = (schema.required ?? []).filter((r) => schema.properties![r]);
  if (required.length) {
    const r = required[0];
    const { [r]: _omit, ...rest } = base;
    cases.push({ label: `missing required "${r}"`, input: rest });
    const s = schema.properties[r];
    if (s.type !== undefined) cases.push({ label: `wrong type for "${r}"`, input: { ...base, [r]: wrongTypeValue(s) } });
  }
  const bounded = Object.entries(schema.properties).find(([, s]) => typeof s.maxLength === "number" && s.maxLength < 100_000);
  if (bounded) {
    const [k, s] = bounded;
    cases.push({ label: `"${k}" longer than maxLength ${s.maxLength}`, input: { ...base, [k]: "x".repeat((s.maxLength as number) + 1) } });
  }
  const enumProp = Object.entries(schema.properties).find(([, s]) => Array.isArray(s.enum) && s.enum.every((e) => typeof e === "string"));
  if (enumProp) cases.push({ label: `"${enumProp[0]}" not in enum`, input: { ...base, [enumProp[0]]: "__mcpcheck_invalid__" } });
  // Keep only inputs that our own validator agrees are invalid.
  return cases.filter((c) => validate(c.input, schema).length > 0);
}
