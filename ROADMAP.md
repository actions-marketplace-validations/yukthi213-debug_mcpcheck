# Roadmap

Ideas where help is very welcome. Comment on (or open) an issue before starting a large one.

## Good first issues

- **`no-todo-in-description`**: flag TODO/FIXME/XXX left in descriptions.
- **`enum-has-descriptions`**: suggest describing what each enum value means when values are cryptic codes.
- **`boolean-param-naming`**: flag boolean parameters whose name doesn't read as yes/no (`mode: boolean`).
- **`no-duplicate-descriptions`**: two tools with identical descriptions confuse models.
- **More secret formats** for `no-secrets` (Azure, GCP service accounts, Twilio, Hugging Face, …), each with tests.
- **More languages for injection phrases** in `no-prompt-injection` (e.g. Hindi, Spanish, Chinese).

## Done in 0.2.0

- ~~Runtime testing~~ → `mcpcheck probe`
- ~~Client config scanning~~ → `mcpcheck config`
- ~~SARIF output~~ → `-f sarif`

## Done in 0.3.0

- ~~Runtime sandboxing~~ → minimal env, process-tree cleanup, `--sandbox docker`
- ~~Auth testing~~ → 9 `probe-auth-*` checks
- ~~Measured false positives/negatives~~ → `docs/accuracy.md`
- ~~Performance on large servers~~ → `docs/performance.md`

## Bigger items

- **Raise held-out injection recall (currently 64.7%).** Ideas: an optional `--deep` mode that asks an LLM to classify descriptions; multilingual patterns; decoding base64 and other encodings before matching. Add new held-out cases with every change.
- **Verify `--sandbox docker` end to end** on Linux, macOS and Windows runners with a real daemon.
- **Verify the GitHub Action on real pull requests** (annotations, job summary, SARIF upload).

- **Probe: more attack payloads.** Send path-traversal (`../../etc/passwd`) and SSRF (`http://169.254.169.254/`) values to path and URL parameters of read-only tools and flag servers that act on them.
- **Probe: tool-shadowing check** across several servers configured together (same tool name from two servers).
- **Public benchmark**: scan popular open-source MCP servers and publish the results, with a false-positive review.
- **Config scan: more clients** (JetBrains, Continue, Goose) and Claude Code's `~/.claude.json` project sections.

- **Lint prompts and resources**, not only tools.
- **Output schema checks**: `outputSchema` consistency and structured-content rules.
- **Autofix** (`--fix`) for a JSON snapshot: add missing hints, `items`, types.
- **Config presets**: `"extends": "mcpcheck:strict"` / `"mcpcheck:security"`.
- **Inline suppressions** via a `x-mcpcheck-ignore` field in the tool definition.
- **Client compatibility matrix**: rules tagged with which clients they affect.
- **Python port** or a thin `pip install` wrapper.

## Not planned

- Calling tools or testing their behaviour. That's what evals are for, and it needs credentials and side effects mcpcheck shouldn't have.
