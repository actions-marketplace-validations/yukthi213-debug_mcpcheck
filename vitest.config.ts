import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      // cli.ts runs in child processes (tests/cli*.e2e.test.ts), which in-process V8 coverage can't see.
      exclude: ["src/cli.ts"],
      reporter: ["text-summary", "html", "lcov"],
      // CI fails below these. Raise them as coverage improves; never lower them without a reason in the PR.
      thresholds: { statements: 90, branches: 80, functions: 85, lines: 90 },
    },
  },
});
