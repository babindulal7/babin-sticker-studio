# Combined release candidate — not approved for production

Combines #29 (a5c9cdd, 670 unit and 12 Chromium tests passed) with #25 (ebe1429, desktop persistence safety CI passed). The only overlapping source file is SettingsModal.jsx: preserve placement guide backup and all asynchronous snapshot/rollback changes. Both exact parent histories are retained. No merge to main, deployment, or remote database change.

Re-run complete CI on the combined head. Independent reviewer must check the final exact SHA and re-run the ST-07 isolated desktop checklist; physical printer/cutter/scanner and paired Rental OS #574 acceptance remain outstanding. All old acceptance requirements transfer to the combined head. Layout library remains draft-only; real custom print/export, resizing, actual code rendering, product-wide placement inheritance, backup size and queue copy-count policy remain open. Explicit separate draft-library JSON backup remains available. Do not infer packaged desktop behavior from browser or unit tests.

If combined CI passes, #25 may be closed as superseded, not merged or physically accepted. Keep its branch and review history. Do not merge overlapping PRs independently.
