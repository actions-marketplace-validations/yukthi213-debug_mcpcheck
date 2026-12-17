/**
 * Isolation for servers that mcpcheck starts itself (stdio targets).
 *
 * Layers, from always-on to opt-in:
 *  1. Minimal environment: the server never sees mcpcheck's environment (see snapshot.ts).
 *  2. Process-tree cleanup: when the scan ends, the server AND everything it spawned are killed.
 *     Unix: a tiny supervisor runs the server in its own process group and kills the group.
 *     Windows: `taskkill /T /F` on the server's process tree.
 *  3. --sandbox docker: the server runs in a locked-down container (no network, read-only, no capabilities).
 */
import { execFile } from "node:child_process";

/**
 * Supervisor run with `node -e`. argv: [node, command, ...args].
 * Starts the server in a new process group and guarantees the whole group dies with it.
 */
export const SUPERVISOR_SOURCE = String.raw`
const { spawn } = require("node:child_process");
const [cmd, ...args] = process.argv.slice(1);
const child = spawn(cmd, args, { stdio: "inherit", detached: true });
const killGroup = (sig) => { try { process.kill(-child.pid, sig); } catch {} };
let stopping = false;
const stop = (code) => {
  if (stopping) return; stopping = true;
  killGroup("SIGTERM");
  setTimeout(() => { killGroup("SIGKILL"); process.exit(code); }, 1000).unref();
};
for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => stop(143));
child.on("error", (e) => { process.stderr.write("mcpcheck: could not start server: " + e.message + "\n"); process.exit(127); });
child.on("exit", (code, signal) => { killGroup("SIGKILL"); process.exit(code ?? (signal ? 128 : 1)); });
// If mcpcheck itself dies, we are re-parented: clean up instead of leaving the server running.
const parent = process.ppid;
setInterval(() => { if (process.ppid !== parent) stop(1); }, 500).unref();
`;

export interface DockerSandbox {
  kind: "docker";
  /** Image to run the server in. Pin it (tag or @sha256 digest) for reproducible CI. */
  image: string;
  /** "none" (default) blocks all network access. */
  network: string;
  /** Host folder mounted read-only at /work (usually the project). */
  mount?: string;
  memory: string;
  cpus: string;
}

export const DEFAULT_SANDBOX_IMAGE = "node:22-alpine";

/** Build the `docker run` argv for a stdio server. Pure, so it can be tested without Docker. */
export function dockerArgs(sb: DockerSandbox, command: string, args: string[], envNames: string[]): string[] {
  const out = [
    "run", "-i", "--rm",
    "--network", sb.network,
    "--read-only",
    "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m",
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "--pids-limit", "256",
    "--memory", sb.memory,
    "--cpus", sb.cpus,
    "--user", "1000:1000",
    "-e", "HOME=/tmp",
  ];
  if (sb.mount) out.push("-v", `${sb.mount}:/work:ro`, "-w", "/work");
  // Pass explicitly allowed variables by name only, so values never appear on a command line.
  for (const name of envNames) out.push("-e", name);
  out.push(sb.image, command, ...args);
  return out;
}

/** Wrap a stdio command so the server is isolated and fully cleaned up. */
export function wrapStdio(
  command: string,
  args: string[],
  env: Record<string, string>,
  opts: { sandbox?: DockerSandbox; platform?: NodeJS.Platform; nodePath?: string } = {},
): { command: string; args: string[] } {
  const platform = opts.platform ?? process.platform;
  let cmd = command;
  let argv = args;
  if (opts.sandbox) {
    argv = dockerArgs(opts.sandbox, command, args, Object.keys(env));
    cmd = "docker";
  }
  if (platform === "win32") return { command: cmd, args: argv }; // tree is killed with taskkill on close
  return { command: opts.nodePath ?? process.execPath, args: ["-e", SUPERVISOR_SOURCE, cmd, ...argv] };
}

/** Windows: kill a process and all its descendants. No-op elsewhere (the supervisor handles it). */
export function killTree(pid: number | null | undefined, platform: NodeJS.Platform = process.platform): Promise<void> {
  if (!pid || platform !== "win32") return Promise.resolve();
  return new Promise((resolve) => execFile("taskkill", ["/pid", String(pid), "/T", "/F"], () => resolve()));
}
