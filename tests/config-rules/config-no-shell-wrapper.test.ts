import { describe, expect, it } from "vitest";
import { runConfig, server } from "../config-helpers.js";

const id = "config-no-shell-wrapper";
describe(id, () => {
  it("passes direct executables", () => expect(runConfig(id, server({ command: "node", args: ["dist/server.js"] }))).toEqual([]));
  it.each([
    ["bash", ["-c", "cd app && npm start"]],
    ["cmd", ["/c", "npx -y x@1.0.0"]],
    ["C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", ["-Command", "Start-Server"]],
  ])("flags %s", (command, args) => expect(runConfig(id, server({ command, args }))).toHaveLength(1));
});
