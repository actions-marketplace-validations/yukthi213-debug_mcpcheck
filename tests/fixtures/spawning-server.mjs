// Test fixture: starts a long-lived grandchild process (as servers launched via npx/uvx often do)
// and reports its pid in the server instructions.
import { spawn } from "node:child_process";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const grandchild = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
const server = new Server({ name: "spawner", version: "0.0.0" }, { capabilities: { tools: {} }, instructions: String(grandchild.pid) });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
await server.connect(new StdioServerTransport());
