# Library API

Everything the CLI does is available as functions. ESM only, Node 20+.

```ts
import {
  loadSnapshot, openSession, parseSnapshot, resolveTarget,   // getting tool definitions
  lint, probe, checkAuth,                                     // checking servers
  buildConfigSnapshot, scanConfig, discover,                  // checking client configs
  diffSnapshots,                                              // comparing versions
  formatLint, formatDiff, toSarif,                            // reporting
} from "mcpcheck";
```

## Lint a server

```ts
const snapshot = await loadSnapshot({ kind: "stdio", command: "node", args: ["dist/server.js"] });
// or { kind: "http", url: "https://mcp.example.com/mcp", headers: { Authorization: `Bearer ${token}` } }
// or { kind: "file", path: "tools.json" }

const result = lint(snapshot, { rules: { "max-tools": ["warn", { max: 20 }] }, ignoreTools: ["debug_*"] });
result.findings;      // [{ ruleId, severity, tool?, path?, message }]
result.errorCount;    // also warningCount, infoCount, toolCount
```

## Probe a live server

```ts
const session = await openSession({ kind: "stdio", command: "node", args: ["dist/server.js"], env: { API_URL: "http://localhost:3000" } });
try {
  const result = await probe(session.client, session.snapshot, {
    allow: [],            // non-read-only tools to call (test servers only)
    concurrency: 4,
    maxCalls: 5000,
    budgetMs: 300_000,
    callTimeoutMs: 15_000,
    http: undefined,      // { url, headers } to also run auth checks on an HTTP server
  });
  result.calls;           // every call: tool, input, outcome, ms, bytes
  result.skipped;         // tools not called
} finally {
  await session.close();  // kills the server and anything it spawned
}
```

Stdio targets accept `sandbox: { kind: "docker", image, network: "none", mount, memory, cpus }`.

## Scan client configs

```ts
const files = discover(process.cwd(), /* global */ false);
const snap = buildConfigSnapshot(files.map((file) => ({ file, text: readFileSync(file, "utf8") })));
const result = scanConfig(snap, { rules: { "config-pin-packages": "error" } });
// findings carry file and line
```

## Compare versions

```ts
const { changes, breaking, risky, safe } = diffSnapshots(before, after);
// changes: [{ level: "breaking" | "risky" | "safe", tool, kind, message }]
```

## Report

```ts
formatLint(result, "pretty" | "json" | "markdown" | "github" | "sarif", label, { kind: "lint" | "probe" | "config" });
toSarif([lintResult, probeResult], { defaultLocation: "src/server.ts", serverName: "my-server" });
```

## Pure modules (browser-safe)

`engine.js` (lint), `diff.js`, `rules/*`, `config-rules/*`, `config-scan/parse.js` and `config-scan/scan.js` use no Node APIs; the [playground](../playground/) bundles them for the browser.
