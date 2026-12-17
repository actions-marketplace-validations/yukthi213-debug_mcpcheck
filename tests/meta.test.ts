/** Guards that keep the rule set consistent as contributors add rules. */
import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rules } from "../src/rules/index.js";

const ruleFiles = readdirSync(new URL("../src/rules/", import.meta.url)).filter((f) => f.endsWith(".ts") && !["index.ts", "util.ts"].includes(f));

describe("rule registry", () => {
  it("registers every rule file in src/rules/index.ts", () => {
    expect(rules.map((r) => `${r.id}.ts`).sort()).toEqual(ruleFiles.sort());
  });
  it("keeps the registry alphabetical", () => {
    const ids = rules.map((r) => r.id);
    expect(ids).toEqual([...ids].sort());
  });

  for (const rule of rules) {
    describe(rule.id, () => {
      it("has a kebab-case id", () => expect(rule.id).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/));
      it("has a test file", () => expect(existsSync(new URL(`./rules/${rule.id}.test.ts`, import.meta.url))).toBe(true));
      it("has documentation", () => {
        expect(rule.description.length).toBeGreaterThan(10);
        expect(rule.rationale.length).toBeGreaterThan(30);
        expect(rule.examples?.bad).toBeTruthy();
        expect(rule.examples?.good).toBeTruthy();
      });
    });
  }
});

import { configRules } from "../src/config-rules/index.js";
import { probeChecks } from "../src/probe/checks.js";

const configRuleFiles = readdirSync(new URL("../src/config-rules/", import.meta.url)).filter((f) => f.endsWith(".ts") && !["index.ts", "util.ts"].includes(f));

describe("config rule registry", () => {
  it("registers every config rule file", () => expect(configRules.map((r) => `${r.id}.ts`).sort()).toEqual(configRuleFiles.sort()));
  it("keeps the registry alphabetical", () => {
    const ids = configRules.map((r) => r.id);
    expect(ids).toEqual([...ids].sort());
  });
  for (const rule of configRules) {
    describe(rule.id, () => {
      it("is prefixed config-", () => expect(rule.id.startsWith("config-")).toBe(true));
      it("has a test file", () => expect(existsSync(new URL(`./config-rules/${rule.id}.test.ts`, import.meta.url))).toBe(true));
      it("has documentation", () => {
        expect(rule.rationale.length).toBeGreaterThan(30);
        expect(rule.examples?.bad && rule.examples?.good).toBeTruthy();
      });
    });
  }
});

describe("all check ids are unique across lint, probe and config", () => {
  it("has no collisions", () => {
    const ids = [...rules, ...probeChecks, ...configRules].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
