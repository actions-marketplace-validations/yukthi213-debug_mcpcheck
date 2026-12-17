import { defineRule, nameWords } from "./util.js";

const OPEN_WORDS = new Set(["fetch", "http", "web", "browse", "browser", "crawl", "scrape", "download", "email", "mail", "sms", "slack", "tweet", "post", "publish", "webhook", "send", "notify", "search_web"]);

export default defineRule({
  id: "open-world-tool-annotated",
  category: "security",
  defaultSeverity: "info",
  description: "Tools that reach the internet or send messages should set openWorldHint: true.",
  rationale: "openWorldHint tells clients a tool interacts with external systems: it may return untrusted content (a prompt-injection channel) or send data out of the organisation. Clients use it to warn users and to keep such tools away from sensitive ones.",
  examples: { bad: '{ "name": "fetch_url", "annotations": { "readOnlyHint": true } }', good: '{ "name": "fetch_url", "annotations": { "readOnlyHint": true, "openWorldHint": true } }' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      const hit = nameWords(t.name).find((w) => OPEN_WORDS.has(w));
      if (hit && t.annotations?.openWorldHint === undefined) {
        report({ tool: t.name, path: "annotations.openWorldHint", message: `Name suggests external access ("${hit}"); set openWorldHint: true (or false if it only touches your own systems).` });
      }
    }
  },
});
