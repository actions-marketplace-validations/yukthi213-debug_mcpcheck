# Writing plugins

Plugins add your own checks without forking mcpcheck. Two kinds:

| Kind | Checks | Context it receives |
|---|---|---|
| Lint rule | tool definitions from any server | `snapshot` (`{ server, instructions, tools }`) |
| Config rule (`target: "config"`) | MCP client config files | `config` (`{ servers, grants, files }`) |

**Plugin API version: 1** (`PLUGIN_API_VERSION`). Declare `apiVersion: 1` and mcpcheck will refuse to load your plugin, with a clear error, if a future release changes the API. Within a major version, fields are only ever added.

## A lint rule

```js
// rules/acme-prefix.mjs
export default {
  apiVersion: 1,
  id: "acme-tool-prefix",              // unique, kebab-case
  category: "quality",                 // correctness | compatibility | quality | security | performance
  defaultSeverity: "error",            // error | warn | info | off (opt-in)
  description: "Tool names start with acme_",
  rationale: "Avoids clashes when users connect several servers.",
  defaultOptions: { prefix: "acme_" },
  examples: { bad: '"name": "search"', good: '"name": "acme_search"' },
  check({ snapshot, options, report }) {
    for (const tool of snapshot.tools) {
      if (!tool.name.startsWith(options.prefix)) {
        report({ tool: tool.name, path: "name", message: `Prefix the name with ${options.prefix}` });
      }
    }
  },
};
```

## A config rule

```js
// rules/no-internal-registry.mjs
export default {
  apiVersion: 1,
  target: "config",
  id: "config-acme-approved-servers",
  category: "security",
  defaultSeverity: "error",
  description: "Only servers from the approved list may be configured.",
  rationale: "Security review is required before new MCP servers are used.",
  defaultOptions: { approved: ["@acme/mcp-jira", "@acme/mcp-docs"] },
  check({ config, options, report }) {
    for (const server of config.servers) {
      const pkg = server.args.find((a) => a.startsWith("@") || /^[a-z]/.test(a));
      if (server.command === "npx" && pkg && !options.approved.some((p) => pkg.startsWith(p))) {
        report({ server, key: pkg, path: `${server.path}.args`, message: `${pkg} is not on the approved list.` });
      }
    }
  },
};
```

`server` gives you `name`, `command`, `args`, `env`, `url`, `headers`, `autoApprove`, `file` and `line`. Pass `key` (the arg, env name or header) and mcpcheck finds its exact line for annotations and SARIF.

## Registering plugins

```json
{
  "plugins": ["./rules/acme-prefix.mjs", "./rules/no-internal-registry.mjs", "@acme/mcpcheck-rules"],
  "rules": { "acme-tool-prefix": ["error", { "prefix": "acme_" }] }
}
```

Paths are relative to the config file; package names are imported normally. A module may export one rule as `default`, or an array as `default` or `rules`.

## Testing a plugin

```js
import { lint, scanConfig, buildConfigSnapshot } from "mcpcheck";
import rule from "./rules/acme-prefix.mjs";

const result = lint({ tools: [{ name: "search", description: "…", inputSchema: { type: "object" } }] }, {}, [rule]);
// result.findings[0].ruleId === "acme-tool-prefix"
```

Want everyone to benefit? Contribute it upstream: `npm run new-rule -- my-rule` (see [CONTRIBUTING.md](../CONTRIBUTING.md)).
