# Desktop release and software updates

## Current candidate

The consolidated PR #64 contains the initial Skin transfer and feature integration. The consolidated candidate adds screen-only compact spacing and a read-only Software update section in Settings > Backup (since 2026-12-17 on Settings > Updates only). It does not install updates, modify the Electron trust boundary, contact a release service or claim full Skin visual parity. Existing control placement and touch targets remain unchanged.

## Release gates

- Reconcile all feature changes and the final accepted Skin reference. Run exact-head lint, formatting, typecheck, unit, build, security and browser gates.
- Review synthetic before/after screenshots for Library, Designer, Print, Production, Import and Settings on phone, tablet and desktop in both themes. Independently verify print geometry and actual physical output.
- Verify backup export and restoration with inventory, per-unit serials, custom sizes, saved labels, settings and print history; verify rollback on both desktop platforms.
- Merge only an approved release candidate. Use the existing Windows and Mac workflows for test packages; retain commit identity, SHA-256 and signing evidence. Test-only artifacts are not approved distribution packages.
- Preserve current app identity and data paths. For a local Mac installation follow MAC-INSTALL.md. For Windows follow WINDOWS-INSTALL.md subject to the current signing/distribution gate. Do not bypass OS security protections.

## Future secure update service

Automatic installation remains disabled until the owner approves a distribution channel and the following prerequisites are met:

- Publish immutable, versioned, signed desktop packages with an authenticated signed release manifest, supported platform/architecture, artifact digest, release notes and minimum compatible data schema.
- Use OS code signing and appropriate Mac notarization for distribution; do not accept unsigned packages or a digest from an unauthenticated source. Do not buy certificates or services without explicit approval.
- Keep private repository access credentials out of the renderer and packaged app. Use a narrowly scoped release service if authenticated access is required.
- Check for updates only through an allowlisted HTTPS endpoint, reject invalid signatures, wrong platforms, stale or downgrade manifests, and failed downloads. No arbitrary command execution or generic IPC download/install methods.
- Present the actual installed version and verified available release. Require user consent, successful verified data backup, and no active print job before installing. Preserve the previous binary and compatible data backup; provide a tested rollback path.
- Add offline, failed verification, interrupted download, insufficient space, active print job, failed backup, install failure and rollback regression tests before enabling the feature.

No installation, publishing, deployment or extra expenditure is authorized by this implementation plan.
