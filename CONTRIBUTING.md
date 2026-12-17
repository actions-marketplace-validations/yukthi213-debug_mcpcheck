# Contributing to mcpcheck

Thanks for helping! Every kind of contribution is welcome: a new rule, a fixed false positive, a clearer error message, better docs, or a bug report with a tool definition that confuses mcpcheck.

## Set up (2 minutes)

```bash
git clone https://github.com/yukthi213-debug/mcpcheck.git
cd mcpcheck
npm install
npm test                                       # 165+ tests, a few seconds
npm run dev -- -- node examples/demo-server.mjs   # run the CLI from source
```

You need Node.js 20 or newer. Everything works on Windows, macOS and Linux.

## Project layout

```
src/
  cli.ts              command-line interface
  lint.ts             runs rules, applies config and plugins
  diff.ts             breaking-change detection
  snapshot.ts         loads tools from stdio, HTTP or JSON files
  reporters/          pretty, json, markdown and github output
  engine.ts           pure lint engine (also runs in the browser)
  rules/              lint rules: one file each, index.ts is the registry
  config-rules/       config rules: one file each, index.ts is the registry
  config-scan/        parses client configs (parse.ts), runs rules (scan.ts), finds files (discover.ts)
  probe/              runtime testing: checks.ts (metadata), run.ts (calls tools)
  schema/             JSON Schema validator and input generator used by probe
  reporters/          pretty, json, markdown, github and sarif output
tests/
  rules/<rule-id>.test.ts          one test file per lint rule
  config-rules/<rule-id>.test.ts   one test file per config rule
  helpers.ts, config-helpers.ts    tool(), snapshot(), run(), server(), runConfig()
examples/
  demo-server.mjs                  definitions with deliberate problems (lint)
  runtime-demo-server.mjs          tools that misbehave when called (probe)
  configs/                         an insecure and a safe client config
docs/rules.md         generated from rule metadata
```

## Three kinds of checks

| Kind | Checks | Lives in | Scaffold |
|---|---|---|---|
| **Lint rules** | tool definitions | `src/rules/` | `npm run new-rule -- my-rule` |
| **Config rules** | client `mcp.json` files | `src/config-rules/` | `npm run new-rule -- --config my-rule` |
| **Runtime checks** | live tool behaviour | `src/probe/` (`checks.ts` + `run.ts`) | edit by hand; open an issue first |

Lint and config rules are the easiest place to start: pure functions over JSON, no network.

## Add a rule (about 15 minutes)

1. **Check it's wanted.** For anything beyond an obvious fix, open a [rule proposal](../../issues/new?template=rule_proposal.yml) first, so nobody's work is wasted.
2. **Scaffold it:**
   ```bash
   npm run new-rule -- no-todo-in-description
   ```
   This creates `src/rules/no-todo-in-description.ts` and `tests/rules/no-todo-in-description.test.ts`, and registers the rule.
3. **Write the check.** A rule gets the server snapshot and calls `report()` for each problem:
   ```ts
   check({ snapshot, report, options }) {
     for (const tool of snapshot.tools) {
       if (/\bTODO\b/.test(tool.description ?? "")) {
         report({ tool: tool.name, path: "description", message: "Description still contains TODO." });
       }
     }
   }
   ```
   Helpers in `src/rules/util.ts`: `walkProperties` (every parameter, nested too), `toolStrings` (every human-readable string, for scanning), `nameWords` (splits `getUserById` / `get_user_by_id`), `typesOf`.
4. **Test both sides.** At least one case that passes and one that fails; add edge cases you thought about. `tests/helpers.ts` gives you `tool({...overrides})`, which starts from a tool that passes every rule.
5. **Regenerate docs and run everything:**
   ```bash
   npm run docs && npm test
   ```
   `tests/meta.test.ts` checks that every rule is registered, alphabetical, documented and tested, so it tells you if you missed a step.

### What makes a good rule

- **It catches something real**: a client that rejects the definition, a model that demonstrably gets confused, or a security risk. Say which in `rationale`.
- **Its message says how to fix it**, not just what's wrong.
- **False positives are rare.** People turn off noisy rules, and then they get nothing from them. If a rule is useful but noisy, make it opt-in with `defaultSeverity: "off"`.
- **The severity fits.** `error` means it's broken or dangerous; `warn` means it will probably hurt; `info` is a suggestion.
- **It needs no network access and is deterministic.** Rules only read the snapshot.
- **Probe changes are safety-critical.** Never call a tool that isn't read-only unless the user passed `--allow`. Never print secret values in full; tests check this.

## Other ways to help

- **False positives and false negatives**: open an issue with the smallest tool JSON that shows the problem. These are the most valuable bug reports.
- **Security patterns**: new secret formats or prompt-injection phrasings for `no-secrets` and `no-prompt-injection`. Include a realistic example in the tests, plus a benign sentence that must *not* match.
- **Docs**: clearer rationale and examples in rule files feed straight into `docs/rules.md`.
- See [ROADMAP.md](ROADMAP.md) for bigger items and good first issues.

## Pull requests

- Keep PRs focused: one rule or one fix per PR is easiest to review.
- `npm test`, `npm run typecheck` and `npm run docs` should all be clean. CI runs them on Linux, macOS and Windows.
- Add a line to `CHANGELOG.md` under **Unreleased**.
- By contributing you agree your work is released under the MIT license.

## Code of conduct

Be kind and assume good intent. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
