# In-App Desktop Updates (GitHub Releases)

## Approved Architecture

- **Source repository**: `babindulal7/babin-sticker-studio` remains **private**.
- **Proposed update hosting**: **GitHub Releases** on a separate public releases-only repository (`babindulal7/babin-sticker-studio-releases`), with **no Cloudflare** and **no additional subscriptions**. Creating the public repository and distributing assets still require approval.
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
   - Unapproved native builds leave startup recovery to the existing file store. Pre-update snapshot restoration is exercised only in isolated mocks until an authenticated recovery journal, integrity verification and startup ordering are independently verified.

## Signing & Distribution Gate

- Routine CI and `npm run desktop:win` / `npm run desktop:mac:dmg` use `--publish=never` and `publish: null`.
- Packaged updates remain disabled by the compiled policy. Test environment variables cannot enable them.
- `.github/workflows/release-desktop.yml` is a manual, candidate-only workflow with read-only repository permissions. It rejects `publish_approved=true`. There is no publishing job.
- Both candidate jobs check out the exact dispatched main SHA, require the input version to match the tracked package and lockfile, check the generated metadata version, and record artifact names, byte counts and SHA-256/SHA-512 hashes in `candidate-evidence.json`. This is unsigned evidence, not an authenticated update manifest.
- If metadata is absent (including when the packaging tool suppresses it under `publish: null`), the candidate workflow fails closed. Do not enable publishing to resolve this.
- The signed manifest verifier checks SHA-256 and SHA-512; the pre-download metadata verifier requires one exact artifact, its version, size and SHA-512 digest. Candidate evidence records both digests but is not signed.
- Native update delivery remains disabled, including environment-configured native development feeds. Only explicitly injected, unpackaged mock transports can exercise the simulated update flow. Startup checks default to opt-in.
- Production activation still requires binding the trusted signed manifest to the native transport before staging, approved trust anchors, native publisher checks, exact-head CI and both native update tests. A post-download hash check alone must not be used to approve macOS native staging. Windows Authenticode and macOS Developer ID/notarization remain mandatory release gates.
- **First-time install**: Once the first signed update-enabled build is installed, subsequent approved releases can be delivered in-app via Settings → Updates.
