# Performance

Measured on a 2-core Linux machine with Node 22 (best of 3 runs). Reproduce with `tests/perf.test.ts`, which also guards against regressions.

## Static checks

| Command | Input | Time |
|---|---|---|
| lint | 100 tools | 16 ms |
| lint | 500 tools | 96 ms |
| lint | 1,000 tools | 147 ms |
| lint | 2,000 tools | 416 ms |
| diff | 2,000 vs 1,999 tools | 26 ms |
| config | 1,000 servers | 184 ms |
Linting scales roughly linearly. In 0.2.0 it was quadratic: 2,000 tools took 5.5 s, almost all of it in `confusable-tool-names`, which compared every pair of names. 0.3.0 indexes each name's deletion variants (the SymSpell technique), so only names that can be within two edits are compared, which makes it about 14× faster at 2,000 tools. A randomised test checks it finds exactly the same pairs as the brute-force method.

## Probe

Probe time is dominated by the server. Against a test server with 200 read-only tools (20 ms per call, 5 calls per tool):

| `--concurrency` | Time | Calls |
|---|---|---|
| 1 | 21.2 s | 1,000 |
| 4 (default) | 5.3 s | 1,000 |
| 16 | 1.4 s | 1,000 |

Calls to one tool stay sequential; different tools run in parallel over the same MCP session. For very large servers, also set `--budget` and `--max-calls` (defaults: 300 s and 5,000 calls). If either is reached, the report says which tools were not fully tested (`probe-incomplete`).

## Not yet measured

- Remote HTTP servers with real network latency (expect probe time ≈ calls × latency ÷ concurrency).
- Servers with paginated `tools/list` across many pages. Pagination is supported, but there is no benchmark yet.
