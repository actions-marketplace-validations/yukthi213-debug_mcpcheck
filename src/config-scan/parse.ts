/**
 * Parses MCP *client* configuration files into a common shape.
 * Pure (no Node APIs), so it also runs in the browser playground.
 *
 * Supported layouts:
 *  - { "mcpServers": { name: {...} } }        Claude Desktop, Claude Code (.mcp.json), Cursor, Windsurf, Cline, Roo
 *  - { "servers": { name: {...} } }           VS Code (.vscode/mcp.json)
 *  - { "mcp": { "servers": { ... } } }        VS Code settings.json
 *  - { "context_servers": { ... } }           Zed
 *  - { "permissions": { "allow": [...] } }    Claude Code settings (auto-approved MCP tools)
 */

export interface ConfigServer {
  name: string;
  file: string;
  /** Path of this server inside the file, e.g. "mcpServers.github". */
  path: string;
  type?: string;
  command?: string;
  args: string[];
  env: Record<string, string>;
  url?: string;
  headers: Record<string, string>;
  /** Tools the client runs without asking (Cline/Roo `autoApprove`, `alwaysAllow`). */
  autoApprove: string[];
  disabled: boolean;
  line: number;
}

export interface PermissionGrant {
  file: string;
  path: string;
  /** e.g. "mcp__github__*" */
  pattern: string;
  line: number;
}

export interface ConfigSnapshot {
  files: string[];
  servers: ConfigServer[];
  grants: PermissionGrant[];
  /** Raw text by file, for line lookups. */
  sources: Record<string, string>;
}

/** Strip // and /* *\/ comments and trailing commas (JSONC), leaving strings untouched. */
export function stripJsonc(text: string): string {
  let out = "";
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (inStr) {
      out += c;
      if (c === "\\") out += text[++i] ?? "";
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === "/" && n === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && n === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) out += text[i++] === "\n" ? "\n" : "";
      i++;
    } else out += c;
  }
  return out.replace(/,(\s*[}\]])/g, "$1");
}

/** 1-based line of `"key"` in text, searching from line `from`. */
export function lineOf(text: string, key: string, from = 1): number {
  const lines = text.split("\n");
  const needle = JSON.stringify(key);
  for (let i = Math.max(0, from - 1); i < lines.length; i++) if (lines[i].includes(needle)) return i + 1;
  return from;
}

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
const asRecord = (v: unknown): Record<string, string> =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")) as Record<string, string> : {};

export function parseClientConfig(text: string, file: string): { servers: ConfigServer[]; grants: PermissionGrant[] } {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(stripJsonc(text));
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${(e as Error).message}`);
  }
  if (!data || typeof data !== "object") return { servers: [], grants: [] };

  const blocks: Array<[string, unknown]> = [];
  if (data.mcpServers) blocks.push(["mcpServers", data.mcpServers]);
  if (data.servers) blocks.push(["servers", data.servers]);
  if (data.context_servers) blocks.push(["context_servers", data.context_servers]);
  const mcp = data.mcp as Record<string, unknown> | undefined;
  if (mcp && typeof mcp === "object" && mcp.servers) blocks.push(["mcp.servers", mcp.servers]);

  const servers: ConfigServer[] = [];
  for (const [prefix, block] of blocks) {
    if (!block || typeof block !== "object" || Array.isArray(block)) continue;
    for (const [name, raw] of Object.entries(block as Record<string, unknown>)) {
      if (!raw || typeof raw !== "object") continue;
      const s = raw as Record<string, unknown>;
      // Zed nests the command: { "command": { "path": ..., "args": [...], "env": {...} } }
      const cmd = s.command && typeof s.command === "object" ? (s.command as Record<string, unknown>) : null;
      servers.push({
        name,
        file,
        path: `${prefix}.${name}`,
        type: typeof s.type === "string" ? s.type : typeof s.transport === "string" ? s.transport : undefined,
        command: cmd ? (typeof cmd.path === "string" ? cmd.path : undefined) : typeof s.command === "string" ? s.command : undefined,
        args: cmd ? asStrings(cmd.args) : asStrings(s.args),
        env: cmd ? asRecord(cmd.env) : asRecord(s.env),
        url: typeof s.url === "string" ? s.url : typeof s.serverUrl === "string" ? s.serverUrl : undefined,
        headers: asRecord(s.headers),
        autoApprove: [...asStrings(s.autoApprove), ...asStrings(s.alwaysAllow)],
        disabled: s.disabled === true,
        line: lineOf(text, name),
      });
    }
  }

  const grants: PermissionGrant[] = [];
  const perms = data.permissions as Record<string, unknown> | undefined;
  if (perms && typeof perms === "object") {
    for (const p of asStrings(perms.allow)) {
      if (p.startsWith("mcp__")) grants.push({ file, path: "permissions.allow", pattern: p, line: lineOf(text, p) });
    }
  }
  return { servers, grants };
}

export function buildConfigSnapshot(files: Array<{ file: string; text: string }>): ConfigSnapshot {
  const snap: ConfigSnapshot = { files: [], servers: [], grants: [], sources: {} };
  for (const { file, text } of files) {
    const { servers, grants } = parseClientConfig(text, file);
    snap.files.push(file);
    snap.sources[file] = text;
    snap.servers.push(...servers);
    snap.grants.push(...grants);
  }
  return snap;
}
