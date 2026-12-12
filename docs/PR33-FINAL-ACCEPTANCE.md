# PR #33 final acceptance record

## Verified baseline

- Reviewed head `0d72108b8b36f2a65cbbb4bca0c00f54bc3b21e2`, CI run [48411765263](https://github.com/babindulal7/babin-sticker-studio/actions/runs/48411765263).
- Both CI jobs successful: 717 unit tests (62 files), 28 Chromium browser tests, production build, Electron security and repository hygiene checks.
- Main was `16688074724aa403b3f1b67593c37a8ea615640a`; draft PR conflict-free at review.
- This is a baseline receipt, not evidence for later commits. New regression must pass at the final head.
- Browser tests simulate desktop print dispatch, not a physical print driver.

## Acceptance matrix

| Workflow                                                             | Evidence / boundary                                                                   |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Library filters, saved sizes, bulk quantities, safe metadata editing | CI; synthetic inventory                                                               |
| Multi-size and local repeat printing                                 | CI; simulated printer, confirmed history, repeat warning                              |
| Selective rows/labels/page                                           | CI; new cross-workflow dispatch/confirmation/reload regression added                  |
| Legacy import                                                        | CI; synthetic JSON, add-only and exact dimensions; real old export not verified       |
| Preview fit, zoom, pan and keyboard                                  | CI; Chromium viewport tests, not physical devices                                     |
| Smart 7-step                                                         | CI; explicit size review, supported presets only                                      |
| A3, A4, Letter, thermal stock                                        | CI for geometry, stock, calibration and A3 preview; real device capability unverified |
| Production layout, placement, draft and verification                 | CI; read-only custom proof, no production custom print permission                     |
| Native Mac / Windows installers and native PDF                       | Pending exact-head native packaging and manual acceptance                             |
| Actual printer, cutter and label scanning                            | Pending bench acceptance                                                              |

## Release blockers and decisions

The report-only npm audit at the verified baseline reported **31 vulnerabilities (1 low, 9 moderate, 19 high, 2 critical)**. Findings include Electron, packaging tooling, Vite and SheetJS; severity is not proof that each finding is exploitable in this app. Review production reachability, update dependencies and lockfile in an isolated security PR, and rerun build, tests and packaging. Do not run indiscriminate forced upgrades. A green functional CI is not a security sign-off. No release or installation approved by this receipt.

The prior archive source could not be reopened in the migration turn. Real br_items/br_queue compatibility, legacy 35 x 18 and 60 x 22 presets, stock and QR readability require actual evidence; do not silently change existing preset IDs or enable custom production output.

## Native bench checklist (synthetic data; back up real data first)

1. On Mac and Windows separately, check exact approved candidate commit and Node 22.12+; npm ci, npm test, npm run build, node scripts/check-electron-security.mjs, npm run test:e2e. No real inventory changes.
2. Build the native package locally, without replacing installed application or bypassing signing checks. Record OS, architecture, exact commit, test outcomes and artifact SHA-256. Do not publish or install until separately approved.
3. In isolated test profile, add one known SKU in two sizes, with different quantities. Print selected row on A4 scrap; confirm only the physically produced labels. Print the other row. Cancel one dialog and verify no confirmed print. Restart and verify unchanged queue and both history events. Repeat only after warning.
4. Epson L3210: A4, actual size 100%, no fit/shrink. Measure sample label width and height and calibration rulers. Verify printed QR/barcode using real scanner. Confirm black/white and colour output.
5. Thermal: load measured stock, choose exact media width/length and test one compatible label. Confirm incompatible stock is blocked, with no print sent. Test multiple sizes using separately matched stock.
6. Cutter: scrap A4 vinyl, print registration marks and compare cut file to exact job/page IDs. Verify all marks and offsets; use physical cutter only after safe stock setup. A3 requires a compatible A3 printer/cutter; mark N/A if unavailable, never scale to A4.
7. Desktop PDF: save a print-ready PDF, check page boxes and label count/size; no print confirmation must be created by exporting. Confirm failed/cancelled native printing does not mark printed.
8. Record pass/fail, measured dimensions, observed code, photos of test output (no personal/customer information), driver settings and any defect. Keep original backup and test output separate from live inventory.

No merge, deployment, paid runner dispatch, real migration or physical device action performed by this review.

## Combined candidate

Functional head 637a319cbbaac07ff507340724c8f64d1db28b05 passed 717 unit and 29 browser tests (run 48412576843). Dependency head 96de59af2519a29210944f78b56f38f564650a0c passed 690 unit and 18 browser tests (run 48413879655). Audit reduced from 31 to 12 findings (zero critical, one high, eleven moderate). Exact dependency blobs now included for combined CI. Remaining builder-tool advisories require compatible upstream releases or separately tested mitigation. See https://github.com/electron-userland/electron-builder/issues/10683. No forced incompatible overrides or scanner suppression. Native packaging and physical acceptance remain pending. Neither PR is release-approved.

## Follow-up native readiness

Combined CI at 3a2c86ff7d7818ff8250227f65a1a511f637644c, run [48414372664](https://github.com/babindulal7/babin-sticker-studio/actions/runs/48414372664): 717 unit and 29 browser tests, build/security/hygiene passed. Dependency audit remains 12 (1 high, 11 moderate). As of December 10, 2026, upstream https://github.com/electron-userland/electron-builder/issues/10683 identifies unresolved tar 8 and minimatch 11 compatibility. Stable 26.18.0 remains the resolved candidate. No forced incompatible overrides or audit suppression.

Electron main window minimum reduced to 640 × 480, default 1440 × 900 and light-grey startup background. A3 direct PDF regression renders real Chromium PDF via test bridge, validates dimensions and download checksum, verifies no print or confirmation events. This is still not native Electron IPC or physical printer acceptance. New exact-head CI required. Native installers not built, no installed app modified.

## PDF regression repair

Run 48475148553: 717 unit tests and 29 of 30 browser tests passed. Download failed because the PDF validator rejected actual Chromium A3 dimensions 297.011 × 420.201 mm, visible in the downloaded Playwright trace screenshot. Increased page-box-only tolerance from 0.20 to 0.25 mm and added explicit regression for measured dimensions and rejection of 0.26 mm drift/wrong paper. Label artwork and cutter tolerances unchanged. Browser test still requires real generated PDF, exact expected page count, checksum note, no physical-print events, and original queue readiness. New CI pending. No merge or installation.

## Main reconciliation candidate

Merge parent 1ec8ab90a6d90a31e6d89332dc714074eac78d11 includes four main commits (shared UI primitives, ESLint/Prettier/Husky/TypeScript, lock sync, queue sorting/pan and Windows IPC test portability). Preserved main additions and Windows test change, retained verified PrintView workflow and shared preview hook, reused main sortQueueEntries with template-name option and stable original indices. Retained security pins for Electron, builder and SheetJS. Main ESLint 10 conflicts with React and JSX-a11y plugin peer ranges; selected ESLint 9 and matching @eslint/js, preserved tooling scripts, split lint-staged patterns so JSON/Markdown/CSS are not sent to ESLint. Responsive bounding-box assertions now poll for stable layout, without increasing overlap allowance. Temporary read-only CI lock resolver seeded from existing security lock; commit resulting lock and restore CI before considering merge. No main modification, native build or deployment.

## Reconciled lockfile receipt

Run [48480513990](https://github.com/babindulal7/babin-sticker-studio/actions/runs/48480513990) at 87db9c036598c836f0bdd9d1a372f55c59162372: 724 unit and 30 browser tests passed, no browser retries reported, production build and hygiene passed. Both runners emitted identical dependency deltas, verified against the combined manifest and allowed public package sources with recorded integrity. The resulting lock is committed; temporary resolver removed. CI uses normal npm ci with local Husky hooks disabled for CI only. Audit remains 12 (1 high, 11 moderate, 0 critical). Final exact-head CI and independent review required; native packaging and hardware acceptance still pending. No release or merge to main.

## Actual Electron process acceptance

Standard committed-lock CI at a8e4fc0211c940379425234b019ef1fd09add2ba, run 48480897660: 724 unit, 30 browser tests all passed on first attempt, build, security/hygiene passed; branch conflict-free with main. New Linux smoke runs on the existing Chromium CI job with Xvfb, actual Electron process and trusted storage/PDF IPC, temporary isolated userData, synthetic queue persistence after restart, A4/A3 PDF page size validation, invalid request rejection and security preferences. No physical printer call or installation. Chromium sandbox launch requested; no weakening of existing app security settings. This test is not a native Mac/Windows installer test. Remaining 12 build-tool audit findings, independent review, packaging, hardware and actual migration still pending.

## Native launch follow-up

Run 48481604970: 724 unit and 30 Chromium tests passed; native Electron failed before launch, generic error only. Ubuntu 24.04 AppArmor namespace restrictions are a hypothesis, not yet confirmed. Added hosted-Linux-only wrapper checking actual Electron executable and missing shared libraries; enables Playwright browser/ Electron logs; conditionally grants only the exact npm-installed Electron binary user namespace access via temporary AppArmor profile (Chromium upstream guidance: https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md). Profile removed on exit. No global sysctl, no --no-sandbox, no production or self-hosted changes. Native test still enforces chromiumSandbox:true. Exact-head CI pending; if launch fails again diagnostics should expose cause. No merge or release.

## Final security review preparation

Prior head 02f010dcfda7d13f9651182c10b2e4fa039b5f11 passed CI 48482909834, including real Electron and A4/A3 PDF IPC. Current lockfile review: residual audit-affected packaging chains marked development-only; no proof of safe build artifacts or authorization to waive the remaining high finding. Enabled main renderer sandbox (preload only requires Electron IPC), added static regression and actual preference assertion. Exact-head tests required again. Mac/Windows workflows remain manual; existing Mac installer requires reviewed clean main and preserves prior app. No build dispatched, independent review not yet submitted, no merge to main.

## Repeat sticker history candidate

Reconciles main commit 7d4df3a. Ordinary same-asset/same-preset copies are given stable queue-order occurrence keys; printed SKU unchanged. Selected and saved reprints retain occurrence, and numbered/OS/foreign identity collisions remain blocked. History protects suffix-related ownership, with no rewrite of existing events. New tests cover copies, selection and batch boundaries. Exact-head CI and independent review pending. No merge or release.

## Legacy repeat compatibility hold

New revisions explicitly identify queue-order repeat semantics. For unversioned historical revisions with occurrence suffixes, new label-specific print, reprint, confirmation or verification actions are held for the affected base keys instead of guessing the old packed-page mapping. Existing events are not rewritten; unrelated sticker jobs remain available. Cancellation/failure can still clear a pending print. Synthetic regression tests verify preserved history and the scoped hold. Real ambiguous historical jobs require owner review of original output; do not claim automatic migration. No deployment or merge.
