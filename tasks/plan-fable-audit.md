# Plan: Fable full-app audit (Sticker Studio)

Source brief: uploaded BABIN_STICKER_STUDIO_FABLE_FULL_AUDIT.md (16 Dec 2026). Scope: audit and prioritised plan only. No merges, releases, installers, live-service changes, real inventory edits, or spending without separate owner approval.

Baseline (recorded 16 Dec 2026)
- main: f621d49 (includes PR #94). Clean verify gate on a clean worktree at main: 162 files, 1748 tests, build, bundle 1399 kB of 1500 kB, security check, format, lint, typecheck all pass.
- Pending candidate: PR #92 head d60d2e2 (draft). Its browser acceptance fails on Chromium and coverage upload (artifact storage quota, not tests).
- Local-only branches (not part of baseline): fix/sticker-live-cutoffs (a6755f9, review failed), fix/print-queue-qty-numbering (462d1d6), fix/designer-autosave (9e4f173, review issues open), feat/nav-four-destinations (16e8ad5).
- Hardware: Windows 11 Pro, Intel i5-1145G7, 16 GB RAM, Node 24.19.0.

Dependency graph
- Baseline (done) -> five domain audits (independent, run in parallel):
  A. UI/UX, navigation, layout (UI-*)
  B. Library and import (LIB-*)
  C. Design Studio artwork and smart layout (DS-*)
  D. QR, print queue, export geometry (QP-*)
  E. Desktop, security, persistence, release, CI (DK-*)
- Each domain audit -> its findings file.
- All findings files -> consolidated findings register (FABLE_FINDINGS).
- Register -> UI/UX recommendations (needs A, C), test and release evidence (needs D, E), executive summary (needs all), complete audit (needs all), roadmap (needs register).
- Roadmap -> owner decision checkpoint -> only then any fix work (separate plan).

Vertical slices (each slice is one complete user path, audited end to end, not one layer at a time)
1. First run to queued label to printed PDF: fresh profile, one camera, one size, add to queue, print preview, PDF.
2. Import to label: CSV with edge-case rows, through preview, into library, into a label, into the queue.
3. Design change to restart: change colour, size, numbering and layout in the Designer, quit, relaunch, compare.
4. QR identity: generate a label, decode the rendered artwork, check payload against SKU and link.
5. Mixed-size print packing: several sizes on one A4 sheet, geometry in mm, no scaling, no guides printed.
6. Backup and restore round trip into a disposable profile.
7. Desktop shell: installed build runs in isolation, updater policy and release evidence read-only.

Tasks (each has acceptance criteria and a verification step)

T1 Baseline evidence (done): verify log at fable-audit/evidence/verify-main-f621d49.log. Verify: log exits 0.
T2 Domain audit A (UI/UX): screens at 320-1920 px, light/dark, keyboard walk, target sizes, nav inventory. Accept: findings file with inventory table, checks table PASS/FAIL/BLOCKED/NOT RUN, every finding has reproduction steps and measured numbers. Verify: evidence screenshots exist and are reviewed by reading them.
T3 Domain audit B (Library/import): edge-case CSVs (leading zeros, Unicode, formula injection, duplicates, bad quantities), integrity checks, performance at 100, 1000, 5000 items. Accept: each case has expected vs actual; no real data touched. Verify: synthetic input files saved in evidence/library.
T4 Domain audit C (Design Studio): branding, category icons (issue #93), SKU readability, sizes vs owner list, fit and ink checks on main, geometry-engine inventory. Accept: requirement table A-I with MET/PARTLY/NOT MET; proof grid images. Verify: coverage matrix template x check.
T5 Domain audit D (QR/print/export): decode rendered QR for each template, module sizes, PDF page geometry, export parity, queue behaviour. Accept: decode table with expected vs decoded payload. Verify: physical print and phone scans marked NOT RUN unless done with authorised stock.
T6 Domain audit E (desktop/security/release): isolated Electron persistence matrix, corrupt-file recovery, CSP and IPC review, dependency audit, CI review, release evidence statement. Accept: persistence matrix; release-readiness statement listing exactly which evidence exists. Verify: real profile only read by name, size and timestamp.
T7 Findings register: merge A-E into one register with the required fields. Accept: no duplicate IDs; every P0/P1 has a reproduction and a regression-test idea; existing open issues (#93, #79, #76, #36) and PR #92 linked, not duplicated. Verify: count per priority matches the domain files.
T8 Consolidation deliverables: FABLE_EXECUTIVE_SUMMARY.md, FABLE_COMPLETE_AUDIT.md, FABLE_UIUX_RECOMMENDATIONS.md, FABLE_DESIGN_STUDIO_PROOFS/, FABLE_TEST_AND_RELEASE_EVIDENCE.md, FABLE_IMPLEMENTATION_ROADMAP.md. Accept: each file cites its evidence path; readiness verdict is Ready, Conditional or Not ready with reasons. Verify: every claim links to a file in evidence/.
CHECKPOINT C1 (owner review): after T7. Owner reviews priorities and decides which P0/P1 items become fix work.

Pending decisions carried into the audit (not fixed here)
- Designer autosave branch: review found that a prop-driven item change can overwrite a stored design, and that returning from manual mode can drop a design. Needs a fix before any merge.
- Sticker live cut-offs: review failed the rework (default 40 mm label logo shrinks to about 3.7 mm). Owner decides logo size versus word size.
- Print queue quantity lock: commit 462d1d6 is ready for review.
- Navigation: Dashboard print button retarget and Settings tab count (test expects 3, app has 4) are owner decisions.

Checkpoints
- After T2-T6 finish: confirm each domain file is complete before writing the register.
- After T7: CHECKPOINT C1.
- After T8: final read-through by the owner before any fix plan is executed.

Risks
- The audit agents share one machine and CPU; long browser runs must not overlap on the same port.
- Scratch worktrees lost node_modules once during this session; re-check dependencies before each run.
- Synthetic data only; the real profile in %APPDATA% is read by name, size and timestamp, never opened.