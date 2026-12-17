# Agent Instructions — Babin Sticker Studio

Read [docs/DEVELOPMENT-WORKFLOW.md](docs/DEVELOPMENT-WORKFLOW.md) before making any changes. All agents working in this repository must follow the **Local First → Main → Verify → Fix → Verify Again** workflow.

## Local Verification

Run the consolidated verification command before committing/pushing to `main`:

```bash
npm run verify
```

For tooling details, scripts, and CI job descriptions, see [docs/TOOLING-AND-SCRIPTS.md](docs/TOOLING-AND-SCRIPTS.md).

## Safeguards

- Preserve QR/barcode correctness, label geometry, print scaling, category icons, logo fallback, library/import/export, duplicate-print warning-only behavior, and print history.
- Never modify real user data during automated tests.
- Keep `npm ci --ignore-scripts` in all GitHub Actions workflows (enforced by `tests/releaseWorkflow.test.js`).

## Minimal CI policy (all agents)

- Ordinary work is local-first: run `npm run verify` before pushing to `main`. Do not open routine pull requests for CI.
- Pushes to `main` run one Standard CI job on `Babins-Mac-mini` (label `sticker-standard-ci`): format, lint, typecheck, unit tests with coverage (single pass), security audit, build and affected browser acceptance.
- Do not trigger Windows, full macOS, installer or release workflows on ordinary `main` pushes. Use `workflow_dispatch` for targeted checks, and `BABIN-MAC-FULL-CI` / `BABIN-WIN-STICKER` only for release verification.
- Cancel only obsolete runs. Do not register new runners.
