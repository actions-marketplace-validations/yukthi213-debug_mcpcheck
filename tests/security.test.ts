/** Security guarantees of mcpcheck itself. These must never regress. */
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { loadSnapshot, parseEnvArgs, resolveTarget } from "../src/snapshot.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const visibleEnv = async (target: ReturnType<typeof resolveTarget>) => JSON.parse((await loadSnapshot(target)).instructions ?? "[]") as string[];

describe("stdio servers do not inherit mcpcheck's environment", { timeout: 30_000 }, () => {
  afterEach(() => {
    delete process.env.MCPCHECK_CANARY_SECRET;
    delete process.env.GITHUB_TOKEN_CANARY;
  });

  it("hides secrets in the environment from the scanned server", async () => {
    process.env.MCPCHECK_CANARY_SECRET = "s3cret";
    process.env.GITHUB_TOKEN_CANARY = "ghp_canary";
    const t = resolveTarget(undefined, { stdioCommand: ["node", "tests/fixtures/env-echo-server.mjs"] });
    if (t.kind === "stdio") t.cwd = root;
    const seen = await visibleEnv(t);
    expect(seen).not.toContain("MCPCHECK_CANARY_SECRET");
    expect(seen).not.toContain("GITHUB_TOKEN_CANARY");
    expect(seen).toContain("PATH");
  });

  it("passes only variables named with --env", async () => {
    process.env.MCPCHECK_CANARY_SECRET = "s3cret";
    const t = resolveTarget(undefined, { stdioCommand: ["node", "tests/fixtures/env-echo-server.mjs"], env: ["MCPCHECK_CANARY_SECRET", "EXTRA=1"] });
    if (t.kind === "stdio") t.cwd = root;
    const seen = await visibleEnv(t);
    expect(seen).toContain("MCPCHECK_CANARY_SECRET");
    expect(seen).toContain("EXTRA");
  });

  it("validates --env", () => {
    expect(() => parseEnvArgs(["NOT_SET_ANYWHERE_123"], {})).toThrow(/not set/);
    expect(() => parseEnvArgs(["bad name"], {})).toThrow(/Invalid --env/);
    expect(parseEnvArgs(["A=b=c"], {})).toEqual({ A: "b=c" });
  });
});
