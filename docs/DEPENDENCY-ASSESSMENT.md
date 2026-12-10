# Dependency assessment: desktop app

Scope: runtime and build dependencies in `package.json` (roadmap task ST-07).

Source: `npm audit --audit-level=high` from CI run 48262894442 (commit 8f8e5cd, 2026-12-09). The run had network access, so the advisory list is current for that date. The lockfile was checked to see which packages ship with the app.

## Result

31 advisories: 2 critical, 19 high, 9 moderate, 1 low. Most affect build tooling only. Two packages affect what the app itself ships:

| Package    | Version | Ships with the app                                 | Advisories                                                                                                                                          | Status                                                      |
| ---------- | ------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `electron` | 31.7.7  | Yes. The Electron runtime is packed into the app.  | 13, all rated high. Examples: ASAR integrity bypass, HTTP response header injection, unquoted executable path in `setLoginItemSettings` on Windows. | Upgrade needed. A separate change with compatibility tests. |
| `xlsx`     | 0.18.5  | Yes. Used by the inventory import and export code. | Prototype pollution (GHSA-4r6h-8v6p-xvw6) and ReDoS (GHSA-5pgg-2g8v-p4x9), both high. npm reports no fix.                                           | Owner decision (see below).                                 |

The packaged Windows installer and the Mac app both include the Electron runtime. Do not give the Windows installer to staff until the Electron upgrade is done, or the owner accepts these advisories in writing.

## Build tooling only

These do not run inside the app. They run on the machine that builds it:

- `tar` (critical) and `cross-spawn` (critical): reached through `electron-builder`.
- The `electron-builder` chain: `app-builder-lib`, `builder-util-runtime`, `dmg-builder`, `electron-publish`, `electron-builder-squirrel-windows`, `builder-util`.
- `vite`, `esbuild`, `brace-expansion`, `minimatch`, `glob`, `js-yaml`, `form-data`, `extract-zip`, `@xmldom/xmldom`, and others.

`npm audit fix --force` would install `electron-builder` 26.x, which npm reports as a breaking change. Upgrade it as its own change.

## What ships in the app

`dependencies` in `package.json` includes `vite` and `@vitejs/plugin-react`. Those are build tools, not runtime code. `electron-builder` packs production dependencies into the app by default, so `vite` is probably inside the app folder even though the app never runs it. Moving both to `devDependencies` would shrink the app and take `vite`'s advisories out of the shipped tree. This needs `npm install --save-dev` with network access, so it was not done here.

## Owner decisions and recommended order

1. **Electron upgrade** to a supported release, tested on Windows and Mac: saving, printing, IPC and the sandbox. The sandbox for the main window is currently off (`sandbox: false` in `electron/ipcGuards.cjs`). Turning it on is part of this upgrade, not a separate task.
2. **`xlsx`**: npm has no fixed release. SheetJS publishes fixed builds from its own download site. Choose one of these: switch to the vendor build, or limit imports to files the owner created and check them before import. Decide before the Windows installer is given to staff.
3. **Move `vite` and `@vitejs/plugin-react` to `devDependencies`** (smaller app, fewer shipped advisories).
4. **`electron-builder` upgrade** (build tooling, breaking change).

## Checked in this work

- Desktop security settings are tested by `tests/electronSecurity.test.js` and checked by `scripts/check-electron-security.mjs` in CI. They cover window isolation, sandboxed print windows, the sender check on every IPC handler, the API the preload exposes, and navigation rules.
- Saved data is written through a temporary file and a backup copy (`electron/fileStore.cjs`). Tests cover a failed write, a damaged save file and a missing save file.
- The `npm audit` step in CI is report-only (`continue-on-error`). It does not fail the build. Read its output before each release.
