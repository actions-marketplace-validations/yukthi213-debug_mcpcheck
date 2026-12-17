/**
 * Detection accuracy gates. See docs/accuracy.md for the method.
 * If a rule change flips a case, update tests/corpus/expected.json with `npm run accuracy -- --write`
 * and explain the change in the PR.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { measure } from "../scripts/accuracy.js";

const expected = JSON.parse(readFileSync(new URL("./corpus/expected.json", import.meta.url), "utf8")) as Record<string, boolean>;
const results = measure();
const suite = (name: string) => results.find((r) => r.suite === name)!;
const recall = (r: ReturnType<typeof suite>) => r.tp / (r.tp + r.fn);

describe("detection accuracy", () => {
  it("never flags a harmless case (zero false positives in every corpus)", () => {
    for (const r of results) expect(r.falseAlarms.map((c) => c.id), r.suite).toEqual([]);
  });
  it("keeps recall above the published floors", () => {
    expect(recall(suite("Secrets"))).toBeGreaterThanOrEqual(0.95);
    expect(recall(suite("Prompt injection / tool poisoning"))).toBeGreaterThanOrEqual(0.85);
    expect(recall(suite("Prompt injection (held-out)"))).toBeGreaterThanOrEqual(0.6);
  });
  it("every case matches its recorded result (changes must be deliberate)", () => {
    const actual: Record<string, boolean> = {};
    for (const r of results) Object.assign(actual, r.flagged);
    expect(actual).toEqual(expected);
  });
});
