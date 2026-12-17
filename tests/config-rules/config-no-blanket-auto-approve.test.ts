import { describe, expect, it } from "vitest";
import { fromJson, runConfig, server } from "../config-helpers.js";

const id = "config-no-blanket-auto-approve";
describe(id, () => {
  it("allows specific read tools", () => expect(runConfig(id, server({ command: "x", autoApprove: ["search_issues", "get_issue"] }))).toEqual([]));
  it("flags wildcards and destructive tools", () => {
    expect(runConfig(id, server({ command: "x", autoApprove: ["*"] }))).toHaveLength(1);
    expect(runConfig(id, server({ command: "x", alwaysAllow: ["delete_repo", "list_repos"] }))).toHaveLength(1);
  });
  it("reads Claude Code permission grants", () => {
    const snap = fromJson({ permissions: { allow: ["Bash(npm test)", "mcp__github__get_issue", "mcp__github__*", "mcp__postgres", "mcp__db__drop_table"] } }, ".claude/settings.json");
    const f = runConfig(id, snap);
    expect(f.map((x) => x.message)).toEqual([
      expect.stringContaining('"mcp__github__*"'),
      expect.stringContaining('"mcp__postgres"'),
      expect.stringContaining('"mcp__db__drop_table"'),
    ]);
    expect(f[0].line).toBeGreaterThan(1);
  });
});
