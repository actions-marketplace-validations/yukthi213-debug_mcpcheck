import { describe, expect, it } from "vitest";
import { isPinned, packageSpec } from "../../src/config-rules/config-pin-packages.js";
import { runConfig, server } from "../config-helpers.js";

const id = "config-pin-packages";
describe(id, () => {
  it.each([
    ["npx", ["-y", "@acme/mcp@1.4.2"]],
    ["npx", ["-y", "server-x@0.1.0", "--port", "3"]],
    ["uvx", ["mcp-server-fetch==2025.1.1"]],
    ["pnpm", ["dlx", "acme-mcp@2.0.0"]],
    ["docker", ["run", "-i", "--rm", "-e", "TOKEN", "ghcr.io/acme/mcp:1.2.0"]],
    ["docker", ["run", "-i", "acme/mcp@sha256:abc"]],
    ["node", ["server.js"]],
  ])("passes pinned %s %j", (command, args) => expect(runConfig(id, server({ command, args }))).toEqual([]));

  it.each([
    ["npx", ["-y", "@acme/mcp"]],
    ["npx", ["-y", "@acme/mcp@latest"]],
    ["npx", ["-y", "acme-mcp@^1.0.0"]],
    ["uvx", ["mcp-server-fetch"]],
    ["bunx", ["acme-mcp"]],
    ["docker", ["run", "-i", "--rm", "acme/mcp"]],
    ["docker", ["run", "-i", "acme/mcp:latest"]],
  ])("flags unpinned %s %j", (command, args) => expect(runConfig(id, server({ command, args }))).toHaveLength(1));

  it("parses specs", () => {
    expect(packageSpec("C:\\Program Files\\nodejs\\npx.cmd", ["-y", "@a/b@1.0.0"])).toEqual({ tool: "npx", spec: "@a/b@1.0.0" });
    expect(isPinned("npx", "@a/b")).toBe(false);
  });
});
