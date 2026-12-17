import { commandBase, defineConfigRule } from "./util.js";

export default defineConfigRule({
  id: "config-docker-hardening",
  category: "security",
  defaultSeverity: "error",
  description: "Docker-based servers must not run privileged, share the host network or mount the host's root, home or Docker socket.",
  rationale: "Running a server in Docker only isolates it if the container is locked down. --privileged, the Docker socket, or a mount of / or your home folder give the server, and anyone who can steer it with prompt injection, control of the host.",
  examples: { bad: '"args": ["run", "--privileged", "-v", "/var/run/docker.sock:/var/run/docker.sock", "acme/mcp:1.0"]', good: '"args": ["run", "-i", "--rm", "--read-only", "acme/mcp:1.0"]' },
  check({ config, report }) {
    for (const s of config.servers) {
      if (commandBase(s.command) !== "docker" || !s.args.includes("run")) continue;
      const args = s.args;
      const flag = (msg: string, key: string) => report({ server: s, key, path: `${s.path}.args`, message: msg });
      args.forEach((a, i) => {
        const next = args[i + 1] ?? "";
        if (a === "--privileged") flag("Runs the container with --privileged (full host access).", a);
        if (/^--(net|network)(=host)?$/.test(a) && (a.endsWith("=host") || next === "host")) flag("Shares the host network (--network host).", a);
        if (/^--pid(=host)?$/.test(a) && (a.endsWith("=host") || next === "host")) flag("Shares the host process namespace (--pid host).", a);
        if (/^--cap-add(=)?/.test(a) && /\b(ALL|SYS_ADMIN|SYS_PTRACE|NET_ADMIN)\b/.test(`${a} ${next}`)) flag(`Adds powerful capability ${(a + " " + next).match(/ALL|SYS_ADMIN|SYS_PTRACE|NET_ADMIN/)![0]}.`, a);
        const mount = a === "-v" || a === "--volume" ? next : /^(-v|--volume)=/.test(a) ? a.split("=").slice(1).join("=") : a === "--mount" ? next : "";
        if (mount) {
          const src = mount.includes("source=") ? mount.match(/source=([^,]+)/)?.[1] ?? "" : mount.split(":")[0];
          if (/docker\.sock/.test(mount)) flag("Mounts the Docker socket, which gives control of the host's Docker daemon.", a);
          else if (/^(\/|~|\$\{?HOME\}?|\/home\/[^/]+|\/Users\/[^/]+|[A-Za-z]:\\?|%USERPROFILE%)\/?$/i.test(src)) flag(`Mounts the host's ${src === "/" || /^[A-Za-z]:/.test(src) ? "root filesystem" : "home folder"} (${src}).`, a);
        }
      });
    }
  },
});
