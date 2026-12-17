import { SECRET_PATTERNS } from "../rules/no-secrets.js";
import { defineConfigRule, isPlaceholder, SENSITIVE_KEY } from "./util.js";

const mask = (v: string) => (v.length > 8 ? `${v.slice(0, 4)}…${v.slice(-2)}` : "***");

export default defineConfigRule({
  id: "config-no-plaintext-secrets",
  category: "security",
  defaultSeverity: "error",
  description: "MCP configs must not contain API keys, tokens or passwords in plain text.",
  rationale: "Config files like .cursor/mcp.json and .vscode/mcp.json are usually committed to git and shared. A token in `env`, `headers`, `args` or a URL is then readable by everyone with repo access, forever, in history. Reference an environment variable or the client's secret input instead.",
  examples: {
    bad: '"env": { "GITHUB_TOKEN": "ghp_abc123…" }',
    good: '"env": { "GITHUB_TOKEN": "${env:GITHUB_TOKEN}" }   or VS Code: "${input:github_token}"',
  },
  check({ config, report }) {
    for (const s of config.servers) {
      const consider = (where: string, key: string, value: string) => {
        if (isPlaceholder(value)) return;
        const pattern = SECRET_PATTERNS.find((p) => p.re.test(value));
        if (pattern) return report({ server: s, key, path: `${s.path}.${where}`, message: `${where} "${key}" contains a ${pattern.name} in plain text ("${mask(value)}").` });
        if (SENSITIVE_KEY.test(key) && !/^(true|false|\d+)$/i.test(value)) report({ server: s, key, path: `${s.path}.${where}`, message: `${where} "${key}" looks like a secret stored in plain text ("${mask(value)}").` });
      };
      for (const [k, v] of Object.entries(s.env)) consider("env", k, v);
      for (const [k, v] of Object.entries(s.headers)) consider("headers", k, v.replace(/^(Bearer|Basic|Token)\s+/i, ""));
      s.args.forEach((a, i) => {
        const inline = a.match(/^--?([\w-]+)=(.+)$/);
        if (inline && SENSITIVE_KEY.test(inline[1])) consider("args", a.split("=")[0], inline[2]);
        else if (/^--?[\w-]+$/.test(a) && SENSITIVE_KEY.test(a) && s.args[i + 1]) consider("args", a, s.args[i + 1]);
        else if (SECRET_PATTERNS.some((p) => p.re.test(a)) && !isPlaceholder(a)) consider("args", `#${i}`, a);
      });
      if (s.url) {
        try {
          const u = new URL(s.url);
          for (const [k, v] of u.searchParams) if (SENSITIVE_KEY.test(k)) consider("url", k, v);
          if (u.password) report({ server: s, path: `${s.path}.url`, key: s.url, message: "url contains a password." });
        } catch {
          /* not a URL; https-only covers malformed URLs */
        }
      }
    }
  },
});
