# Security model

mcpcheck is a security tool that connects to untrusted servers, so it has to be safe to run against a hostile one. This page says exactly what it protects and what it doesn't.

## What each command does

| Command | Starts the server? | Calls tools? | Network |
|---|---|---|---|
| `mcpcheck <file.json>` | No | No | None |
| `mcpcheck config` | No | No | None |
| `mcpcheck -- <command>` | Yes (stdio) | No, only `initialize` and `tools/list` | Whatever the server does |
| `mcpcheck <https url>` | No | No, only `initialize` and `tools/list` | To that URL |
| `mcpcheck probe …` | stdio: yes | **Yes, read-only tools only**, unless `--allow` | To that URL / whatever the server does |

## Protections for your machine (stdio servers)

1. **Minimal environment, always on.** The server gets only `PATH`, `HOME` and a few similar variables (the MCP SDK's safe default set). Your tokens, cloud keys and CI secrets are *not* passed. Pass a variable deliberately with `--env NAME` or `--env NAME=value`. Tested by `tests/security.test.ts` with a canary secret.
2. **Process-tree cleanup, always on.** On macOS and Linux the server runs in its own process group under a small supervisor; when the scan ends (or mcpcheck crashes), the whole group is killed, including anything the server spawned. On Windows the tree is killed with `taskkill /T /F`. Tested by `tests/sandbox.test.ts`, which first proves that without this a child process survives.
3. **Time and call limits.** Connection timeout (`--timeout`), per-call timeout (`--call-timeout`), a total budget (`--budget`) and a call limit (`--max-calls`). A probe that stops early says so (`probe-incomplete`); it never looks clean.
4. **`--sandbox docker` (opt-in).** Runs the server in a container with no network, a read-only filesystem, all Linux capabilities dropped, `no-new-privileges`, a process limit, memory and CPU limits, a non-root user, and the project mounted read-only at `/work`. Variables passed with `--env` are forwarded by name, so their values never appear on a command line. Use this for servers you don't trust.

   *Status: the container arguments are unit-tested (`tests/sandbox.test.ts`). An end-to-end run with a real Docker daemon still needs verifying, so please report problems.*

Without `--sandbox docker`, a stdio server still runs **as you**: it can read your files and use the network. Only probe servers you would be willing to run yourself, or use the sandbox.

## Protections for the server's data (probe)

- Probe calls only tools annotated `readOnlyHint: true`. Tools that write, delete or have no annotation are skipped and listed (`probe-skipped`).
- `--allow <tool>` calls other tools and prints a warning. Use it only against test or staging servers.
- A server can mislabel a destructive tool as read-only. That is a bug in the server, but it means **probe should never point at production data**.
- Auth checks send only `initialize` requests (no tool calls) with no token, a made-up token and a hostile `Origin`.

## Secrets in reports

- Secret values found in tool definitions, results or configs are masked in every output format (`ghp_…AB`), and tests assert that no full secret ever appears in a report.
- Header values given with `-H` are never printed. Use `${VAR}` so tokens stay out of shell history and CI logs.

## Limits of the checks

The security rules are heuristics, not proof. See [accuracy.md](accuracy.md) for measured precision and recall, including the held-out estimate. A clean report means "none of these known problems were found", not "this server is safe".

## Reporting vulnerabilities in mcpcheck

See [SECURITY.md](../SECURITY.md).
