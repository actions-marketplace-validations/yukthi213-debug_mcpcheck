import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Config, Rule } from "./types.js";

export { lint } from "./engine.js";

/**
 * Version of the plugin API (the Rule / ConfigRule shapes and their context objects).
 * Bumped only on breaking changes; plugins may declare `apiVersion` to fail fast on a mismatch.
 */
export const PLUGIN_API_VERSION = 1;

export const CONFIG_FILES = ["mcpcheck.config.json", ".mcpcheckrc.json", ".mcpcheckrc"];

export interface LoadedConfig extends Config {
  /** Absolute path of the file the config came from, if any. */
  path?: string;
  plugins?: string[];
}

export async function loadConfig(explicitPath?: string, cwd = process.cwd()): Promise<LoadedConfig> {
  const path = explicitPath ? resolve(cwd, explicitPath) : CONFIG_FILES.map((f) => resolve(cwd, f)).find((f) => existsSync(f));
  if (!path) return {};
  let parsed: LoadedConfig;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch (e) {
    throw new Error(`Could not read config ${path}: ${(e as Error).message}`);
  }
  return { ...parsed, path };
}

/** Load extra rules from plugin modules. Each module default-exports a Rule or an array of Rules (or exports `rules`). */
export async function loadPlugins(config: LoadedConfig): Promise<Rule<any>[]> {
  const out: Rule<any>[] = [];
  for (const spec of config.plugins ?? []) {
    const base = config.path ? dirname(config.path) : process.cwd();
    const target = spec.startsWith(".") || isAbsolute(spec) ? pathToFileURL(resolve(base, spec)).href : spec;
    const mod = await import(target);
    const exported = mod.rules ?? mod.default;
    const list = Array.isArray(exported) ? exported : [exported];
    for (const r of list) {
      if (!r || typeof r.id !== "string" || typeof r.check !== "function") throw new Error(`Plugin ${spec} exported something that is not a rule`);
      if (r.apiVersion !== undefined && r.apiVersion !== PLUGIN_API_VERSION) {
        throw new Error(`Plugin rule "${r.id}" targets plugin API v${r.apiVersion}, but this mcpcheck supports v${PLUGIN_API_VERSION}`);
      }
      out.push(r);
    }
  }
  return out;
}
