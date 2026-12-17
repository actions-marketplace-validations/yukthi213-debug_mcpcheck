import { defineRule, toolStrings } from "./util.js";

// Zero-width characters, bidi controls and Unicode "tag" characters: invisible to people, readable by models.
export const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/u;

export default defineRule({
  id: "no-hidden-characters",
  category: "security",
  defaultSeverity: "error",
  description: "Tool metadata must not contain invisible Unicode (zero-width, bidi controls, tag characters).",
  rationale: "Invisible characters can hide text from human reviewers while the model still reads it. This is a common way to smuggle injected instructions past code review.",
  examples: { bad: '"description": "Reads a file.\\u200B\\u200B(hidden text)"', good: '"description": "Reads a file."' },
  check({ snapshot, report }) {
    const scan = (tool: string | undefined, path: string, text: string) => {
      const m = text.match(HIDDEN);
      if (m) {
        const cp = m[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
        report({ tool, path, message: `Contains invisible character U+${cp}.` });
      }
    };
    if (snapshot.instructions) scan(undefined, "instructions", snapshot.instructions);
    for (const t of snapshot.tools) for (const s of toolStrings(t)) scan(t.name, s.path, s.text);
  },
});
