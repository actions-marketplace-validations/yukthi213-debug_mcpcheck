import { commandBase, defineConfigRule } from "./util.js";

const SHELLS = new Set(["sh", "bash", "zsh", "fish", "cmd", "powershell", "pwsh"]);

export default defineConfigRule({
  id: "config-no-shell-wrapper",
  category: "security",
  defaultSeverity: "warn",
  description: "Avoid starting servers through a shell (sh -c, cmd /c, powershell -Command).",
  rationale: "A shell string can chain commands, expand variables and hide what actually runs, which makes the config hard to review and easy to tamper with. Run the server's executable directly with an args array.",
  examples: { bad: '"command": "bash", "args": ["-c", "cd app && npm start"]', good: '"command": "node", "args": ["app/dist/server.js"]' },
  check({ config, report }) {
    for (const s of config.servers) {
      const base = s.command ? s.command.trim().split(/\s+/)[0].split(/[\\/]/).pop()!.toLowerCase().replace(/\.exe$/, "") : "";
      if (!SHELLS.has(commandBase(s.command)) && !SHELLS.has(base)) continue;
      const flag = s.args.find((a) => /^(-c|\/c|\/k|-command|-encodedcommand|-e)$/i.test(a));
      if (flag) report({ server: s, key: flag, path: `${s.path}.command`, message: `Starts through ${base} ${flag}, so the command line is a shell script. Run the executable directly.` });
    }
  },
});
