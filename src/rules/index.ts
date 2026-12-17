/**
 * The rule registry. To add a rule: create src/rules/<id>.ts, import it here, add tests/rules/<id>.test.ts.
 * `npm run new-rule -- <id>` does all three for you. Keep this list alphabetical.
 */
import type { Rule } from "../types.js";
import annotationConflict from "./annotation-conflict.js";
import arrayItemsDefined from "./array-items-defined.js";
import codeExecutionTool from "./code-execution-tool.js";
import confusableToolNames from "./confusable-tool-names.js";
import contextBudget from "./context-budget.js";
import descriptionNotJustName from "./description-not-just-name.js";
import destructiveToolAnnotated from "./destructive-tool-annotated.js";
import inputSchemaObject from "./input-schema-object.js";
import maxTools from "./max-tools.js";
import noHiddenCharacters from "./no-hidden-characters.js";
import noPromptInjection from "./no-prompt-injection.js";
import noRootCombinators from "./no-root-combinators.js";
import noSecrets from "./no-secrets.js";
import openWorldToolAnnotated from "./open-world-tool-annotated.js";
import paramDescriptionRequired from "./param-description-required.js";
import propertyTypeRequired from "./property-type-required.js";
import readOnlyToolAnnotated from "./read-only-tool-annotated.js";
import requiredPropertiesExist from "./required-properties-exist.js";
import stringLengthBounded from "./string-length-bounded.js";
import toolDescriptionLength from "./tool-description-length.js";
import toolDescriptionRequired from "./tool-description-required.js";
import toolNameFormat from "./tool-name-format.js";
import toolNameUnique from "./tool-name-unique.js";
import unrestrictedPathOrUrlParam from "./unrestricted-path-or-url-param.js";

export const rules: Rule<any>[] = [
  annotationConflict,
  arrayItemsDefined,
  codeExecutionTool,
  confusableToolNames,
  contextBudget,
  descriptionNotJustName,
  destructiveToolAnnotated,
  inputSchemaObject,
  maxTools,
  noHiddenCharacters,
  noPromptInjection,
  noRootCombinators,
  noSecrets,
  openWorldToolAnnotated,
  paramDescriptionRequired,
  propertyTypeRequired,
  readOnlyToolAnnotated,
  requiredPropertiesExist,
  stringLengthBounded,
  toolDescriptionLength,
  toolDescriptionRequired,
  toolNameFormat,
  toolNameUnique,
  unrestrictedPathOrUrlParam,
];

export const ruleMap = new Map(rules.map((r) => [r.id, r]));
