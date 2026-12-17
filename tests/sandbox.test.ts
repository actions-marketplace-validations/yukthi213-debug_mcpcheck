import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";
import { dockerArgs, DEFAULT_SANDBOX_IMAGE, wrapStdio } from "../src/sandbox.js";
import { loadSnapshot } from "../src/snapshot.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const waitDead = async (pid: number, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (!alive(pid)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return !alive(pid);
};

describe.skipIf(process.platform === "win32")("process-tree cleanup (Unix)", { timeout: 30_000 }, () => {
  it("the problem is real: with the plain SDK, a server's child process outlives the scan", async () => {
    const client = new Client({ name: "t", version: "0" });
    await client.connect(new StdioClientTransport({ command: "node", args: ["tests/fixtures/spawning-server.mjs"], cwd: root, env: getDefaultEnvironment(), stderr: "pipe" }));
    const pid = Number(client.getInstructions());
    await client.close();
    await new Promise((r) => setTimeout(r, 1000));
    const survived = alive(pid);
    if (survived) process.kill(pid, "SIGKILL"); // clean up after demonstrating the leak
    expect(survived).toBe(true);
  });

  it("mcpcheck kills the server and everything it spawned", async () => {
    const snap = await loadSnapshot({ kind: "stdio", command: "node", args: ["tests/fixtures/spawning-server.mjs"], cwd: root });
    const pid = Number(snap.instructions);
    expect(pid).toBeGreaterThan(0);
    expect(await waitDead(pid)).toBe(true);
  });
});

describe("docker sandbox arguments", () => {
  const sb = { kind: "docker" as const, image: DEFAULT_SANDBOX_IMAGE, network: "none", mount: "/repo", memory: "512m", cpus: "1" };
  it("locks the container down", () => {
    const a = dockerArgs(sb, "node", ["dist/server.js"], ["API_KEY"]);
    const joined = a.join(" ");
    for (const flag of ["--network none", "--read-only", "--cap-drop ALL", "--security-opt no-new-privileges", "--pids-limit 256", "--user 1000:1000", "-v /repo:/work:ro", "--rm"]) {
      expect(joined).toContain(flag);
    }
    expect(a.slice(-3)).toEqual([DEFAULT_SANDBOX_IMAGE, "node", "dist/server.js"]);
  });
  it("passes allowed env vars by name only, never their values", () => {
    const a = dockerArgs(sb, "node", [], ["API_KEY"]);
    expect(a).toContain("API_KEY");
    expect(a.join(" ")).not.toMatch(/API_KEY=/);
  });
  it("wraps docker in the supervisor on Unix, and runs it directly on Windows", () => {
    const unix = wrapStdio("node", ["s.js"], {}, { sandbox: sb, platform: "linux", nodePath: "/usr/bin/node" });
    expect(unix.command).toBe("/usr/bin/node");
    expect(unix.args[2]).toBe("docker");
    const win = wrapStdio("node", ["s.js"], {}, { sandbox: sb, platform: "win32" });
    expect(win.command).toBe("docker");
    expect(wrapStdio("npx", ["x"], {}, { platform: "win32" })).toEqual({ command: "npx", args: ["x"] });
  });
});
