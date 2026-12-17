# Fable Implementation Roadmap (Pending Checkpoint C1 Approval)

**Status:** PROPOSAL ONLY — **no fixes started.** Requires owner sign-off at **Checkpoint C1** ([FABLE_FINDINGS.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_FINDINGS.md#L121-L131)) before creating any fix branch or modifying tracked source files.

> [!IMPORTANT]
> Execute **all** fixes on fresh branches cut from `origin/main` (`f621d49`), **never** by merging `feat/sticker-updater-policy` (`ab446d0`) wholesale (69 commits behind `main`).

---

## Wave 0 — Owner Decisions & Branch Hygiene (Pre-Code)

1. Confirm decisions at Checkpoint C1 (P1 Wave-1 scope, `DS-07` autosave requirements, `DS-08` logo vs word floor, `QP-10` `Numbering` visibility, `UI-08` Overview button target, `DS-06` stock preset list, `DK-03` signing timeline).
2. **Rebase draft PR `#92` (`d60d2e2`) onto `origin/main` (`f621d49`)** so it stops regressing PR `#94`'s ST-C07 style finder (`DS-09`) and artifact-quota CI mitigation (`DK-12`). Fix `UI-13` (`Reset printing defaults` placement/scope) and `UI-19` #9 (`Find label` height) inside PR `#92`.

---

## Wave 1 — Security, Data Integrity & Print-Blocking P1s (Release Blockers)

Small, isolated PRs with regression tests written first:

| PR Group | Findings | Action (Minimal, Surgical) | Verification Gate |
| --- | --- | --- | --- |
| **1A. Print XSS & Electron hardening** | `DK-01`, `DK-02`, `DK-05`, `DK-06`, `DK-14`, `DK-15` | Neutralize `printerCalibrationCss` `name` & validate integer `version` (`DK-01`); port `APP_CSP` + `withPrintCsp` + security rules from `05529a9` (`DK-02`, `DK-14`); gate `ELECTRON_START_URL` on `!app.isPackaged` (`DK-05`); add deny-by-default `setWindowOpenHandler` on `web-contents-created` (`DK-06`); validate `payload.title` (`DK-15`). | Unit PoC asserting no `<script`/`</style>`; `check:security`; built `dist/index.html` CSP check; `tests/ipcGuards.test.js`. |
| **1B. QR identity & printability truth** | `DS-01`/`QP-01`, `QP-02`, `QP-03`, `QP-04`, `QP-07` | Unify `qr_url` across Designer `onUpdateProductUrl`, `savedProductQrPayload`, `labelShopLink`, and placeholder (`DS-01`/`QP-01`); throw on `{ ok: false }` in `saveMediaProfiles` + use `storeLoadChecked` (`QP-02`); block empty/invalid `custom-url` in `planJob` (`QP-03`); extract single shared QR geometry resolver passing `paperSize`, `rollDpi`, and `hasContents` (`t.h >= 45`) (`QP-04`, `QP-07`). | Vitest parity matrix across all templates/presets + Roll-vs-A4 test; `planJob` negative tests; storage-error test. |
| **1C. Library & import safety** | `LIB-01`, `LIB-02`, `LIB-03`, `LIB-04`, `LIB-10`, `UI-05` | Port `URIError` catch (`LIB-01`), unawaited export `await`+`try/catch` (`LIB-04`), duplicate `updateCount` fix (`LIB-10`), and `ensureBulkQrIdentities` `try/catch` (`LIB-03`) from `ab446d0`; preserve untouched existing `qr_url` on **all** `qrLinkMode`s (`LIB-02`); wire `retiredTokens` everywhere (`LIB-03`); fix Settings Backup Replace copy (`UI-05`). | Edge-case tests for `%E0%A4%A`, unmapped reimport HTTPS/HTTP `qr_url`, token conflicts, rejected exports, Backup copy check. |

---

## Wave 2 — Core Artwork, Autosave, Responsive UI & Scale

| PR Group | Findings | Action | Verification Gate |
| --- | --- | --- | --- |
| **2A. Category icons & Designer controls (`#93`)** | `DS-02`, `DS-03`, `DS-04`, `DS-05` | Fix `getEquipmentType` `"Monitor"` order & `\bwire\b` (`DS-03`); decide & restore `TypeBadge` on `t2x`/`t2l`/`t2m`/`t3` (`DS-02`); honor `logoPlacement="hidden"`/`"header"` and `qrConfig` toggles (`DS-04`); refit `t4` footer & expand `markShortenedText` for ancestor-frame/sibling collisions (`DS-05`). | Re-run Studio proof grids (`0` clipping on default `t4`, `0` hidden-logo `<img>`, `Monitor` prints `MONITOR`). |
| **2B. Performance & validation** | `LIB-05`, `LIB-06`, `LIB-07`, `LIB-08`, `LIB-09`, `LIB-11`, `LIB-12`, `LIB-13`, `LIB-14` | Index `queueImportedCopies` & `makeSku` with `Map` + hoist `Intl.Collator` (`LIB-05`, `LIB-11`, `LIB-12`); paginate `ImportView` & `LegacyMigration` (`LIB-05`); tighten `normalizeQuantity` (`LIB-06`); fix `\n`/space CSV neutralization + XLSX `csvSafeRow` + UTF-8 BOM (`LIB-07`–`09`); fix `ItemModal` validation & `units[i].serial` search (`LIB-13`, `LIB-14`). | Re-run `run-library-audit.mjs` (5k queue `< 250 ms`, SKU `< 50 ms`, sort `< 50 ms`; 60/60 edge cases pass). |
| **2C. Responsive UI & nav polish** | `UI-01`, `UI-02`, `UI-03`, `UI-04`, `UI-06`, `UI-07`, `UI-08`*, `UI-09`, `UI-10`, `UI-11`, `UI-12` | Fit Library table at `1280–1440 px` & collapse filters at `<= 1024 px` (`UI-01`, `UI-11`); fix `768 px` Designer buttons (`UI-02`); remove legacy `641–1000 px` Production rule (`UI-03`); align `/` vs `Ctrl+/` (`UI-04`); center `More` icon (`UI-06`), shorten `320 px` `Print Queue` (`UI-07`), add tool-strip fade (`UI-09`), fix Designer header subtitle (`UI-10`), add favicon (`UI-12`). | Playwright sweep across `320×568`–`1920×1080` asserting 0 horizontal overflow, 0 clipping, 0 HTTP `404`s. |
| **2D. Carried branches & print queue hardening** | `DS-07`, `DS-08`*, `QP-05`, `QP-06`, `QP-08`, `QP-09`, `QP-10`*, `QP-11` | Fix `fix/designer-autosave` (`9e4f173`) flush/isolation/restore (`DS-07`); apply owner decision on `a6755f9` (`DS-08`); move `exportJobBundle` guard above lock (`QP-05`); warn/fallback non-ASCII Code 128 (`QP-06`); suppress `showCutMarks` on Roll (`QP-08`); fix selection row keys (`QP-09`) & `462d1d6` `Numbering` (`QP-10`); enforce/ack small-label QR minimums (`QP-11`). | Targeted Vitest + Playwright E2E specs (`designerAutosave`, `printQueueLocks`, Roll cut-guide check). |

*\*Dependent on owner decision at Checkpoint C1.*

---

## Wave 3 — Updater Readiness, Stock Presets & Hygiene

- **3A. Updater & release pipeline (`#76`, `#79`, `#36`):** Port `DK-04` (`-c.publish.*` with `--publish=never`), `DK-07`–`09` (recovery, timestamp pruning, policy state machine), and `DK-16` selectively from `05529a9` — **keeping `PACKAGED_RELEASE_UPDATES_APPROVED = false`** until certificates land. Fix `DK-10` (`safetyContext`), `DK-13` (`userData` path docs), `DK-11` (audit doc counts + track upstream `semver`/`glob`), `DK-17`, `DK-18`.
- **3B. Stock presets & geometry unification (`DS-06`*, `DS-11`–`DS-15`):** Add owner-approved `Sticker size.md` / ER-L41 presets, unify geometry engines, fix `LayoutArtwork` warning box (`DS-12`), marketing/warehouse limits (`DS-13`/`14`), and smart-size option forwarding (`DS-15`).
- **3C. Remaining P3 polish:** `UI-14`–`UI-19`, `LIB-15`–`LIB-17`, `DS-16`–`DS-19`, `QP-12`–`QP-13`.

---

## Wave 4 — Release Acceptance Gates (Required to Exit `NOT READY`)

1. Configure Windows Authenticode & macOS Developer ID + notarization secrets (`DK-03`).
2. Produce exact-head release artifacts + `SHA256SUMS.txt` + `BUILD-EVIDENCE.txt` + `latest*.yml` (`DK-04`).
3. Execute `ST-07` desktop acceptance checklist (install, upgrade, corrupt-file recovery, offline print, uninstall).
4. Execute physical printer (A4/A3/Letter/Roll), vinyl cutter registration, and phone/USB scanner tests (including `h < 25 mm` 2-module quiet zones).
5. Owner sign-off before flipping `PACKAGED_RELEASE_UPDATES_APPROVED` to `true`.
