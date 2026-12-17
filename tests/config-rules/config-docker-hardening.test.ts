import { describe, expect, it } from "vitest";
import { runConfig, server } from "../config-helpers.js";

const id = "config-docker-hardening";
const docker = (...extra: string[]) => server({ command: "docker", args: ["run", "-i", "--rm", ...extra, "acme/mcp:1.0.0"] });
describe(id, () => {
  it("passes a locked-down container", () => expect(runConfig(id, docker("--read-only", "-v", "/home/me/app:/data:ro"))).toEqual([]));
  it.each([
    [["--privileged"]],
    [["--network", "host"]],
    [["--net=host"]],
    [["--pid", "host"]],
    [["--cap-add", "SYS_ADMIN"]],
    [["-v", "/var/run/docker.sock:/var/run/docker.sock"]],
    [["-v", "/:/host"]],
    [["--volume=/home/me:/home"]],
    [["--mount", "type=bind,source=/,target=/host"]],
  ])("flags %j", (extra) => expect(runConfig(id, docker(...extra))).toHaveLength(1));
  it("ignores non-docker commands", () => expect(runConfig(id, server({ command: "node", args: ["--privileged"] }))).toEqual([]));
});
