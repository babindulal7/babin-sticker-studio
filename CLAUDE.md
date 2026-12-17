# Claude Instructions — Babin Sticker Studio

Read [docs/DEVELOPMENT-WORKFLOW.md](docs/DEVELOPMENT-WORKFLOW.md) before making any changes. Follow **Local First → Main → Verify → Fix → Verify Again**.

## Consolidated Local Verification

```bash
npm run verify
```

See [AGENTS.md](AGENTS.md) and [docs/TOOLING-AND-SCRIPTS.md](docs/TOOLING-AND-SCRIPTS.md) for repository safeguards and script details.

## Minimal CI policy

- Local first: run `npm run verify` before pushing to `main`; no routine PRs for CI.
- Pushes to `main` run one Standard CI job on `Babins-Mac-mini` (label `sticker-standard-ci`). Windows, full macOS and installer/release workflows are manual (`workflow_dispatch`) only: `BABIN-MAC-FULL-CI` and `BABIN-WIN-STICKER`.
- Do not register new runners. Cancel only obsolete runs.
