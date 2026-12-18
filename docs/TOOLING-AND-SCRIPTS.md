# Tooling, Scripts, and Local Setup (Sticker Studio)

The repository ships with the tooling needed to keep the app safe to change: ESLint, Prettier, Husky, TypeScript checking, a coverage floor and a consolidated CI pipeline. See [docs/DEVELOPMENT-WORKFLOW.md](DEVELOPMENT-WORKFLOW.md) for the Babin Universal Development Workflow policy.

## Commands

| Command                             | What it does                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                      | ESLint over the whole repository (warnings are reported but do not fail).                                           |
| `npm run lint:fix`                  | ESLint with `--fix`, for the problems that can be fixed automatically.                                              |
| `npm run lint:ci`                   | ESLint with `--max-warnings=0`. This is what CI runs.                                                               |
| `npm run format`                    | Rewrites every file with Prettier.                                                                                  |
| `npm run format:check`              | Checks formatting without writing. This is what CI runs.                                                            |
| `npm run typecheck`                 | `tsc --noEmit` over the JavaScript sources, using the strict `tsconfig.json`.                                       |
| `npm test`                          | The Vitest unit suite.                                                                                              |
| `npm run test:coverage`             | The unit suite with a coverage report and the configured thresholds.                                                |
| `npm run check:bundle`              | Fails when a built chunk grows past the size budget (1500 kB per file).                                             |
| `npm run check:security`            | Checks the Electron main and preload sources against the desktop security rules.                                    |
| `npm run check:electron-close-save` | Verifies Electron quits cleanly while flushing in-flight saves.                                                     |
| `npm run verify`                    | Consolidated local verification command (lint, format, typecheck, unit tests, build, bundle, security, close-save). |
| `npm run test:e2e`                  | The Playwright browser tests (needs `npx playwright install chromium` first).                                       |

## The pre-commit hook

Husky runs `npx lint-staged` before every commit. It formats and lints the files that are staged, re-stages whatever it rewrote, and blocks the commit when ESLint reports an error.

The formatting and linting run through `scripts/lint-staged.mjs`, which drives Prettier and ESLint through their Node APIs and reads the file list from the git index. This is deliberate: lint-staged normally runs commands through `cmd.exe` on Windows, and the `.CMD` shims in `node_modules/.bin` mangle quoted arguments badly enough that the hook could hang without ever starting the formatter.

To run the same checks by hand on the staged files:

```bash
node scripts/lint-staged.mjs
```

## Configuration

| File                 | Purpose                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `eslint.config.js`   | Flat ESLint config: React, React Hooks and JSX accessibility rules.                                              |
| `prettier.config.js` | Formatting rules. Double quotes, 120 column width, LF line endings.                                              |
| `.prettierignore`    | Paths Prettier skips (build output, coverage, Husky internals).                                                  |
| `tsconfig.json`      | TypeScript checking. `allowJs` with `checkJs` off, so the JavaScript sources are checked without rewriting them. |
| `.husky/pre-commit`  | The hook itself.                                                                                                 |

ESLint is pinned to 9 because `eslint-plugin-jsx-a11y` and `eslint-plugin-react` do not declare support for ESLint 10 yet. `npm ci` therefore resolves without `--legacy-peer-deps`.

## What CI runs

`.github/workflows/ci.yml` runs on pushes to `main` and manual `workflow_dispatch` as a single consolidated standard CI job (`verify`) on Node 22, on the primary Mac `Babins-Mac-mini` (label `sticker-standard-ci`). A newer push to the same branch cancels the superseded run. Steps:

- Skips application checks on documentation-only commits while still reporting a valid check result.
- Runs Prettier, ESLint (`--max-warnings=0`), TypeScript typecheck, Electron security check, and `npm audit --audit-level=high`.
- Runs `npm run test:coverage` once (generating unit test results and coverage in a single pass).
- Builds the production bundle and verifies the bundle size budget.
- Runs selective Playwright browser tests for affected areas (or full suite when `full_browser` is requested via `workflow_dispatch`).

Coverage floors are set in `vite.config.js`: 50% for statements, functions and lines, and 40% for branches.

The macOS and Windows packaging and release workflows are manual (`workflow_dispatch`) and live in `build-mac-app.yml`, `build-windows-app.yml`, and `release-desktop.yml`.
