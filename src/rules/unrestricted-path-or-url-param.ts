import { defineRule, typesOf, walkProperties } from "./util.js";

const PATHISH = /^(path|file|filename|filepath|file_path|dir|directory|folder|cwd|root|src|dest|destination|target_path)$|_(path|file|dir|directory|folder)$/i;
const URLISH = /^(url|uri|href|link|endpoint|webhook|callback|callback_url|webhook_url|base_url|target_url|image_url|feed_url)$|_(url|uri)$/i;

export default defineRule({
  id: "unrestricted-path-or-url-param",
  category: "security",
  defaultSeverity: "info",
  description: "File-path and URL parameters should be constrained (pattern, enum or format) and validated on the server.",
  rationale: "A free-form path lets a confused or hijacked model ask for ../../.ssh/id_rsa (path traversal). A free-form URL lets it make the server request internal addresses like http://169.254.169.254 (server-side request forgery). Constrain the schema where possible, and always resolve paths against an allowed root and block private IP ranges in code.",
  examples: {
    bad: '"path": { "type": "string" }',
    good: '"path": { "type": "string", "pattern": "^[\\\\w./-]+$", "description": "Path relative to the project root; .. is rejected" }',
  },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      for (const p of walkProperties(t.inputSchema)) {
        const s = p.schema;
        if (!typesOf(s).includes("string") || s.enum || s.const !== undefined || s.pattern) continue;
        if (PATHISH.test(p.name)) report({ tool: t.name, path: p.path, message: `Path parameter "${p.name}" accepts any string; validate it against an allowed root (path traversal).` });
        else if (URLISH.test(p.name) || s.format === "uri" || s.format === "url") report({ tool: t.name, path: p.path, message: `URL parameter "${p.name}" accepts any URL; block private and metadata addresses on the server (SSRF).` });
      }
    }
  },
});
