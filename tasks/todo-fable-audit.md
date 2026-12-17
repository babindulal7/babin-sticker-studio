# Fable audit register

Status key: TODO, DOING, IMPLEMENTED, VERIFYING, PASS, BLOCKED. For an audit, PASS means the check ran and its evidence file exists.

| Task | Status | Evidence | Remaining |
| --- | --- | --- | --- |
| T1 baseline main f621d49 | PASS | fable-audit/evidence/verify-main-f621d49.log (162 files, 1748 tests) | none |
| T2 domain A UI/UX | PASS | fable-audit/evidence/ui/findings-ui.md (0 P0, 5 P1, 8 P2, 6 P3; 58 evidence files) | none |
| T3 domain B Library/import | PASS | fable-audit/evidence/library/findings-library.md (0 P0, 5 P1, 9 P2, 3 P3; 60 edge cases + 3-tier bench) | none |
| T4 domain C Design Studio | PASS | fable-audit/evidence/studio/findings-studio.md (0 P0, 7 P1, 8 P2, 4 P3; 4 proof grids) | none |
| T5 domain D QR/print/export | PASS | fable-audit/evidence/qr-print/findings-qr-print.md (0 P0, 4 P1, 7 P2, 2 P3; 1,152 QR decodes, 7 PDFs, 6 ZIPs) | physical print/cut/scan NOT RUN |
| T6 domain E desktop/security | PASS | fable-audit/evidence/desktop/findings-desktop.md (0 P0, 5 P1, 8 P2, 5 P3; 35 persistence checks, npm audit) | signing/notarization & ST-07 NOT RUN |
| T7 findings register | PASS | fable-audit/FABLE_FINDINGS.md (86 raw / 25 unique P1 root defects; counts reconciled) | none |
| T8 consolidation deliverables | PASS | fable-audit/FABLE_{EXECUTIVE_SUMMARY,COMPLETE_AUDIT,UIUX_RECOMMENDATIONS,TEST_AND_RELEASE_EVIDENCE,IMPLEMENTATION_ROADMAP}.md + FABLE_DESIGN_STUDIO_PROOFS/ | none |
| C1 owner review checkpoint | PASS | Approved 2026-12-16: Wave 1 first; all 6 recommendations accepted (see below) | Wave 2–4 scheduled after Wave 1 |
| Wave 1A security hardening | PASS | Branch `fix/wave1a-security-hardening` (`c3bea86` off `f621d49`) — verified in combined `verify/wave1-combined` | PR/merge review |
| Wave 1B QR & printability | PASS | Branch `fix/wave1b-qr-printability` (`dcb3ade` off `f621d49`) — verified in combined `verify/wave1-combined` | PR/merge review |
| Wave 1C library & import safety | PASS | Branch `fix/wave1c-library-import-safety` (`3a5b442` off `f621d49`) — verified in combined `verify/wave1-combined` | component-mount tests for `ImportView`/`LibraryView`/`SettingsModal` (optional follow-up) |
| Wave 1 combined verify | PASS | Branch `verify/wave1-combined` (local octopus merge of 1A+1B+1C): 162/162 files, 1760/1760 tests, lint, format, typecheck, build (CSP), bundle 1400.9/1500 kB, security check | `test:e2e`, physical print/cut/scan, signing/notarization still NOT RUN |

## Checkpoint C1 Approved Decisions (2026-12-16)
- **A1 Scope:** Execute **Wave 1 only** first on clean branch(es) cut from `origin/main` (`f621d49`): `1A` (`DK-01`, `DK-02`, `DK-05`, `DK-06`, `DK-14`, `DK-15`), `1B` (`DS-01`/`QP-01`, `QP-02`, `QP-03`, `QP-04`, `QP-07`), `1C` (`LIB-01`, `LIB-02`, `LIB-03`, `LIB-04`, `LIB-10`, `UI-05`).
- **A2 Designer autosave (`9e4f173`, `DS-07`):** Fix flush-on-manual-switch, prop-driven overwrite, and draft-restore bugs before merging (Wave 2D).
- **A3 Sticker live cut-offs (`a6755f9`, `DS-08`):** Keep a legible logo floor (e.g., 6 mm) and use icon-only badge or abbreviated category word on narrow 40–45 mm labels (Wave 2D).
- **A4 Print queue quantity lock (`462d1d6`, `QP-09`/`QP-10`):** Keep `Numbering` hidden in selection mode, drop dead disabled branch, and fix `QP-09` row keys (Wave 2D).
- **A5 Navigation & Settings (`UI-08` `16e8ad5`, `UI-14`):** Retarget Overview print button to `JOB_HISTORY`, keep 4 Settings tabs, and remove duplicate update card from `Backup` (Wave 2C/3C).
- **A6 Stock presets & updater lock (`DS-06`, `DK-03`):** Add `51×19 mm` (79 rows) and `20×5 mm` (69 rows), promote `t2` (`38×19 mm`) out of "More sizes" (Wave 3B), and keep `PACKAGED_RELEASE_UPDATES_APPROVED = false`.
