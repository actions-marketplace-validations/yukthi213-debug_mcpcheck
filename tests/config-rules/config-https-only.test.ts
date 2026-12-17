import { describe, expect, it } from "vitest";
import { runConfig, server } from "../config-helpers.js";

const id = "config-https-only";
describe(id, () => {
  it.each(["https://mcp.x.dev/mcp", "http://localhost:3000/mcp", "http://127.0.0.1:8080/sse", "http://app.localhost/mcp"])("allows %s", (url) =>
    expect(runConfig(id, server({ url }))).toEqual([]));
  it.each(["http://mcp.x.dev/mcp", "ws://mcp.x.dev/ws", "not a url"])("flags %s", (url) => expect(runConfig(id, server({ url }))).toHaveLength(1));
});
