/** Generators for large, realistic-looking servers and configs (performance tests). */
import type { ServerSnapshot, ToolDefinition } from "../../src/types.js";

const VERBS = ["get", "list", "search", "create", "update", "delete", "archive", "export", "sync", "count"];
const NOUNS = ["user", "order", "invoice", "ticket", "project", "repo", "issue", "comment", "file", "report", "team", "deal", "contact", "event", "note"];

export function largeTool(i: number): ToolDefinition {
  const verb = VERBS[i % VERBS.length];
  const noun = NOUNS[Math.floor(i / VERBS.length) % NOUNS.length];
  const name = `${verb}_${noun}_${i}`;
  return {
    name,
    description: `${verb[0].toUpperCase()}${verb.slice(1)} ${noun} records in workspace ${i % 7}. Returns up to 50 results with ids, titles and timestamps.`,
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: `${noun} id`, maxLength: 64 },
        query: { type: "string", description: "Words to search for", maxLength: 200 },
        limit: { type: "integer", description: "Max results", minimum: 1, maximum: 50 },
        filters: { type: "object", description: "Optional filters", properties: { status: { type: "string", enum: ["open", "closed"] }, since: { type: "string", format: "date" } } },
      },
      required: ["query"],
    },
    annotations: verb === "delete" ? { destructiveHint: true } : ["get", "list", "search", "count", "export"].includes(verb) ? { readOnlyHint: true } : { readOnlyHint: false },
  };
}

export const largeSnapshot = (n: number): ServerSnapshot => ({ server: { name: "large", version: "1" }, tools: Array.from({ length: n }, (_, i) => largeTool(i)) });

export function largeConfig(n: number): string {
  const mcpServers: Record<string, unknown> = {};
  for (let i = 0; i < n; i++) {
    mcpServers[`server-${i}`] =
      i % 3 === 0
        ? { command: "npx", args: ["-y", `@acme/mcp-${i}@1.${i}.0`], env: { API_KEY: "${env:API_KEY}" } }
        : i % 3 === 1
          ? { url: `https://mcp${i}.example.com/mcp` }
          : { command: "docker", args: ["run", "-i", "--rm", `acme/mcp-${i}:2.0.${i}`] };
  }
  return JSON.stringify({ mcpServers }, null, 2);
}
