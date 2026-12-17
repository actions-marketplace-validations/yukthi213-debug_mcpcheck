import { defineRule, nameWords } from "./util.js";

const FILLER = new Set(["a", "an", "the", "this", "tool", "to", "for", "of", "and", "or", "function", "it", "that", "is", "s"]);

export default defineRule({
  id: "description-not-just-name",
  category: "quality",
  defaultSeverity: "warn",
  description: "A description should add information beyond the tool's name.",
  rationale: "\"get_user: Gets the user\" tells the model nothing new. Explain inputs, side effects, what is returned, and when to prefer this tool over similar ones.",
  examples: { bad: '"name": "get_user", "description": "Gets the user."', good: '"name": "get_user", "description": "Look up one user by id or email. Returns profile, role and last login."' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      if (!t.description) continue;
      const nameSet = new Set(nameWords(t.name).map(stem));
      const words = t.description.toLowerCase().match(/[a-z0-9]+/g) ?? [];
      const extra = words.filter((w) => !FILLER.has(w) && !nameSet.has(stem(w)));
      if (words.length > 0 && extra.length === 0) {
        report({ tool: t.name, path: "description", message: `Description "${t.description.trim()}" only repeats the tool name.` });
      }
    }
  },
});

function stem(w: string): string {
  return w.replace(/(ing|ed|es|s)$/, "");
}
