# Copilot Instructions — Babin Sticker Studio

Read [docs/DEVELOPMENT-WORKFLOW.md](docs/DEVELOPMENT-WORKFLOW.md) before editing. Follow the **Local First → Main → Verify → Fix → Verify Again** workflow.

Run `npm run verify` locally before pushing coherent batches to `main`. See [AGENTS.md](AGENTS.md) and [docs/TOOLING-AND-SCRIPTS.md](docs/TOOLING-AND-SCRIPTS.md) for safeguards and scripts.

Minimal CI policy: one Standard CI job runs on pushes to `main` on `Babins-Mac-mini` (label `sticker-standard-ci`). Windows, full macOS and release workflows are manual only. Do not open routine pull requests for CI, and do not register new runners.
