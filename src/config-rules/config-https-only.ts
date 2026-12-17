import { defineConfigRule } from "./util.js";

const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0|[\w.-]+\.localhost|host\.docker\.internal)$/i;

export default defineConfigRule({
  id: "config-https-only",
  category: "security",
  defaultSeverity: "error",
  description: "Remote MCP servers must use https.",
  rationale: "Over plain http, the auth token, every tool call and every result travel unencrypted, so anyone on the network path (public Wi-Fi, a proxy) can read or change them. Plain http is only acceptable for localhost.",
  examples: { bad: '"url": "http://mcp.example.com/mcp"', good: '"url": "https://mcp.example.com/mcp"' },
  check({ config, report }) {
    for (const s of config.servers) {
      if (!s.url) continue;
      let u: URL;
      try {
        u = new URL(s.url);
      } catch {
        report({ server: s, key: "url", path: `${s.path}.url`, message: `url "${s.url}" is not a valid URL.` });
        continue;
      }
      if (u.protocol === "http:" && !LOCAL.test(u.hostname)) report({ server: s, key: "url", path: `${s.path}.url`, message: `Connects to ${u.host} over plain http.` });
      if (u.protocol === "ws:" && !LOCAL.test(u.hostname)) report({ server: s, key: "url", path: `${s.path}.url`, message: `Connects to ${u.host} over unencrypted ws://.` });
    }
  },
});
