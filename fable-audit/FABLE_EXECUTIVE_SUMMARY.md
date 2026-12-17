# Fable Executive Summary — Babin Sticker Studio

**Audit date:** 16 Dec 2026  
**Baseline audited:** `origin/main` at `f621d49` (includes PR `#94`)  
**Draft candidate audited:** PR `#92` at `d60d2e2` (merge-base `fa275c7`, pre-PR `#94`)  
**Audit posture:** Strictly read-only, synthetic data only; `%APPDATA%` checked by metadata only (no contents read).

---

## Readiness Verdict: **NOT READY** (for public/staff release)

While the automated engineering baseline on `main f621d49` is green (**162 test files / 1,748 tests passing**, lint/format/typecheck/build/bundle/static-security checks passing, **1,152 / 1,152** QR SVG software decodes, **7 / 7** Chromium PDF MediaBox checks within ±0.25 mm, **127 / 127** WCAG 2.1 AA contrast checks, and **0** JS `pageerror`s), the application is **NOT READY** for public or staff-wide desktop release for four blocking reasons:

1. **Security & release blockers (`DK-01`–`DK-05`):** Stored CSS/HTML breakout XSS in print/PDF documents via backup-imported printer profile `name`/`version` (`DK-01`), no CSP on `main`/PR `#92` (`DK-02`), `ELECTRON_START_URL` honored even in packaged builds (`DK-05`), `release-desktop.yml` skipping `latest*.yml`/`app-update.yml` under `publish: null` (`DK-04`), and **zero** code-signing/notarization secrets or signed release evidence (`DK-03`).
2. **Broken core QR / printability paths (`DS-01`/`QP-01`, `QP-02`–`QP-04`):** Editing a saved product URL in Designer writes `product_url`/`public_url` while QR generation reads only `qr_url` (falling back to bare SKU); `saveMediaProfiles` swallows storage failures (false success toast); `planJob` allows blank/invalid `custom-url` QR codes; and `validateQrPrintability` diverges from `StickerRender` in 31 cases (including Roll vs A4 rendering **`0.2635 mm`** modules below the **`0.375 mm`** 203-dpi floor).
3. **Data integrity & import/library resilience (`LIB-01`–`LIB-05`):** Uncaught `URIError` on malformed `%`-encoded QR URLs crashes Library search/scanner (`LIB-01`); reimports can wipe existing `qr_url` values (`LIB-02`); unguarded `ensureBulkQrIdentities` throw + unwired `retiredTokens` (`LIB-03`); unawaited async exports display false success toasts (`LIB-04`); and `queueImportedCopies` takes **9.04 s** at 5,000 items (`LIB-05`).
4. **Unverified physical & desktop gates (`NOT RUN`):** Physical thermal/inkjet printing, vinyl cutter blade registration, phone/USB scanning (especially `h < 25 mm` 2-module quiet zones), `ST-07` desktop acceptance, and Authenticode/Developer ID signing are all **NOT RUN** or missing.

---

## Findings Snapshot

| Domain | P0 | P1 | P2 | P3 | Total | Evidence Report |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| A — UI/UX, Navigation, Layout | 0 | 5 | 8 | 6 | 19 | [findings-ui.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/ui/findings-ui.md) |
| B — Library & Import | 0 | 5 | 9 | 3 | 17 | [findings-library.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/library/findings-library.md) |
| C — Design Studio & Smart Layout | 0 | 7 | 8 | 4 | 19 | [findings-studio.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio/findings-studio.md) |
| D — QR, Print Queue, Export Geometry | 0 | 4 | 7 | 2 | 13 | [findings-qr-print.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/findings-qr-print.md) |
| E — Desktop, Security, Release & CI | 0 | 5 | 8 | 5 | 18 | [findings-desktop.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/findings-desktop.md) |
| **Raw Sum** | **0** | **26** | **40** | **20** | **86** | [FABLE_FINDINGS.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_FINDINGS.md) |

*Note: `DS-01` and `QP-01` represent 1 shared P1 root defect (**25 unique P1 root defects**).*

---

## Critical Operational Warnings

- **Do NOT merge `feat/sticker-updater-policy` (`ab446d0` / `05529a9`) wholesale into `main`.** It is 69 commits behind `origin/main` (`f621d49`) and predates PR `#77`'s `PACKAGED_RELEASE_UPDATES_APPROVED = false` lock and release-candidate gates. Port its fixes selectively onto `origin/main`.
- **Do NOT merge draft PR `#92` (`d60d2e2`) before rebasing onto `main f621d49`.** Its merge-base (`fa275c7`) drops PR `#94`'s ST-C07 saved style finder (`DS-09`) and artifact-quota CI mitigation (`DK-12`).
- **Keep `fix/designer-autosave` (`9e4f173`) and `fix/sticker-live-cutoffs` (`a6755f9`) unmerged** until their confirmed review defects (`DS-07`) and logo-vs-word trade-off (`DS-08`) are resolved.

---

## What Works Well Today

- Clean automated verify gate on `main f621d49` ([verify-main-f621d49.log](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/verify-main-f621d49.log)).
- Zero JS runtime `pageerror`s, 127/127 WCAG 2.1 AA contrast checks (`5.08:1`–`17.60:1`), 0 undersized (`< 44×44 px`) touch targets, and clean keyboard Tab / `Escape` navigation ([findings-ui.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/ui/findings-ui.md)).
- `1,152 / 1,152` QR SVG software decodes, `98 / 98` ASCII Code 128 decodes, `7 / 7` Chromium PDF MediaBoxes within ±0.25 mm, `6 / 6` job bundle ZIPs passing `verifyBundle()`, and exact HP-GL/SVG cut round-trips (`0.012 mm` / `0.0005 mm`) ([findings-qr-print.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/findings-qr-print.md)).
- Core Electron sandboxing (`contextIsolation`, `sandbox`, narrow `contextBridge`, `isTrustedSender` on all 9 IPC handlers, single-instance lock, `PACKAGED_RELEASE_UPDATES_APPROVED = false`) and `fileStore` atomic JSON/backup guards ([findings-desktop.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/findings-desktop.md)).
- Smart 7-step size distribution (`max 7 / max 7 / remainder`), leading-zero/Unicode CSV & XLSX imports, and OS unit-label read-only locks ([findings-studio.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio/findings-studio.md), [findings-library.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/library/findings-library.md)).

---

## Companion Deliverables

- [FABLE_FINDINGS.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_FINDINGS.md) — consolidated findings register & Checkpoint C1 owner decisions
- [FABLE_COMPLETE_AUDIT.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_COMPLETE_AUDIT.md) — end-to-end vertical-slice audit & cross-domain synthesis
- [FABLE_UIUX_RECOMMENDATIONS.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_UIUX_RECOMMENDATIONS.md) — prioritized UI/UX & Design Studio recommendations
- [FABLE_DESIGN_STUDIO_PROOFS/](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_DESIGN_STUDIO_PROOFS/README.md) — rendered Design Studio proof grids & visual notes
- [FABLE_TEST_AND_RELEASE_EVIDENCE.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_TEST_AND_RELEASE_EVIDENCE.md) — test, QR/PDF, dependency, desktop persistence, and release-readiness evidence
- [FABLE_IMPLEMENTATION_ROADMAP.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_IMPLEMENTATION_ROADMAP.md) — wave-based remediation roadmap pending owner sign-off
