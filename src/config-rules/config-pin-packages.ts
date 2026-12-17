import { commandBase, defineConfigRule } from "./util.js";

const VALUE_FLAGS = new Set(["-e", "--env", "-v", "--volume", "--name", "--network", "--net", "-p", "--publish", "--mount", "--env-file", "-w", "--workdir", "--entrypoint", "-u", "--user", "--platform", "--add-host", "-l", "--label", "--cap-add", "--cap-drop", "--pull"]);

/** The package spec npx/bunx/pnpm dlx/uvx would run, or undefined. */
export function packageSpec(command: string | undefined, args: string[]): { tool: string; spec: string } | undefined {
  const base = commandBase(command);
  let rest = args;
  if (base === "pnpm" || base === "yarn") {
    if (rest[0] !== "dlx") return;
    rest = rest.slice(1);
  } else if (base === "pipx") {
    if (rest[0] !== "run") return;
    rest = rest.slice(1);
  } else if (!["npx", "bunx", "uvx"].includes(base)) return;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === "--from" || a === "-p" || a === "--package") return { tool: base, spec: rest[i + 1] ?? "" };
    if (a.startsWith("--package=") || a.startsWith("--from=")) return { tool: base, spec: a.split("=").slice(1).join("=") };
    if (!a.startsWith("-")) return { tool: base, spec: a };
  }
}

export function isPinned(tool: string, spec: string): boolean {
  if (tool === "uvx" || tool === "pipx") return /==\d|@\d/.test(spec);
  const at = spec.lastIndexOf("@");
  if (at <= 0) return false; // no version (a leading @ is a scope)
  const v = spec.slice(at + 1);
  return /^\d+\.\d+\.\d+/.test(v);
}

export function dockerImage(args: string[]): string | undefined {
  const run = args.indexOf("run");
  if (run === -1) return;
  for (let i = run + 1; i < args.length; i++) {
    const a = args[i];
    if (VALUE_FLAGS.has(a)) i++;
    else if (!a.startsWith("-")) return a;
  }
}

export default defineConfigRule({
  id: "config-pin-packages",
  category: "security",
  defaultSeverity: "warn",
  description: "Servers launched with npx, uvx, pnpm dlx or docker should pin an exact version.",
  rationale: "`npx -y some-server` downloads and runs whatever version is newest at launch. If the package or its maintainer is compromised, the next start runs the attacker's code with your credentials. Pin an exact version (or a Docker digest) and update on purpose.",
  examples: { bad: '"args": ["-y", "@acme/mcp-server"]', good: '"args": ["-y", "@acme/mcp-server@1.4.2"]' },
  check({ config, report }) {
    for (const s of config.servers) {
      if (!s.command) continue;
      const pkg = packageSpec(s.command, s.args);
      if (pkg && pkg.spec && !isPinned(pkg.tool, pkg.spec)) {
        report({ server: s, key: pkg.spec, path: `${s.path}.args`, message: `Runs "${pkg.spec}" with ${pkg.tool} without an exact version. Pin it, e.g. ${pkg.tool === "uvx" ? `${pkg.spec.split(/[=@]/)[0]}==1.2.3` : `${pkg.spec.replace(/@[^@/]*$/, "").replace(/^(@?[^@]+)$/, "$1")}@1.2.3`}.` });
      }
      if (commandBase(s.command) === "docker") {
        const image = dockerImage(s.args);
        if (image && !image.includes("@sha256:")) {
          const tag = image.split("/").pop()!.split(":")[1];
          if (!tag || tag === "latest") report({ server: s, key: image, path: `${s.path}.args`, message: `Docker image "${image}" is not pinned (${tag ? ":latest" : "no tag"}). Use a version tag or an @sha256 digest.` });
        }
      }
    }
  },
});
