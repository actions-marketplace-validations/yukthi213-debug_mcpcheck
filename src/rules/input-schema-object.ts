import { defineRule } from "./util.js";

export default defineRule({
  id: "input-schema-object",
  category: "correctness",
  defaultSeverity: "error",
  description: 'inputSchema must exist and be a JSON Schema with type "object".',
  rationale: 'The MCP spec requires tool input schemas to be objects. Clients and LLM APIs reject tools whose inputSchema is missing or not type "object".',
  examples: { bad: '{ "name": "ping" }', good: '{ "name": "ping", "inputSchema": { "type": "object", "properties": {} } }' },
  check({ snapshot, report }) {
    for (const t of snapshot.tools) {
      const s = t.inputSchema;
      if (!s || typeof s !== "object") {
        report({ tool: t.name, path: "inputSchema", message: "Missing inputSchema." });
      } else if (s.type !== "object") {
        report({ tool: t.name, path: "inputSchema.type", message: `inputSchema.type is ${JSON.stringify(s.type)}; it must be "object".` });
      }
    }
  },
});
