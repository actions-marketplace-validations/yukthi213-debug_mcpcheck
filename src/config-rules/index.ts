/** Registry of config-scan rules (alphabetical). `npm run new-rule -- --config <id>` scaffolds a new one. */
import type { ConfigRule } from "./util.js";
import configDockerHardening from "./config-docker-hardening.js";
import configHttpsOnly from "./config-https-only.js";
import configNoBlanketAutoApprove from "./config-no-blanket-auto-approve.js";
import configNoBroadFilesystem from "./config-no-broad-filesystem.js";
import configNoPlaintextSecrets from "./config-no-plaintext-secrets.js";
import configNoRemoteScript from "./config-no-remote-script.js";
import configNoShellWrapper from "./config-no-shell-wrapper.js";
import configPinPackages from "./config-pin-packages.js";

export const configRules: ConfigRule<any>[] = [
  configDockerHardening,
  configHttpsOnly,
  configNoBlanketAutoApprove,
  configNoBroadFilesystem,
  configNoPlaintextSecrets,
  configNoRemoteScript,
  configNoShellWrapper,
  configPinPackages,
];

export const configRuleMap = new Map(configRules.map((r) => [r.id, r]));
