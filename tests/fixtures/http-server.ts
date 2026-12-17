/**
 * In-process Streamable HTTP MCP server for auth tests.
 *  - secure:   requires "Bearer good-token", 401 + WWW-Authenticate with resource_metadata, serves RFC 9728
 *              metadata, rejects foreign Origins, no credentialed CORS.
 *  - sloppy:   checks only that an Authorization header exists, 401 without WWW-Authenticate, no metadata,
 *              reflects any Origin with credentials.
 *  - open:     no authentication at all.
 */
import { createServer, type IncomingMessage, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

export type Mode = "secure" | "sloppy" | "open";

const readBody = (req: IncomingMessage) =>
  new Promise<unknown>((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : undefined);
      } catch {
        resolve(undefined);
      }
    });
  });

export async function startHttpServer(mode: Mode): Promise<{ url: string; close: () => Promise<void> }> {
  let base = "";
  const http: HttpServer = createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (req.method === "OPTIONS") {
      if (mode === "sloppy" && origin) {
        res.setHeader("access-control-allow-origin", origin);
        res.setHeader("access-control-allow-credentials", "true");
      }
      res.writeHead(204).end();
      return;
    }
    if (req.url?.startsWith("/.well-known/oauth-protected-resource")) {
      if (mode !== "secure") return void res.writeHead(404).end();
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ resource: `${base}/mcp`, authorization_servers: ["https://auth.example.com"] }));
      return;
    }
    if (mode === "secure" && origin && origin !== base) return void res.writeHead(403).end("forbidden origin");
    const auth = req.headers.authorization;
    if (mode === "secure" && auth !== "Bearer good-token") {
      res.writeHead(401, { "www-authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"` }).end();
      return;
    }
    if (mode === "sloppy" && !auth) return void res.writeHead(401).end();

    const body = await readBody(req);
    const server = new Server({ name: `http-${mode}`, version: "0.0.0" }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => void transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  return { url: `${base}/mcp`, close: () => new Promise((r) => http.close(() => r())) };
}
