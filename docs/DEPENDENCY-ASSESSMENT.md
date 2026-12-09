# Dependency assessment: desktop app

Scope: the runtime and build dependencies in `package.json` (roadmap task ST-07). Assessed on 2026-12-09.

## Checked in this work

- Desktop security settings are checked by `tests/electronSecurity.test.js` and by `scripts/check-electron-security.mjs` in CI. They cover window isolation, sandboxed print windows, the sender check on every IPC handler, the API the preload exposes, and navigation rules.
- Saved data is written through a temporary file and a backup copy (`electron/fileStore.cjs`). Tests cover a failed write, a damaged save file and a missing save file.

## Not checked here (no network access in this environment)

- **Advisories (`npm audit`).** Runs in CI as a report-only step. Read its output before each release. It does not fail the build yet.
- **Electron support status.** The project pins `electron` to `^31.7.7`. Confirm that this major version is still in Electron's supported list before packaging a release.

## Concerns to act on

- **`xlsx` 0.18.5** (inventory import and export). Advisories have been published for 0.18.x releases, including prototype pollution (CVE-2023-30533). Check the `npm audit` output, then decide whether to upgrade or restrict what gets imported. Do this as its own change, with import tests.
- **Electron upgrade.** Upgrading is a separate, isolated change with its own compatibility tests (ST-07). It is not part of this work.
- **Main window sandbox is off** (`sandbox: false` in `electron/ipcGuards.cjs`). It is off so that behaviour stays the same. The preload uses only `contextBridge` and `ipcRenderer`, so turning the sandbox on is a candidate for the Electron upgrade.
- **Build and test tools** (`vitest`, `@playwright/test`, `electron-builder`) are development dependencies. They are not shipped inside the app.
