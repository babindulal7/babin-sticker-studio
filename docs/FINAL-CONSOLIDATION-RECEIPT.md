# Final consolidation candidate — 13 December 2026

Status: isolated verification candidate; not a release, not approved for merging.

## Source heads reviewed

| PR | Source head | Reconciliation |
| --- | --- | --- |
| 71 | e0e9b0388efb241557089b607317966c1e809bfa | CI #278 all six passed. Reviewed runner routing, fail-closed checkout repair and isolated desktop smoke. Adapted workflow while retaining Skin screenshot capture. |
| 64 | d7cdc7a9e1b6d5b6e6d62e538c12faba39a170e2 | Base. CI #288 five gates passed; browser job failed 166 responsive cases, 274 passed. Do not weaken responsive assertions. |
| 72 | 83e3707e0e2ac0f1c4d90c0e589e201f2c2461c5 | Ported compatible review repairs and tests; reconciled Library sorting, row custom sizes and preview-only safeguards with existing serial and reusable preset UI. Combined behavior remains unverified. |
| 70 | adf40429c52673a332283b7d9be8605f24786653 | Applied all five changed files/hunks to candidate. Preserve label identity and history. |
| 69 | 3c5f873c326bb12cd9e310a9dcf7e26332e68eb2 | Applied all six changed files/hunks to candidate. Preview only. |
| 67 | d0d8335d454232cebe4945807f32fa886530154e | Existing QR fallback and scan matrix inspected in #64; longer timeout retained. Physical scanner proof pending. |
| 65 | 8f984d567bc36433a232ffdaf7cc88a45896f97c | Software update section, compact screen styles and browser test present; no auto-install. Stacked branch conflict; do not close until behavioral parity. |
| 66 | 6e649b6893551953fab7071548cdca1ff635d0bc | Compact shell source/test reviewed against canonical Skin tokens; exact visual parity pending. |
| 63 | db2558e0e46106ab0996d297dc270d78e0f230b2 | Initial shell transfer superseded in candidate by broader tokens; verify screenshots and accessibility. |
| 59 | 2baf5f67404164df3d98299171bb08637e68a5c2 | Existing serial/SKU implementation retained; ported InlineField onBlur and serial browser fixture updates. Other source browser selector changes still require parity audit. |
| 58 | a12f80b2e38191583baa1bbf991b98345a5d2752 | Existing saved manual labels retained; added source browser tests. |
| 57 | 6e379283093664e0aae819426d9c53594bde9374 | Existing manual labels retained; #58 includes #57 browser tests. |

## Release gates and blockers

- Exact-head Windows CI on this isolated candidate, preserving all six checks and screenshot evidence. Run the full responsive suite; diagnose the real clipping, coverage and unreachable primary actions in the prior run, rather than skipping cases. Verify printing plans, PDF dimensions and native isolated Electron acceptance.
- Independently review combined changes, including source test parity, backup failure behavior, Rental OS identity authority, queue edits and warning-only duplicate printing. Custom geometry remains preview-only; do not enable unverified print/cut output.
- Mac self-hosted runner probe is still queued; existing Mac package workflow uses a hosted runner. Do not dispatch it under the no-spending restriction. Confirm a dedicated compatible Mac runner and isolated test-only package workflow first. Mac signing/notarization and physical printer/scanner acceptance remain release gates.
- Close original PRs only when their unique changes and tests are verified in the combined candidate. PR #64 and #71 remain unchanged; no main merge, deployment, installation, real printing, live data changes, or extra spend.
