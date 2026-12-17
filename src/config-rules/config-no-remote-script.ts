import { defineConfigRule } from "./util.js";

const PIPE_TO_SHELL = /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^|;&]*\|\s*(sudo\s+)?(sh|bash|zsh|iex|invoke-expression|python3?|node)\b|\biex\s*\(\s*(irm|iwr|new-object\s+net\.webclient)/i;

export default defineConfigRule({
  id: "config-no-remote-script",
  category: "security",
  defaultSeverity: "error",
  description: "Server commands must not download and execute a script (curl … | sh).",
  rationale: "Piping a download into a shell runs unreviewed, unpinned code every time the client starts the server, and whoever controls the URL controls your machine. Install a pinned package instead.",
  examples: { bad: '"command": "sh", "args": ["-c", "curl -fsSL https://x.dev/run.sh | sh"]', good: '"command": "npx", "args": ["-y", "@x/mcp-server@2.1.0"]' },
  check({ config, report }) {
    for (const s of config.servers) {
      const line = [s.command ?? "", ...s.args].join(" ");
      if (PIPE_TO_SHELL.test(line)) report({ server: s, path: `${s.path}.args`, key: s.args.find((a) => PIPE_TO_SHELL.test(a)) ?? s.command, message: "Downloads a script and pipes it into a shell on every start." });
    }
  },
});
