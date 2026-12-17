import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkAuth } from "../src/probe/auth.js";
import { probe } from "../src/probe/run.js";
import { openSession } from "../src/snapshot.js";
import { startHttpServer, type Mode } from "./fixtures/http-server.js";

const servers: Partial<Record<Mode, { url: string; close: () => Promise<void> }>> = {};
beforeAll(async () => {
  for (const m of ["secure", "sloppy", "open"] as Mode[]) servers[m] = await startHttpServer(m);
});
afterAll(async () => {
  for (const s of Object.values(servers)) await s?.close();
});
const ids = (fs: Array<{ id: string }>) => fs.map((f) => f.id).sort();

describe("checkAuth", { timeout: 20_000 }, () => {
  it("finds nothing wrong with a well-secured server", async () => {
    expect(await checkAuth(servers.secure!.url, { Authorization: "Bearer good-token" })).toEqual([]);
  });

  it("catches fake-token acceptance, missing discovery, open CORS and DNS rebinding", async () => {
    const f = await checkAuth(servers.sloppy!.url, { Authorization: "Bearer anything" });
    expect(ids(f)).toEqual(["probe-auth-cors", "probe-auth-invalid-token", "probe-auth-metadata", "probe-auth-origin", "probe-auth-www-authenticate"]);
  });

  it("catches a server that ignores the credential entirely", async () => {
    const f = await checkAuth(servers.open!.url, { Authorization: "Bearer good-token" });
    expect(ids(f)).toEqual(expect.arrayContaining(["probe-auth-required", "probe-auth-invalid-token"]));
  });

  it("only notes (info) that a public server has no auth when you connect without credentials", async () => {
    expect(ids(await checkAuth(servers.open!.url, {}))).toEqual(["probe-auth-none", "probe-auth-origin"]);
  });

  it("flags credentials in the URL and plain http to remote hosts without connecting", async () => {
    // The host doesn't resolve: the network checks fail quietly, the static ones must still be reported.
    const f = await checkAuth("http://mcp.invalid.example/mcp?api_key=abc", {}, 500);
    expect(ids(f)).toEqual(["probe-auth-https", "probe-auth-token-in-url"]);
  });
});

describe("probe runs auth checks for HTTP targets", { timeout: 20_000 }, () => {
  it("reports them as server-level findings", async () => {
    const headers = { Authorization: "Bearer anything" };
    const s = await openSession({ kind: "http", url: servers.sloppy!.url, headers });
    try {
      const r = await probe(s.client, s.snapshot, { http: { url: servers.sloppy!.url, headers } });
      const auth = r.findings.filter((f) => f.ruleId.startsWith("probe-auth-"));
      expect(auth.length).toBe(5);
      expect(auth.every((f) => f.tool === undefined)).toBe(true);
      expect(r.errorCount).toBeGreaterThanOrEqual(1);
    } finally {
      await s.close();
    }
  });
});
