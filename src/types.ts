/** JSON Schema as it appears in MCP tool definitions. Kept loose on purpose: servers send all sorts. */
export type JsonSchema = {
  type?: string | string[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema | JsonSchema[];
  enum?: unknown[];
  const?: unknown;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  allOf?: JsonSchema[];
  $ref?: string;
  default?: unknown;
  examples?: unknown[];
  maxLength?: number;
  pattern?: string;
  format?: string;
  [key: string]: unknown;
};

export interface ToolAnnotations {
  title?: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
  [key: string]: unknown;
}

export interface ToolDefinition {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: JsonSchema;
  outputSchema?: JsonSchema;
  annotations?: ToolAnnotations;
  [key: string]: unknown;
}

/** Everything mcpcheck knows about a server. Saved to disk by `mcpcheck snapshot`. */
export interface ServerSnapshot {
  server?: { name?: string; version?: string };
  instructions?: string;
  tools: ToolDefinition[];
}

export type Severity = "error" | "warn" | "info";
export type SeveritySetting = Severity | "off";
export type Category = "correctness" | "compatibility" | "quality" | "security" | "performance";

export interface Finding {
  ruleId: string;
  severity: Severity;
  message: string;
  /** Tool the finding is about; absent for server-level findings. */
  tool?: string;
  /** JSON-pointer-like path inside the tool, e.g. "inputSchema.properties.date". */
  path?: string;
  /** File the finding is about (config scans, SARIF). */
  file?: string;
  /** 1-based line in `file`, when known. */
  line?: number;
}

export interface RuleContext<Options = Record<string, unknown>> {
  snapshot: ServerSnapshot;
  options: Options;
  report(finding: { message: string; tool?: string; path?: string }): void;
}

export interface Rule<Options = Record<string, unknown>> {
  /** kebab-case, unique. Also the file name in src/rules/. */
  id: string;
  category: Category;
  /** "off" makes a rule opt-in. */
  defaultSeverity: SeveritySetting;
  /** One line, shown in `mcpcheck rules` and the docs table. */
  description: string;
  /** Why this matters. Shown in docs. */
  rationale: string;
  /** Default options; users override them in config. */
  defaultOptions?: Options;
  examples?: { bad: string; good: string };
  check(ctx: RuleContext<Options>): void;
}

/** Metadata shared by lint rules, probe checks and config rules (docs, SARIF, config validation). */
export type CheckMeta = Omit<Rule<any>, "check">;

export type RuleSetting = SeveritySetting | [SeveritySetting, Record<string, unknown>];

export interface Config {
  rules?: Record<string, RuleSetting>;
  /** Tool names (or globs with *) to skip entirely. */
  ignoreTools?: string[];
}

export interface LintResult {
  findings: Finding[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
  toolCount: number;
  server?: ServerSnapshot["server"];
}
