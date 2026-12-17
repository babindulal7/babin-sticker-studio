# Babin Sticker Studio

Desktop and browser app for printing Babin Rentals equipment labels and stickers.

## Development

Requirements: Node.js 22 and Git. Install with the lockfile and without install scripts:

```sh
npm ci --ignore-scripts
```

Common commands:

| Command                 | Purpose                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run dev`           | Local Vite dev server.                                                                                       |
| `npm run verify`        | Full local gate (lint, format, typecheck, unit tests, build, security checks). Run before pushing to `main`. |
| `npm run test:coverage` | Unit tests with coverage in one pass.                                                                        |
| `npm run desktop:start` | Build and launch the Electron app.                                                                           |

### Workflow and CI

- Follow [docs/DEVELOPMENT-WORKFLOW.md](docs/DEVELOPMENT-WORKFLOW.md): Local First → Main → Verify → Fix → Verify Again.
- Routine work is pushed to `main`. Pushes run one Standard CI job on the primary Mac (`Babins-Mac-mini`, label `sticker-standard-ci`).
- Windows, full macOS and installer workflows are manual only (`workflow_dispatch`): `BABIN-MAC-FULL-CI` for Mac packaging and release checks, and `BABIN-WIN-STICKER` for Windows builds. See [docs/TOOLING-AND-SCRIPTS.md](docs/TOOLING-AND-SCRIPTS.md) for job details.
- Do not open routine pull requests for CI, and do not register new runners.
