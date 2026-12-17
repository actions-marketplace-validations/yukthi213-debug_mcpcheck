import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

const id = "code-execution-tool";
describe(id, () => {
  it("passes ordinary tools and properly annotated executors", () => {
    expect(run(id, snapshot(tool()))).toEqual([]);
    expect(run(id, snapshot(tool({ name: "run_command", annotations: { destructiveHint: true } })))).toEqual([]);
  });
  it("is an error-level message when an executor claims read-only", () => {
    const f = run(id, snapshot(tool({ name: "execute_sql", annotations: { readOnlyHint: true } })));
    expect(f[0].path).toBe("annotations.readOnlyHint");
  });
  it.each(["shell", "run_script", "evalPython", "raw_query"])("flags %s without destructiveHint", (name) =>
    expect(run(id, snapshot(tool({ name, annotations: {} })))).toHaveLength(1));
  it("detects executors by description", () =>
    expect(run(id, snapshot(tool({ name: "helper", description: "Runs arbitrary shell commands on the host machine and returns output.", annotations: {} })))).toHaveLength(1));
});
