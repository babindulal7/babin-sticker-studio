# In-App Desktop Updates (GitHub Releases)

## Approved Architecture

- **Source repository**: `babindulal7/babin-sticker-studio` remains **private**.
- **Update hosting**: **GitHub Releases** on a separate public releases-only repository (`babindulal7/babin-sticker-studio-releases`), with **no Cloudflare** and **no additional subscriptions**.
- **Supported targets**: Windows (`x64`, NSIS + `latest.yml`) and macOS (`arm64`, DMG + ZIP + `latest-mac.yml`).
- **Secret-free clients**: No GitHub tokens or credentials are embedded in the application or preload bridge.

## Safety & Data Preservation

1. **Narrow IPC & Preload**: `electron/preload.cjs` exposes only `window.desktopUpdate` with allowlisted channels (`update:getState`, `update:check`, `update:download`, `update:install`, `update:setPreferences`) and a single allowlisted state event (`update:state`). All main-process handlers verify `isTrustedSender` first.
2. **SemVer & Anti-Downgrade**: `electron/updateGuards.cjs` enforces stable-only updates by default and blocks downgrades or invalid SemVer candidates.
3. **User-Controlled Installation**: `autoInstallOnAppQuit` is disabled. Updates never force-quit the app.
4. **Pre-Update Backup & Safety Gates**:
   - Installation is blocked while printing/PDF export is active, backup/restore is busy, or unsaved/error state exists.
   - Before `quitAndInstall()`, `electron/updater.cjs` flushes pending writes (`saveChain`) and writes + SHA-256 verifies a pre-update snapshot of `app-storage.json` under `<userData>/pre-update-backups/`.
   - If backup creation or verification fails, installation is cancelled.
   - On startup, if `app-storage.json` is missing or corrupted while a valid pre-update backup exists, it is automatically recovered.

## Signing & Distribution Gate

- Routine CI and `npm run desktop:win` / `npm run desktop:mac:dmg` use `--publish=never` and `publish: null`.
- `.github/workflows/release-desktop.yml` is manual-only (`workflow_dispatch`) and refuses to publish unless `publish_approved=true` **and** valid Windows Authenticode / macOS Developer ID + notarization signatures are verified.
- **First-time install**: Once the first signed update-enabled build is installed, subsequent approved releases can be delivered in-app via Settings → Updates.
