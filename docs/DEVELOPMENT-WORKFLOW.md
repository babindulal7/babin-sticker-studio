# Development workflow

The repository ships with the tooling needed to keep the app safe to change: ESLint, Prettier, Husky, TypeScript checking, a coverage floor and a CI pipeline.

## Commands

| Command                  | What it does                                                                     |
| ------------------------ | -------------------------------------------------------------------------------- |
| `npm run lint`           | ESLint over the whole repository (warnings are reported but do not fail).        |
| `npm run lint:fix`       | ESLint with `--fix`, for the problems that can be fixed automatically.           |
| `npm run lint:ci`        | ESLint with `--max-warnings=0`. This is what CI runs.                            |
| `npm run format`         | Rewrites every file with Prettier.                                               |
| `npm run format:check`   | Checks formatting without writing. This is what CI runs.                         |
| `npm run typecheck`      | `tsc --noEmit` over the JavaScript sources, using the strict `tsconfig.json`.    |
| `npm test`               | The Vitest unit suite.                                                           |
| `npm run test:coverage`  | The unit suite with a coverage report and the configured thresholds.             |
| `npm run check:bundle`   | Fails when a built chunk grows past the size budget (1500 kB per file).          |
| `npm run check:security` | Checks the Electron main and preload sources against the desktop security rules. |
| `npm run verify`         | All of the above in one go. Use this before opening a pull request.              |
| `npm run test:e2e`       | The Playwright browser tests (needs `npx playwright install chromium` first).    |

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

`.github/workflows/ci.yml` runs on every pull request to `main` and on every push to `main`:

| Job                    | What it checks                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quality`              | Prettier, ESLint with zero warnings, and the TypeScript check.                                                                                        |
| `node-matrix`          | The unit suite on Node 22 and Node 24.                                                                                                                |
| `test-and-build`       | The unit suite, the production build, the bundle budget, the desktop security check, the repository hygiene check and a report-only dependency audit. |
| `coverage`             | The unit suite with coverage thresholds, and the report as an artifact.                                                                               |
| `browser-acceptance`   | The Playwright tests in Chromium, once per commit, on a Mac runner.                                                                                   |
| `windows-verification` | The unit suite, the Electron smoke test and the Skin screenshots on Windows.                                                                          |

Coverage floors are set in `vite.config.js`: 50% for statements, functions and lines, and 40% for branches. The current suite sits at about 68% lines and 60% branches.

The macOS and Windows packaging workflows are manual (`workflow_dispatch`) and live in `build-mac-app.yml` and `build-windows-app.yml`.
