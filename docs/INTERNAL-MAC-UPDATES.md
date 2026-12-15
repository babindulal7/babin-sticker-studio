# Internal Mac update path (no paid Apple membership)

## Scope and approval

This is a separate, owner-managed internal path for Babin Rentals Apple Silicon Macs. Source remains in the private repository. It is not Apple Developer ID signing, notarization, a public release, or the native Electron auto-updater. The existing production signing and publication gates remain unchanged. No system-wide Gatekeeper change, quarantine removal, new certificate purchase, new subscription, or credentials embedded in an app.

## IM-01 — Prepare a candidate

From an independently reviewed checkout, on an owner-controlled Apple Silicon Mac with Git, Node 22 and existing GitHub authentication:

```sh
node scripts/internal-mac-prepare.mjs FULL_APPROVED_COMMIT_SHA main
```

For isolated PR #77 acceptance only, use the explicitly approved full SHA and branch:

```sh
node scripts/internal-mac-prepare.mjs FULL_APPROVED_COMMIT_SHA feat/sticker-updater-policy
```

The placeholder must be replaced by the full SHA of the reviewed candidate; do not substitute a moving branch or automatically approve the newest commit. The command clones into a new private temporary workspace, verifies the exact reachable commit, installs locked dependencies, runs the full verification and production dependency audit, builds with publication disabled and requests ad hoc signing. It refuses to record successful local signature evidence if strict code-signature verification fails. No app installation, launch or live data changes occur. The local builder's ad hoc signing configuration must be confirmed by actual Mac acceptance; do not disable system security to make a failed build pass.

## IM-02 — Offline inventory snapshot

The helper `createOfflineStoreSnapshot` copies and verifies the main JSON store and its last-good JSON backup, if present, into a new private directory outside the data folder. It must only be called after the app has saved all changes, completed print/export/restore operations and fully quit. It rejects corrupt stores, symlinks, changed files and destinations inside the source. It never restores or removes source files.

This is a JSON-store snapshot, not a complete Electron profile backup. A separate full application-data backup and application export are mandatory before any real activation. Never use staff data during automated acceptance. The offline confirmation is an operator attestation, not a process-lock proof.

## IM-03 — Controlled activation (not enabled)

Before connecting a launcher to live data, independently verify the prepared candidate's exact commit, local signature, bundle identity, app version and isolated native smoke tests. Implement a versioned install location and atomic current-version selection, with a previous known-good bundle retained. Confirm that all running Sticker Studio processes have exited, all writes are persisted and the complete app-data backup has been verified. The app must not launch against live data during candidate tests. Obtain explicit approval for the first activation on the owner's Mac.

## IM-04 — Rollback and upgrade acceptance (pending)

Use two synthetic versions and isolated userData. Exercise failed candidate preparation, failed launch, interrupted selection, rollback to the previous bundle, repeated launches, and changes saved after an upgrade. Roll back the application separately from data; do not automatically overwrite newer inventory with an older snapshot. If data recovery is needed, require a separate operator decision and preserve the current data first. Prove inventory, SKUs, serials, queue, templates, settings and print history survive.

## Release checklist

- Candidate policy and snapshot tests pass on the existing runners.
- Actual local ad hoc-signed Mac candidate passes strict signature checks and isolated native tests.
- Full application backup, process quiescence, version selection and rollback proven with synthetic data.
- Explicit owner approval before real installation or activation.
- If macOS offers an individual Open Anyway exception for the reviewed application, use only that per-app exception after approval. Do not bypass signature failures or disable Gatekeeper.

Status: IM-01, the IM-02 JSON snapshot helper and the locked atomic selection/rollback record are implemented with synthetic regression tests. The selection record does not install or launch a bundle, authenticate acceptance evidence, or restore application data. The offline profile-copy helper verifies nested file bytes and rejects links or special files; it is not an OS-level metadata-preserving backup. The synthetic rehearsal composes candidate checks, offline confirmation, backup, version selection and an injected launch callback. It does not launch Electron. Local Mac execution, verified platform adapters, OS-level backup and process quiescence, real activation, native rollback rehearsal and live use remain pending. Native public auto-updates remain disabled.
