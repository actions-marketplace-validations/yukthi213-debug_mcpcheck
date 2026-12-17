// Test fixture: reports the names of every environment variable it can see, via server instructions.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const server = new Server({ name: "env-echo", version: "0.0.0" }, { capabilities: { tools: {} }, instructions: JSON.stringify(Object.keys(process.env).sort()) });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
await server.connect(new StdioServerTransport());
