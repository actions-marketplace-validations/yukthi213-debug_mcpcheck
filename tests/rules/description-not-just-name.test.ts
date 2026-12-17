import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("description-not-just-name", () => {
  it("passes informative descriptions", () => expect(run("description-not-just-name", snapshot(tool()))).toEqual([]));
  it.each([
    ["get_user", "Gets the user."],
    ["listOrders", "List orders"],
    ["search-docs", "This tool searches docs."],
  ])("flags %s: %s", (name, description) => expect(run("description-not-just-name", snapshot(tool({ name, description })))).toHaveLength(1));
});
