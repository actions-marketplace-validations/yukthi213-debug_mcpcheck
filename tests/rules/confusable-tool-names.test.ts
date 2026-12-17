import { describe, expect, it } from "vitest";
import { run, snapshot, tool } from "../helpers.js";

describe("confusable-tool-names", () => {
  it("passes distinct names", () => expect(run("confusable-tool-names", snapshot(tool({ name: "get_user" }), tool({ name: "list_users" })))).toEqual([]));
  it("flags near-identical names", () => {
    expect(run("confusable-tool-names", snapshot(tool({ name: "get_user" }), tool({ name: "get_users" })))).toHaveLength(1);
    expect(run("confusable-tool-names", snapshot(tool({ name: "getUser" }), tool({ name: "get_user" })))[0].message).toMatch(/same name/);
  });
  it("ignores short names", () => expect(run("confusable-tool-names", snapshot(tool({ name: "add" }), tool({ name: "ad" })))).toEqual([]));
});

import { deletionVariants } from "../../src/rules/confusable-tool-names.js";
import { levenshtein } from "../../src/rules/util.js";

describe("confusable-tool-names at scale", () => {
  it("reports one finding per tool listing its look-alikes", () => {
    const f = run("confusable-tool-names", snapshot(tool({ name: "get_user" }), tool({ name: "get_users" }), tool({ name: "get_usr" }), tool({ name: "getUser" })));
    const last = f.find((x) => x.tool === "getUser")!;
    expect(last.message).toMatch(/"get_user" \(same name.*"get_users".*"get_usr"/);
    expect(f).toHaveLength(3);
  });
  it("finds exactly the same pairs as brute force (randomised)", () => {
    const alphabet = "abcde";
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const names = Array.from({ length: 150 }, () => Array.from({ length: 5 + Math.floor(rnd() * 4) }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join(""));
    const unique = [...new Set(names)];
    const brute = new Set<string>();
    for (let j = 0; j < unique.length; j++) for (let i = 0; i < j; i++) if (levenshtein(unique[i], unique[j]) <= 2) brute.add(unique[j]);
    const f = run("confusable-tool-names", snapshot(...unique.map((name) => tool({ name }))), { maxListed: 1000 });
    expect(new Set(f.map((x) => x.tool))).toEqual(brute);
  });
  it("deletion variants include the word itself and all single deletions", () => {
    expect([...deletionVariants("abc", 1)].sort()).toEqual(["ab", "abc", "ac", "bc"]);
  });
});
