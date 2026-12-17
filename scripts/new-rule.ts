/**
 * Scaffold a new rule:  npm run new-rule -- my-rule-id
 * Creates src/rules/<id>.ts and tests/rules/<id>.test.ts and registers the rule in src/rules/index.ts.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const isConfig = process.argv.includes("--config");
let id = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!id || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id)) {
  console.error("Usage: npm run new-rule -- <kebab-case-id>             a lint rule (tool definitions)");
  console.error("       npm run new-rule -- --config <kebab-case-id>    a config rule (client mcp.json files)");
  process.exit(1);
}
if (isConfig && !id.startsWith("config-")) id = `config-${id}`;
if (isConfig) {
  scaffoldConfigRule(id);
  process.exit(0);
}
const rulePath = `src/rules/${id}.ts`;
const testPath = `tests/rules/${id}.test.ts`;
if (existsSync(rulePath)) {
  console.error(`${rulePath} already exists`);
  process.exit(1);
}
const camel = id.replace(/-([a-z0-9])/g, (_m, c: string) => c.toUpperCase());

writeFileSync(
  rulePath,
  `import { defineRule } from "./util.js";

export default defineRule({
  id: "${id}",
  category: "quality", // correctness | compatibility | quality | security | performance
  defaultSeverity: "warn", // error | warn | info | off (opt-in)
  description: "TODO: one line saying what the rule checks.",
  rationale: "TODO: why this matters for the model, the user or the client. Link to a spec or real incident if you can.",
  examples: {
    bad: 'TODO: { "name": "..." }',
    good: 'TODO: { "name": "..." }',
  },
  check({ snapshot, report }) {
    for (const tool of snapshot.tools) {
      // TODO: replace with the real check. Helpers in ./util.ts: walkProperties, toolStrings, nameWords, typesOf.
      if (tool.name.includes("TODO")) {
        report({ tool: tool.name, path: "name", message: "Explain the problem and how to fix it." });
      }
    }
  },
});
`,
);

writeFileSync(
  testPath,
  `import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("${id}", () => {
  it("passes a well-formed tool", () => {
    expect(run("${id}", snapshot(tool()))).toEqual([]);
  });

  it("flags the problem", () => {
    expect(run("${id}", snapshot(tool({ name: "TODO_tool" })))).toHaveLength(1);
  });
});
`,
);

// Register alphabetically in src/rules/index.ts
const indexPath = "src/rules/index.ts";
const src = readFileSync(indexPath, "utf8");
const importLine = `import ${camel} from "./${id}.js";`;
const imports = src.match(/^import \w+ from "\.\/[a-z0-9-]+\.js";$/gm) ?? [];
const sortedImports = [...imports, importLine].sort((a, b) => a.match(/"\.\/(.+)\.js"/)![1].localeCompare(b.match(/"\.\/(.+)\.js"/)![1]));
let out = src.replace(imports.join("\n"), sortedImports.join("\n"));
const listMatch = out.match(/export const rules: Rule<any>\[\] = \[\n([\s\S]*?)\];/)!;
const names = listMatch[1].split("\n").map((l) => l.trim().replace(/,$/, "")).filter(Boolean);
const byId = new Map(sortedImports.map((l) => [l.match(/"\.\/(.+)\.js"/)![1], l.match(/^import (\w+)/)![1]]));
const ordered = [...byId.keys()].filter((k) => k !== "util").map((k) => byId.get(k)!).filter((n) => names.includes(n) || n === camel);
out = out.replace(listMatch[0], `export const rules: Rule<any>[] = [\n${ordered.map((n) => `  ${n},`).join("\n")}\n];`);
writeFileSync(indexPath, out);

console.log(`Created ${rulePath}
Created ${testPath}
Registered in ${indexPath}

Next:
  1. Fill in the TODOs in ${rulePath}
  2. Write real test cases in ${testPath}
  3. npm test && npm run docs
`);

function scaffoldConfigRule(id: string) {
  const rulePath = `src/config-rules/${id}.ts`;
  const testPath = `tests/config-rules/${id}.test.ts`;
  if (existsSync(rulePath)) {
    console.error(`${rulePath} already exists`);
    process.exit(1);
  }
  const camelId = id.replace(/-([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
  writeFileSync(
    rulePath,
    `import { defineConfigRule } from "./util.js";

export default defineConfigRule({
  id: "${id}",
  category: "security",
  defaultSeverity: "warn",
  description: "TODO: one line saying what the rule checks in MCP client configs.",
  rationale: "TODO: why this is risky. Link to an advisory or real incident if you can.",
  examples: { bad: 'TODO: "args": [...]', good: 'TODO: "args": [...]' },
  check({ config, report }) {
    for (const server of config.servers) {
      // server: { name, command, args, env, url, headers, autoApprove, file, line }
      if (server.args.includes("TODO")) {
        report({ server, key: "TODO", path: \`\${server.path}.args\`, message: "Explain the risk and how to fix it." });
      }
    }
  },
});
`,
  );
  writeFileSync(
    testPath,
    `import { describe, expect, it } from "vitest";
import { runConfig, server } from "../config-helpers.js";

const id = "${id}";
describe(id, () => {
  it("passes a safe server", () => expect(runConfig(id, server({ command: "node", args: ["server.js"] }))).toEqual([]));
  it("flags the problem", () => expect(runConfig(id, server({ command: "node", args: ["TODO"] }))).toHaveLength(1));
});
`,
  );
  const indexPath = "src/config-rules/index.ts";
  const src = readFileSync(indexPath, "utf8");
  const imports = src.match(/^import \w+ from "\.\/config-[a-z0-9-]+\.js";$/gm) ?? [];
  const all = [...imports, `import ${camelId} from "./${id}.js";`].sort((a, b) => a.match(/"\.\/(.+)\.js"/)![1].localeCompare(b.match(/"\.\/(.+)\.js"/)![1]));
  let out = src.replace(imports.join("\n"), all.join("\n"));
  out = out.replace(/export const configRules: ConfigRule<any>\[\] = \[\n[\s\S]*?\];/, `export const configRules: ConfigRule<any>[] = [\n${all.map((l) => `  ${l.match(/^import (\w+)/)![1]},`).join("\n")}\n];`);
  writeFileSync(indexPath, out);
  console.log(`Created ${rulePath}\nCreated ${testPath}\nRegistered in ${indexPath}\n\nNext: fill in the TODOs, then npm test && npm run docs`);
}
