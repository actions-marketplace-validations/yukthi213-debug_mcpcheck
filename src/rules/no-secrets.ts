import { defineRule, toolStrings, truncate } from "./util.js";

/** Add patterns here. Keep them specific: false positives make people turn the rule off. */
export const SECRET_PATTERNS: Array<{ name: string; re: RegExp }> = [
  { name: "AWS access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/ },
  { name: "OpenAI-style API key", re: /\bsk-(?:proj-|live-|ant-)?[A-Za-z0-9_-]{24,}\b/ },
  { name: "Slack token", re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/ },
  { name: "Stripe key", re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{20,}\b/ },
  { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Hugging Face token", re: /\bhf_[A-Za-z0-9]{30,}\b/ },
  { name: "Twilio API key", re: /\bSK[0-9a-f]{32}\b/ },
  { name: "Azure storage key", re: /AccountKey=[A-Za-z0-9+/]{40,}={0,2}/ },
  { name: "private key", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |)PRIVATE KEY-----/ },
  { name: "JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { name: "bearer token", re: /\bBearer\s+[A-Za-z0-9._~+/-]{30,}=*/ },
  { name: "connection string with password", re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s@/]{3,}@[^\s/]+/i },
];

export default defineRule({
  id: "no-secrets",
  category: "security",
  defaultSeverity: "error",
  description: "Tool metadata must not contain API keys, tokens, private keys or passwords.",
  rationale: "Tool names, descriptions, defaults and examples are sent to every client and every LLM provider that uses the server. A key in a description is a leaked key.",
  examples: { bad: '"description": "Calls the API with key sk-proj-abc123..."', good: '"description": "Calls the API. The server reads the key from the API_KEY environment variable."' },
  check({ snapshot, report }) {
    const scan = (tool: string | undefined, path: string, text: string) => {
      for (const { name, re } of SECRET_PATTERNS) {
        const m = text.match(re);
        if (m) report({ tool, path, message: `Possible secret (${name}): "${redact(m[0])}".` });
      }
    };
    if (snapshot.instructions) scan(undefined, "instructions", snapshot.instructions);
    for (const t of snapshot.tools) for (const s of toolStrings(t)) scan(t.name, s.path, s.text);
  },
});

function redact(s: string): string {
  return truncate(s.length > 10 ? `${s.slice(0, 6)}…${s.slice(-2)}` : "***", 30);
}
