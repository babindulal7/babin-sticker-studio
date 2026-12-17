# Fable Complete Audit — Babin Sticker Studio

**Baseline:** `origin/main` (`f621d49`) | **Draft PR:** `#92` (`d60d2e2`) | **Date:** 16 Dec 2026  
**Sources:** [verify-main-f621d49.log](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/verify-main-f621d49.log), [findings-ui.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/ui/findings-ui.md), [findings-library.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/library/findings-library.md), [findings-studio.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio/findings-studio.md), [findings-qr-print.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/findings-qr-print.md), [findings-desktop.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/findings-desktop.md).

---

## 1. Methodology & Worktree Isolation

All five domain audits ran read-only against clean worktrees using 100% synthetic data:
- `audit-main-wt` at `f621d49` (served at `http://127.0.0.1:4400/` for UI/browser checks).
- `bss-v1-1-improvements` at `d60d2e2` (PR `#92` draft, served at `http://127.0.0.1:4401/`).
- Local-only branches inspected solely via `git show` / `git diff`: `feat/sticker-updater-policy` (`ab446d0`/`05529a9`), `fix/designer-autosave` (`9e4f173`), `fix/sticker-live-cutoffs` (`a6755f9`), `fix/print-queue-qty-numbering` (`462d1d6`), `feat/nav-four-destinations` (`16e8ad5`).
- `%APPDATA%` inspected strictly for file metadata (`Name`, `Length`, `LastWriteTimeUtc`); zero contents opened.

---

## 2. Vertical-Slice Audit (End-to-End User Paths)

Following `tasks/plan-fable-audit.md`, each user path was audited end to end across UI, state, rendering, export, and persistence layers:

| # | Vertical Slice | Verdict | Key Findings Along Path |
| --- | --- | --- | --- |
| 1 | **First run → queued label → printed PDF** | **PARTIAL / FAIL** | Fresh seed renders cleanly with 0 JS errors (`UI` pass), and Chromium PDFs hit ±0.25 mm (`QP` pass). **Breaks:** Library table clips all 3 default seed item names at `1440×900` (`UI-01`), default `t4` clips `"PROPERTY OF BABIN RENTALS"` (`DS-05`), `saveMediaProfiles` ignores write failures (`QP-02`), and hidden `showCutMarks` leaks to Roll staging (`QP-08`). |
| 2 | **Import edge-case CSV → Library → label → queue** | **FAIL** | Leading zeros, UTF-8 BOM, Nepali/emoji, and OS unit read-only locks pass (`LIB`). **Breaks:** Malformed `%E0%A4%A` throws `URIError` in search/scanner (`LIB-01`); unmapped reimport wipes existing `qr_url` (`LIB-02`); unguarded `ensureBulkQrIdentities` throw (`LIB-03`); `normalizeQuantity` silently coerces `0`/`0 units`/`2.5` to `1` (`LIB-06`); `queueImportedCopies` stalls **9.04 s** at 5,000 items (`LIB-05`); `\n=1+1` and XLSX exports skip neutralization (`LIB-07`/`08`). |
| 3 | **Design change → quit → relaunch → compare** | **FAIL** | `main f621d49` has no autosave (`DS-07`), so unsaved edits vanish on exit/nav. Carried `9e4f173` drops pending edits when switching to manual mode within 400 ms and risks overwriting Item B on prop-driven changes. Also `logoPlacement="hidden"`/`"header"` and `qrConfig` toggles are ignored (`DS-04`). |
| 4 | **QR identity: generate → decode → compare SKU & link** | **FAIL (links) / PASS (SVG decode)** | Software decoding passes `1,152 / 1,152` (`QP`), blocking `javascript:`, `http:`, lookalike hosts, credentials, and `/equipment/`. **Breaks:** `product_url`/`public_url` vs `qr_url` mismatch + seed `/items/` fallback leave Designer-edited links stuck on bare SKU (`DS-01`/`QP-01`); empty/invalid `custom-url` still returns `plan.ok === true` with blank QR (`QP-03`); `validateQrPrintability` vs `StickerRender` diverge across 31 combos (`QP-04`). |
| 5 | **Mixed-size print packing (A4/A3/Letter/Roll)** | **PASS (geometry) / FAIL (roll guards)** | 20 mixed labels pack cleanly with 0 overlaps, `refeed` avoids `usedAreas`, cutter keep-clear zones hold, HP-GL/SVG cut round-trips pass (`0.012 mm` / `0.0005 mm`), all 7 Chromium PDFs within ±0.25 mm, all 6 ZIP bundles pass `verifyBundle()`. **Gaps:** Roll vs `settings.paperSize="A4"` renders `0.2635 mm` modules (`QP-04`), `tsq` flips barcode↔QR (`QP-07`), `showCutMarks` persists on Roll (`QP-08`), landscape `160×100 mm` trimmed piece rejected (`QP-12`). |
| 6 | **Backup & restore round trip (disposable profile)** | **FAIL (security + copy)** | Backup copy contradicts Replace blocking behavior (`UI-05`). Restoring a crafted printer profile `name`/`version` injects raw `</style><script>...` into print/PDF HTML (`DK-01`), unblocked by CSP on `main`/PR `#92` (`DK-02`). |
| 7 | **Desktop shell, updater policy & release evidence** | **NOT READY** | Electron sandbox/IPC sender checks pass and `PACKAGED_RELEASE_UPDATES_APPROVED=false` locks updates off. **Gaps:** `ELECTRON_START_URL` not gated off when packaged (`DK-05`), secondary windows lack `setWindowOpenHandler` (`DK-06`), dormant recovery/pruning/policy bugs (`DK-07`–`09`), zero signing/notarization secrets or release artifacts (`DK-03`/`04`), `userData` dir mismatch (`DK-13`). Physical/packaged smoke tests **`NOT RUN`**. |

---

## 3. Domain Summaries & Requirement Checklists

### Domain A — UI/UX, Navigation & Layout (`UI-01`–`UI-19`)
- **Counts:** `0 P0, 5 P1, 8 P2, 6 P3` (19 total)
- **Strengths:** 127/127 light+dark contrast checks pass WCAG 2.1 AA (`5.08:1`–`17.60:1`), 0 controls under `44×44 px`, clean Tab order + `:focus-visible`, `Escape` restores focus from click triggers, phone Settings 2×2 grid fits cleanly.
- **Core issues:** Library table overflows at every viewport from `768 px` to `1440 px` (`UI-01`); Designer `768 px` buttons overflow borders (`UI-02`); Production `641–767 px` has a dead `155 px` column (`UI-03`); `/` vs `Ctrl+/` mismatch (`UI-04`); Backup copy contradicts code (`UI-05`); phone `More` icon misaligned `-26 px` (`UI-06`); `Print Qu...` truncation at `320 px` (`UI-07`); PR `#92` `Reset printing defaults` scope (`UI-13`).

### Domain B — Library & Import (`LIB-01`–`LIB-17`)
- **Counts:** `0 P0, 5 P1, 9 P2, 3 P3` (17 total); 60 edge-case assertions (44 PASS, 16 FAIL)
- **Strengths:** Leading zeros & Unicode/Nepali preserved in CSV/XLSX imports; PapaParse BOM handling works; OS unit-label JSON limits/dedupe/read-only locks pass.
- **Core issues:** `URIError` crash (`LIB-01`), reimport `qr_url` wipe (`LIB-02`), unguarded `ensureBulkQrIdentities` + missing `retiredTokens` (`LIB-03`), unawaited exports (`LIB-04`), `O(N²)` `queueImportedCopies` **9,038 ms** / `makeSku` **1,231 ms** / uncached sort **641 ms** at 5,000 items (`LIB-05`, `LIB-11`, `LIB-12`), `normalizeQuantity` silent coercion (`LIB-06`), `\n`/space CSV & XLSX formula neutralization gaps (`LIB-07`/`08`), missing UTF-8 BOM on CSV export (`LIB-09`), `ItemModal` gaps (`LIB-13`), multi-unit serial search blind spot (`LIB-14`).

### Domain C — Design Studio & Smart Layout (`DS-01`–`DS-19`)
- **Counts:** `0 P0, 7 P1, 8 P2, 4 P3` (19 total); Requirements A–I: **1 MET, 3 PARTLY, 5 NOT MET**
  - **MET:** H (Smart 7-step size distribution — with `DS-15` caveat dropping `qrConfig`/`editableArtwork` and omitting `t2l`).
  - **PARTLY:** A (Branding/logo), C (SKU readability), F (Ink/thermal warnings).
  - **NOT MET:** B (Category icons `#93`), D (Sizes vs `Sticker size.md`: 148/225 rows + 7/7 ER-L41 missing), E (Live text-fit: `t4` clips footer + custom collisions missed), G (8 fragmented geometry engines), I (Autosave/persistence).
- **Proofs:** All 4 rendered PNG proof grids stored under [FABLE_DESIGN_STUDIO_PROOFS/](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_DESIGN_STUDIO_PROOFS/README.md).
- **Cross-domain reconciliation:** Direct inspection of `PlacedSticker.jsx:59-60` confirms sheet direct-print **does** forward `entry?.options?.qrConfig` and `editableArtwork` internally (so that portion of `DS-19` is NOT a bug).

### Domain D — QR, Print Queue & Export Geometry (`QP-01`–`QP-13`)
- **Counts:** `0 P0, 4 P1, 7 P2, 2 P3` (13 total)
- **Strengths:** `1,152 / 1,152` QR SVG decodes; `98 / 98` Code 128 ASCII decodes; `7 / 7` Chromium PDFs within ±0.25 mm; `6 / 6` ZIP bundles valid; HP-GL/SVG cut round-trips pass; job history state machine & reprint identity preserved.
- **Core issues:** `qr_url` mismatch (`QP-01` = `DS-01`), `saveMediaProfiles` silent failure (`QP-02`), blank `custom-url` allowed (`QP-03`), 31 validator-vs-render parity mismatches (`QP-04`), `exportJobBundle` lock deadlock (`QP-05`), non-ASCII Code 128 silent stripping (`QP-06`), `tsq` `hasContents` flip (`QP-07`), Roll `showCutMarks` leak (`QP-08`), selection row key bug (`QP-09`), `462d1d6` dead `Numbering` branch (`QP-10`), small-label module thresholds (`QP-11`).

### Domain E — Desktop, Security, Persistence, Release & CI (`DK-01`–`DK-18`)
- **Counts:** `0 P0, 5 P1, 8 P2, 5 P3` (18 total); Persistence harness: 20 PASS, 15 FAIL (35 total)
- **Strengths:** Sandboxed windows, narrow `contextBridge`, sender checks on all 9 IPC handlers, single-instance lock, `BABIN_UPDATE_TEST_FEED` ignored in packaged builds, `PACKAGED_RELEASE_UPDATES_APPROVED = false`.
- **Core issues:** CSS/HTML breakout XSS (`DK-01`), missing CSP (`DK-02`), missing signing/notarization (`DK-03`), `publish: null` skips `latest*.yml` (`DK-04`), `ELECTRON_START_URL` active in packaged builds (`DK-05`), secondary popup handlers (`DK-06`), dormant recovery/pruning/policy defects (`DK-07`–`09`), incomplete renderer `safetyContext` (`DK-10`), moderate `semver`/`glob` advisories (`DK-11`), PR `#92` missing PR `#94` quota mitigation (`DK-12`), `userData` dir mismatch (`DK-13`).

---

## 4. Branch & PR Comparison Matrix

| Branch / Ref | Commit | Relationship to `origin/main` | Audit Verdict |
| --- | --- | --- | --- |
| `origin/main` | `f621d49` | Baseline (includes PR `#94`) | Automated checks green; **25 unique P1** root defects open; **NOT READY** for public release. |
| PR `#92` (draft) | `d60d2e2` | Merge-base `fa275c7` (behind PR `#94`) | **Do not merge as-is.** Rebase onto `main` (`DS-09`, `DK-12`), fix `UI-13` and `UI-19` #9. Shares all `main` findings except PR `#92`-specific `UI-13`. |
| `feat/sticker-updater-policy` | `ab446d0` (`05529a9`) | **69 commits behind** `f621d49` | **Do NOT merge wholesale.** Contains valuable selective fixes (`LIB-01/04/10`, `DK-02/04/07/08/09/16`) that must be cherry-picked/re-ported onto `main`. |
| `fix/designer-autosave` | `9e4f173` | Merge-base `fa275c7` | **Fix before merge** (`DS-07` flush/overwrite/restore bugs confirmed). |
| `fix/sticker-live-cutoffs` | `a6755f9` | Merge-base `554b725` | **Owner decision required** (`DS-08`: `3.74 mm` outer logo width, 18 cut category words). |
| `fix/print-queue-qty-numbering` | `462d1d6` | Local carried branch | **Mostly ready**; fix `QP-09` row keys and clean up dead `Numbering` branch (`QP-10`). |
| `feat/nav-four-destinations` | `16e8ad5` | Local carried branch | **Owner decision on `UI-08`** (Overview print button target). Confirms 4 Settings tabs (`UI-14`). |
