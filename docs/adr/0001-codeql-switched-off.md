# 0001 — CodeQL switched off

Status: accepted

App ADRs in `docs/adr/` are numbered from 0001. A bare ADR number in kit code or comments (for example ADR 0088) refers to a kit ADR in the template, not to this directory.

## Context

app-starter is a private GitHub repository without GitHub Advanced Security (GHAS); the repository API returns `security_and_analysis: null`.

The kit ships a CodeQL workflow (`.github/workflows/codeql.yml`). It runs on pull requests, on pushes to `main` and weekly, analyzes `javascript-typescript` and `actions` with the `security-extended` queries, and uploads the results to code scanning (`security-events: write`). Uploading code scanning results from a private repository requires GHAS, so both jobs fail on every run: on `main` (582bd39) and on PR #1. A check that always fails gives no signal and teaches everyone to ignore red.

The workflow's own header anticipates this: "Free for public repos; a private app needs GitHub Advanced Security or switches this workflow off (ADR per app)." This is that ADR.

CodeQL is not a required status check in `.github/ruleset.json`.

## Decision

The owner switches off CodeQL in this app by removing `.github/workflows/codeql.yml`. Nothing replaces it.

## Alternatives

- **Enable GHAS for this repository.** Keeps static analysis and code scanning; not chosen by the owner.
- **Make the repository public.** CodeQL with upload is free there; not chosen by the owner.
- **Keep the workflow and accept the red runs.** Uses CI minutes and normalizes failing checks; rejected.

## Consequences

- Removing the workflow changes no merge gate: CodeQL was not a required check.
- What still covers part of this ground: the `osv-scanner` workflow (known vulnerabilities in dependencies), the `secrets` check, `lint` and `typecheck`, and the guard hook (`.claude/hooks/guard.mjs`) for agent mistakes.
- **Static security analysis of the app's own code and workflows (CodeQL's ground) is no longer covered.** Injection, unsafe data flow and risky workflow patterns are now caught only by the rules in `AGENTS.md`, the reviewer and the owner's review.
- Because `.github/**` is an owner path, the PR that removes the workflow goes to the owner.
- A starter refresh from the template must not bring `codeql.yml` back while this ADR stands.
- Reversal: if the repository becomes public or gets GHAS, restore `codeql.yml` from the kit template in a new ADR that supersedes this one.
