import { defineRule, levenshtein } from "./util.js";

/**
 * All strings reachable from `s` by deleting up to `k` characters (SymSpell's deletion neighbourhood).
 * Two strings within edit distance k always share at least one such variant, so we only compare names
 * that share a variant instead of every pair. That keeps the rule fast on servers with thousands of tools.
 */
export function deletionVariants(s: string, k: number): Set<string> {
  let frontier = new Set([s]);
  const all = new Set([s]);
  for (let d = 0; d < k; d++) {
    const next = new Set<string>();
    for (const w of frontier) {
      for (let i = 0; i < w.length; i++) {
        const v = w.slice(0, i) + w.slice(i + 1);
        if (!all.has(v)) (all.add(v), next.add(v));
      }
    }
    frontier = next;
  }
  return all;
}

export default defineRule<{ maxDistance: number; maxListed: number }>({
  id: "confusable-tool-names",
  category: "quality",
  defaultSeverity: "warn",
  description: "Tool names should not be nearly identical to each other.",
  rationale: "Models confuse names like get_user / get_users or search_doc / search_docs, especially when descriptions are similar. Rename one, or merge them into a single tool with a parameter.",
  defaultOptions: { maxDistance: 2, maxListed: 3 },
  examples: { bad: '"get_user", "get_users"', good: '"get_user", "list_users"' },
  check({ snapshot, report, options }) {
    const k = Math.max(0, Math.min(3, options.maxDistance));
    const norm = (n: string) => n.toLowerCase().replace(/[-_]/g, "");
    const tools = snapshot.tools.filter((t) => typeof t.name === "string" && norm(t.name).length >= 5);

    // Index every name's deletion variants -> tool indexes.
    const index = new Map<string, number[]>();
    const normed = tools.map((t) => norm(t.name));
    normed.forEach((n, i) => {
      for (const v of deletionVariants(n, k)) {
        const list = index.get(v);
        if (list) list.push(i);
        else index.set(v, [i]);
      }
    });

    // For each tool, look only at earlier tools that share a variant, then confirm with real edit distance.
    for (let j = 0; j < tools.length; j++) {
      const candidates = new Set<number>();
      for (const v of deletionVariants(normed[j], k)) for (const i of index.get(v) ?? []) if (i < j) candidates.add(i);
      const matches: Array<{ name: string; d: number }> = [];
      for (const i of [...candidates].sort((a, b) => a - b)) {
        if (tools[i].name === tools[j].name) continue; // tool-name-unique covers exact duplicates
        const d = levenshtein(normed[i], normed[j]);
        if (d <= k) matches.push({ name: tools[i].name, d });
      }
      if (!matches.length) continue;
      const shown = matches.slice(0, options.maxListed).map((m) => `"${m.name}" (${m.d === 0 ? "same name apart from _ - and case" : `${m.d} character${m.d === 1 ? "" : "s"} apart`})`);
      const more = matches.length > options.maxListed ? ` and ${matches.length - options.maxListed} more` : "";
      report({ tool: tools[j].name, path: "name", message: `"${tools[j].name}" is easy to confuse with ${shown.join(", ")}${more}.` });
    }
  },
});
