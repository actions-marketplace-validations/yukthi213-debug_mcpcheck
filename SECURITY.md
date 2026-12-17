# Security policy

## Reporting a vulnerability

Please report security problems in mcpcheck itself **privately**, using [GitHub security advisories](../../security/advisories/new), not public issues. You'll get a reply within a week.

## Scope

See [docs/security-model.md](docs/security-model.md) for exactly what mcpcheck protects and what it doesn't.

- mcpcheck starts the stdio command **you** give it and connects to the URL **you** give it. Only point it at servers you'd run anyway.
- `mcpcheck lint` and `mcpcheck config` never call tools.
- `mcpcheck probe` **does** call tools, but only those annotated `readOnlyHint: true`, unless you name others with `--allow`. A server can mislabel a tool, so run probe against test or staging servers, not production data.
- Secret values found in configs or tool results are masked in every report format.
- Header values may contain secrets; use `${ENV_VAR}` so they stay out of shell history and logs. mcpcheck does not print header values.

Ways to bypass a security rule (a secret format or injection phrasing it misses) are welcome as normal issues or PRs, since the patterns are public anyway.
