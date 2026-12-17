import { defineConfigRule } from "./util.js";

const BROAD = [
  /^\/$/,
  /^~\/?$/,
  /^\$\{?(HOME|USERPROFILE)\}?\/?$/i,
  /^%(USERPROFILE|HOMEPATH|SYSTEMDRIVE)%\\?$/i,
  /^[A-Za-z]:[\\/]?$/,
  /^\/(home|Users|root)\/?$/,
  /^\/(home|Users)\/[^/]+\/?$/,
  /^[A-Za-z]:[\\/]Users[\\/][^\\/]+[\\/]?$/i,
];

export default defineConfigRule({
  id: "config-no-broad-filesystem",
  category: "security",
  defaultSeverity: "warn",
  description: "Don't give a server your whole disk or home folder.",
  rationale: "Filesystem-style servers can read (and often write) everything under the paths they are given. The home folder holds SSH keys, cloud credentials, browser data and every MCP config. One prompt-injected tool call is enough to read them. Grant only the project folder.",
  examples: { bad: '"args": ["-y", "@modelcontextprotocol/server-filesystem@2025.1.1", "~"]', good: '"args": ["-y", "@modelcontextprotocol/server-filesystem@2025.1.1", "/home/me/projects/app"]' },
  check({ config, report }) {
    for (const s of config.servers) {
      for (const a of s.args) {
        const value = a.includes("=") && a.startsWith("-") ? a.split("=").slice(1).join("=") : a;
        if (BROAD.some((re) => re.test(value.trim()))) {
          report({ server: s, key: a, path: `${s.path}.args`, message: `Gets access to "${value}", which is the whole ${/^\/$|^[A-Za-z]:[\\/]?$/.test(value) ? "disk" : "home folder"}. Pass just the project folder.` });
        }
      }
    }
  },
});
