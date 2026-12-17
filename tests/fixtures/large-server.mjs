// Test fixture: a stdio server with TOOL_COUNT read-only tools that each take ~TOOL_MS to answer.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const n = Number(process.env.TOOL_COUNT ?? 200);
const ms = Number(process.env.TOOL_MS ?? 5);
const tools = Array.from({ length: n }, (_, i) => ({
  name: `lookup_item_${i}`,
  description: `Look up item ${i} in the catalogue and return its title and price.`,
  inputSchema: { type: "object", properties: { id: { type: "string", description: "Item id", maxLength: 40 } }, required: ["id"] },
  annotations: { readOnlyHint: true },
}));
const server = new Server({ name: "large", version: "0.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
server.setRequestHandler(CallToolRequestSchema, async (req) => {
  await new Promise((r) => setTimeout(r, ms));
  const id = req.params.arguments?.id;
  if (typeof id !== "string" || id.length > 40) return { isError: true, content: [{ type: "text", text: "id must be a string of at most 40 characters" }] };
  return { content: [{ type: "text", text: `Item ${id}: Widget, ₹499` }] };
});
await server.connect(new StdioServerTransport());
