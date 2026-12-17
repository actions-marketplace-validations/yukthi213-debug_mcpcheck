import type { ConfigServer, ConfigSnapshot } from "../config-scan/parse.js";
import type { CheckMeta } from "../types.js";

export interface ConfigRuleContext<O = Record<string, unknown>> {
  config: ConfigSnapshot;
  options: O;
  /** `key` (an env var name, arg or header) is used to find the exact line. */
  report(f: { server?: ConfigServer; file?: string; line?: number; path?: string; key?: string; message: string }): void;
}

export interface ConfigRule<O = Record<string, unknown>> extends CheckMeta {
  defaultOptions?: O;
  check(ctx: ConfigRuleContext<O>): void;
}

export function defineConfigRule<O extends Record<string, unknown> = Record<string, unknown>>(rule: ConfigRule<O>): ConfigRule<O> {
  return rule;
}

/** Values that are clearly references or placeholders rather than real secrets. */
export function isPlaceholder(v: string): boolean {
  const s = v.trim();
  return (
    s.length < 8 ||
    /^\$\{?[A-Za-z_][\w:.-]*\}?$/.test(s) || // $VAR, ${VAR}, ${env:VAR}, ${input:token}
    /^%[A-Za-z_]\w*%$/.test(s) || // %VAR% (Windows)
    /^<.*>$/.test(s) ||
    /^(your|my|insert|replace|enter|paste|add)[-_ ]/i.test(s) ||
    /(placeholder|changeme|example|xxxx|\*\*\*\*|\.\.\.)/i.test(s) ||
    /^[x*]+$/i.test(s)
  );
}

export const SENSITIVE_KEY = /(api[-_]?key|secret|token|passw(or)?d|pwd|auth|credential|private[-_]?key|access[-_]?key|client[-_]?secret|session|cookie|bearer|dsn|connection[-_]?string)/i;

export const commandBase = (cmd?: string) => (cmd ?? "").split(/[\\/]/).pop()!.toLowerCase().replace(/\.(exe|cmd|bat)$/, "");
