import { describe, expect, it } from "vitest";
import { invalidInputs, validInput } from "../../src/schema/sample.js";
import { validate } from "../../src/schema/validate.js";
import type { JsonSchema } from "../../src/types.js";

describe("validate", () => {
  const s: JsonSchema = {
    type: "object",
    properties: { n: { type: "integer", minimum: 1, maximum: 10 }, tags: { type: "array", items: { type: "string" } }, mode: { enum: ["a", "b"] } },
    required: ["n"],
    additionalProperties: false,
  };
  it("accepts valid values", () => expect(validate({ n: 3, tags: ["x"], mode: "a" }, s)).toEqual([]));
  it("reports useful paths and messages", () => {
    const e = validate({ n: 11, tags: [1], mode: "c", extra: true }, s).map((x) => `${x.path}: ${x.message}`);
    expect(e).toEqual(
      expect.arrayContaining(["$.n: greater than maximum 10", "$.tags[0]: expected string, got integer", expect.stringContaining("$.mode: must be one of"), '$: unexpected property "extra"']),
    );
    expect(validate({}, s)[0].message).toBe('missing required property "n"');
  });
  it("treats integers as numbers and handles anyOf / nullable", () => {
    expect(validate(3, { type: "number" })).toEqual([]);
    expect(validate(null, { type: ["string", "null"] })).toEqual([]);
    expect(validate(5, { anyOf: [{ type: "string" }, { type: "integer" }] })).toEqual([]);
  });
});

describe("validInput", () => {
  it("produces inputs that pass the schema, using formats and name hints", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: {
        start_date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        email: { type: "string", format: "email" },
        limit: { type: "integer", minimum: 5, maximum: 50 },
        sort: { type: "string", enum: ["asc", "desc"] },
        tags: { type: "array", items: { type: "string" }, minItems: 2 },
        nested: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
        optional: { type: "string" },
      },
      required: ["start_date", "email", "limit", "sort", "tags", "nested"],
    };
    const input = validInput(schema);
    expect(validate(input, schema)).toEqual([]);
    expect(input).not.toHaveProperty("optional");
    expect(input.limit).toBe(5);
  });
  it("respects defaults and empty schemas", () => {
    expect(validInput({ type: "object", properties: { n: { type: "integer", default: 7 } }, required: ["n"] })).toEqual({ n: 7 });
    expect(validInput(undefined)).toEqual({});
  });
});

describe("invalidInputs", () => {
  it("creates only genuinely invalid cases", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: { q: { type: "string", maxLength: 10 }, kind: { type: "string", enum: ["a"] } },
      required: ["q"],
    };
    const cases = invalidInputs(schema);
    expect(cases.map((c) => c.label)).toEqual(['missing required "q"', 'wrong type for "q"', '"q" longer than maxLength 10', '"kind" not in enum']);
    for (const c of cases) expect(validate(c.input, schema).length).toBeGreaterThan(0);
  });
  it("returns nothing for schemas with no properties", () => expect(invalidInputs({ type: "object" })).toEqual([]));
});

describe("schema edge cases", () => {
  it("validate: numbers, strings, arrays and combinators", () => {
    expect(validate(5, { type: "integer", exclusiveMinimum: 5 })[0].message).toMatch(/not greater/);
    expect(validate(5, { type: "integer", exclusiveMaximum: 5 })[0].message).toMatch(/not less/);
    expect(validate("ab", { type: "string", minLength: 3 })[0].message).toMatch(/minLength/);
    expect(validate("x", { type: "string", pattern: "(" })).toEqual([]); // broken pattern in schema: not the value's fault
    expect(validate([1], { type: "array", minItems: 2 })[0].message).toMatch(/fewer/);
    expect(validate([1, 2, 3], { type: "array", maxItems: 2 })[0].message).toMatch(/more than/);
    expect(validate("a", { const: "b" })[0].message).toMatch(/must equal/);
    expect(validate("a", { allOf: [{ type: "string" }, { minLength: 2 }] })).toHaveLength(1);
    expect(validate(1, { oneOf: [{ type: "integer" }, { type: "number" }] })[0].message).toMatch(/exactly one/);
    expect(validate(true, { anyOf: [{ type: "string" }] })[0].message).toMatch(/none of anyOf/);
  });
  it("sampleValue: every type, format and combinator", () => {
    const s = validInput({
      type: "object",
      properties: {
        when: { type: "string", format: "date-time" },
        id: { type: "string", format: "uuid" },
        ip: { type: "string", format: "ipv4" },
        flag: { type: "boolean" },
        nothing: { type: "null" },
        ratio: { type: "number", minimum: 0.5, maximum: 2 },
        excl: { type: "integer", exclusiveMinimum: 3 },
        either: { anyOf: [{ type: "null" }, { type: "integer", minimum: 2 }] },
        both: { allOf: [{ type: "string" }, { minLength: 4 }] },
        ex: { type: "string", examples: ["from-example"] },
        c: { const: 7 },
        tuple: { type: "array", items: [{ type: "string" }] },
        nested: { properties: { a: { type: "string" } }, required: ["a"] },
        long: { type: "string", minLength: 10 },
        short: { type: "string", maxLength: 2 },
      },
      required: ["when", "id", "ip", "flag", "nothing", "ratio", "excl", "either", "both", "ex", "c", "tuple", "nested", "long", "short"],
    });
    expect(s).toMatchObject({ flag: false, nothing: null, ratio: 0.5, excl: 4, either: 2, ex: "from-example", c: 7 });
    expect(String(s.id)).toMatch(/^[0-9a-f-]{36}$/);
    expect(String(s.long).length).toBe(10);
    expect(String(s.short).length).toBe(2);
    expect(String(s.both).length).toBeGreaterThanOrEqual(4);
  });
});
