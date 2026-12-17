/**
 * Authentication and authorization checks for HTTP MCP servers, done from the outside with plain
 * HTTP requests, the way an attacker would: no token, a made-up token, a hostile Origin, a CORS preflight.
 * Only `initialize` is sent, so no tool is ever called by these checks.
 */
import { randomBytes } from "node:crypto";
import { SENSITIVE_KEY } from "../config-rules/util.js";

export interface AuthFinding {
  id: string;
  message: string;
}

const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0|[\w.-]+\.localhost)$/i;
const EVIL_ORIGIN = "https://mcpcheck-evil.example";

const initBody = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "mcpcheck-auth-probe", version: "0" } },
});

async function post(url: string, headers: Record<string, string>, timeoutMs: number) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: initBody,
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "manual",
  });
  await res.body?.cancel().catch(() => {});
  return res;
}

const ok = (status: number) => status >= 200 && status < 300;

async function fetchJson(url: string, timeoutMs: number): Promise<unknown | undefined> {
  try {
    const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return undefined;
    return await r.json();
  } catch {
    return undefined;
  }
}

export async function checkAuth(url: string, userHeaders: Record<string, string>, timeoutMs = 10_000): Promise<AuthFinding[]> {
  const out: AuthFinding[] = [];
  const u = new URL(url);
  const local = LOCAL.test(u.hostname);

  for (const [k] of u.searchParams) {
    if (SENSITIVE_KEY.test(k)) out.push({ id: "probe-auth-token-in-url", message: `URL carries a credential in query parameter "${k}". Send it in the Authorization header.` });
  }
  if (u.username || u.password) out.push({ id: "probe-auth-token-in-url", message: "URL contains a username or password." });
  if (u.protocol === "http:" && !local) out.push({ id: "probe-auth-https", message: `Connects to ${u.host} over plain http; tokens and data travel unencrypted.` });

  const authHeaderNames = Object.keys(userHeaders).filter((h) => /^authorization$/i.test(h) || SENSITIVE_KEY.test(h));
  const plain = Object.fromEntries(Object.entries(userHeaders).filter(([h]) => !authHeaderNames.includes(h)));

  try {
    await networkChecks(url, u, local, userHeaders, authHeaderNames, plain, timeoutMs, out);
  } catch {
    // Server unreachable for raw requests: keep the static findings above.
  }
  return out;
}

async function networkChecks(
  url: string,
  u: URL,
  local: boolean,
  userHeaders: Record<string, string>,
  authHeaderNames: string[],
  plain: Record<string, string>,
  timeoutMs: number,
  out: AuthFinding[],
): Promise<void> {
  // 1. No credentials at all.
  const anon = await post(url, plain, timeoutMs);
  if (!authHeaderNames.length) {
    if (ok(anon.status)) out.push({ id: "probe-auth-none", message: "Accepts requests with no credentials. Fine for public servers; protect anything private." });
  } else {
    if (ok(anon.status)) out.push({ id: "probe-auth-required", message: `Answered ${anon.status} to a request with no credentials, although you connect with ${authHeaderNames.join(", ")}.` });

    // 2. A made-up token.
    const fake = await post(url, { ...plain, authorization: `Bearer mcpcheck-invalid-${randomBytes(8).toString("hex")}` }, timeoutMs);
    if (ok(fake.status)) out.push({ id: "probe-auth-invalid-token", message: `Answered ${fake.status} to a made-up bearer token. Verify signature, issuer, audience and expiry.` });

    // 3. Discovery: WWW-Authenticate and protected-resource metadata.
    const rejected = [anon, fake].find((r) => r.status === 401);
    if (rejected) {
      const wa = rejected.headers.get("www-authenticate") ?? "";
      if (!/^\s*bearer\b/i.test(wa)) {
        out.push({ id: "probe-auth-www-authenticate", message: wa ? `401 has WWW-Authenticate "${wa.slice(0, 60)}" instead of a Bearer challenge.` : "401 responses have no WWW-Authenticate header, so OAuth clients can't discover how to sign in." });
      } else if (!/resource_metadata=/i.test(wa)) {
        out.push({ id: "probe-auth-www-authenticate", message: "WWW-Authenticate: Bearer has no resource_metadata parameter pointing to the OAuth metadata." });
      }
      const hinted = wa.match(/resource_metadata="?([^",\s]+)"?/i)?.[1];
      const candidates = [hinted, `${u.origin}/.well-known/oauth-protected-resource${u.pathname === "/" ? "" : u.pathname}`, `${u.origin}/.well-known/oauth-protected-resource`].filter(Boolean) as string[];
      let meta: Record<string, unknown> | undefined;
      for (const c of candidates) {
        const m = await fetchJson(c, timeoutMs);
        if (m && typeof m === "object") {
          meta = m as Record<string, unknown>;
          break;
        }
      }
      if (!meta) out.push({ id: "probe-auth-metadata", message: "No OAuth protected-resource metadata at /.well-known/oauth-protected-resource (RFC 9728). Ignore this if the server only uses API keys." });
      else {
        if (typeof meta.resource !== "string") out.push({ id: "probe-auth-metadata", message: 'Protected-resource metadata has no "resource" field.' });
        if (!Array.isArray(meta.authorization_servers) || meta.authorization_servers.length === 0) {
          out.push({ id: "probe-auth-metadata", message: "Protected-resource metadata lists no authorization_servers, so OAuth clients can't sign in (fine if you only use API keys)." });
        }
      }
    }
  }

  // 4. DNS rebinding: a local server must refuse a foreign Origin, even with valid credentials.
  if (local) {
    const hostile = await post(url, { ...userHeaders, origin: EVIL_ORIGIN }, timeoutMs);
    if (ok(hostile.status)) out.push({ id: "probe-auth-origin", message: `Accepted a request with Origin: ${EVIL_ORIGIN}. Validate Origin to block DNS-rebinding attacks from web pages.` });
  }

  // 5. CORS preflight from a hostile site.
  try {
    const pre = await fetch(url, {
      method: "OPTIONS",
      headers: { origin: EVIL_ORIGIN, "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    await pre.body?.cancel().catch(() => {});
    const allow = pre.headers.get("access-control-allow-origin");
    const creds = /^true$/i.test(pre.headers.get("access-control-allow-credentials") ?? "");
    if (creds && (allow === "*" || allow === EVIL_ORIGIN)) {
      out.push({ id: "probe-auth-cors", message: `CORS allows ${allow === "*" ? "any origin" : "an arbitrary origin"} with credentials, so any website can make authenticated calls from a user's browser.` });
    }
  } catch {
    /* servers without OPTIONS support are fine */
  }
}
