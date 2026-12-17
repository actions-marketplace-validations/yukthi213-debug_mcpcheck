import { describe, expect, it } from "vitest";
import { runConfig, server } from "../config-helpers.js";

const id = "config-no-broad-filesystem";
const fs = (dir: string) => server({ command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem@1.0.0", dir] });
describe(id, () => {
  it.each(["/home/me/projects/app", "C:\\Users\\me\\code\\app", "./data"])("allows %s", (d) => expect(runConfig(id, fs(d))).toEqual([]));
  it.each(["/", "~", "~/", "/home/me", "/Users/me/", "C:\\", "C:\\Users\\Yukthi Gowramma", "%USERPROFILE%", "${HOME}"])("flags %s", (d) =>
    expect(runConfig(id, fs(d))).toHaveLength(1));
});
