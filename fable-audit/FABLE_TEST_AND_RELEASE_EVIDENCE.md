# Fable Test & Release Evidence

Compiled from baseline verification ([verify-main-f621d49.log](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/verify-main-f621d49.log)), Domain Audit D ([findings-qr-print.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/findings-qr-print.md)), and Domain Audit E ([findings-desktop.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/findings-desktop.md)).

---

## 1. Automated Verification Executed

| Gate / Check | Target | Result | Evidence |
| --- | --- | --- | --- |
| `npm run verify` (`lint:ci`, `format:check`, `typecheck`, `test`, `build`, `check:bundle`, `check:security`) | `main f621d49` | **PASS** (162 files / 1,748 tests; bundle `1,399.3 kB` / `1,500 kB` budget; `1,887.6 kB` total) | [verify-main-f621d49.log](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/verify-main-f621d49.log) |
| QR SVG independent software decode (`codeDecode.decodeQrSvg`) | `main f621d49` | **PASS** (`1,152 / 1,152`, 0 failures) | [audit-results.json](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/audit-results.json) |
| QR module printability thresholds | `main f621d49` | **WARN/FAIL** (`80` < `0.25 mm` sheet, `343` < `0.375 mm` 203-dpi roll, `86` < `0.254 mm` 300-dpi roll, `241` < ISO 4-module quiet zone) | [audit-summary.txt](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/audit-summary.txt) |
| Code 128 ASCII barcode decode | `main f621d49` | **PASS** (`98 / 98`, 0 checksum errors); **FAIL** on non-ASCII stripping (`QP-06`) | [audit-summary.txt](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/audit-summary.txt) |
| Chromium 1255 PDF MediaBox (`±0.25 mm`) & `verifyBundle()` ZIP | `main f621d49` | **PASS** (`7 / 7` PDFs, max delta `-0.178 / +0.201 mm`; `6 / 6` ZIPs valid) | [pdf-geometry-results.json](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/pdf-geometry-results.json) |
| HP-GL `.plt` & `.svg` cut file round-trip + `parsePltPaths` security | `main f621d49` | **PASS** (SVG max err `0.00047 mm`, PLT `0.01246 mm`; rejects `LB`/`VS`/fractional coords) | [findings-qr-print.md](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/findings-qr-print.md) |
| Isolated Electron persistence, recovery, IPC & updater harness | `main f621d49` | **20 PASS / 15 FAIL** (35 total; `fileStore` core PASS, dormant `updater` recovery/pruning/policy FAIL) | [persistence-harness.log](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/persistence-harness.log) |
| `npm audit --omit=dev` (production deps) | `main f621d49` | **0 critical, 0 high, 2 moderate** (`electron-updater@6.8.11` → `semver` `GHSA-rfgr-cjwv-66j6`; do NOT blindly downgrade) | [npm-audit-prod.json](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/npm-audit-prod.json) |
| `npm audit` (full deps) | `main f621d49` | **0 critical, 0 high, 12 moderate** (2 prod + 10 dev `electron-builder` chain via `glob`/`semver`; `tar` override `8.1.8`). `xlsx@0.20.3` pinned by SheetJS CDN SHA-512 outside `npm audit`. | [npm-audit-full.json](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/npm-audit-full.json) |
| Library/Import edge cases & 3-tier benchmark (100 / 1k / 5k) | `main f621d49` | **44 PASS / 16 FAIL** (`queueImportedCopies` **9,038 ms**, `makeSku` **1,231 ms**, sort **641 ms** at 5k) | [audit-results.json](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/library/audit-results.json) |
| UI/UX responsive, contrast, keyboard & target-size sweep | `main` + PR `#92` | **127 / 127 WCAG AA PASS**, **0 targets < 44 px**, **0 JS pageerrors**; layout/copy/404 defects logged (`UI-01`–`UI-19`) | [audit-ui-report.json](file:///C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/ui/audit-ui-report.json) |

*(Side note for local branch `feat/sticker-updater-policy` `ab446d0` from earlier in this session: tracked checks passed `128 / 128` files, `1,497 / 1,497` tests, lint/typecheck/build/bundle/security, though it is 69 commits behind `origin/main` `f621d49`.)*

---

## 2. Explicit `NOT RUN` & `BLOCKED` Scope

The following items were **NOT** executed and must **not** be treated as verified:

- **Physical inkjet / A3 / A4 / Letter / thermal roll print output** — `NOT RUN` (requires Babin's actual printers and stock).
- **Physical vinyl cutter registration & blade cut accuracy** — `NOT RUN` (requires scrap vinyl and optical/manual origin check).
- **Physical phone camera & USB handheld scanner decoding** (especially `h < 25 mm` 2-module quiet zones on `t1`/`t1l`/`t2`/`tc`) — `NOT RUN`.
- **Packaged Windows `.exe` / macOS `.dmg` installer build & runtime smoke on `f621d49` or `d60d2e2`** — `NOT RUN` (read-only audit).
- **`ST-07` desktop acceptance checklist** — `NOT RUN` (`docs/ST-07-DESKTOP-ACCEPTANCE.md:3`).
- **Windows NTFS ACL denial & live antivirus `EBUSY`/`EPERM` lock contention** — `NOT RUN` (only `EISDIR` tested).
- **Real inventory CSV/XLSX imports & `%APPDATA%` file content reads** — `BLOCKED (Policy)` (metadata-only check confirmed `%APPDATA%\babin-rentals-sticker-app\` exists with `app-storage.json` 241,252 B and `app-storage.bak.json` 240,752 B; `%APPDATA%\Babin Rentals Sticker App\` does not exist).
- **Screen-reader AT testing (NVDA/VoiceOver)** — `NOT RUN` (DOM/ARIA roles inspected via Playwright only).

---

## 3. Release-Readiness Evidence Inventory (`main f621d49`)

### Present in Repository
- Workflows: `.github/workflows/{ci,build-mac-app,build-windows-app,release-desktop}.yml`.
- Docs & checklists: `docs/RELEASE-UPDATES.md`, `DESKTOP-UPDATE-PLAN.md`, `FINAL-RELEASE-CANDIDATE.md`, `PR33-FINAL-ACCEPTANCE.md`, `ST-07-DESKTOP-ACCEPTANCE.md`, `PHYSICAL-ACCEPTANCE-CHECKLIST.md`, `ALL-SIZE-STICKER-ACCEPTANCE.md`, `WINDOWS-INSTALL.md`, `MAC-INSTALL.md`, `INTERNAL-MAC-UPDATES.md`, `DEPENDENCY-ASSESSMENT.md`, `SECURITY-DEPENDENCY-CANDIDATE.md`. *(Note: `DEPENDENCY-ASSESSMENT.md` and `SECURITY-DEPENDENCY-CANDIDATE.md` contain stale counts — see `DK-11`.)*
- Enforcement scripts: `scripts/check-electron-security.mjs`, `scripts/release-candidate.mjs`, `scripts/smoke-electron.mjs`, `electron/{releaseManifest,verifiedReleaseDelivery,packagedMacAcceptance}.cjs`.
- External historical reference only: `docs/FINAL-RELEASE-CANDIDATE.md:23` cites Windows test-only CI run `49325780358` (`NotSigned`, at older commit `250c581`, **not** `f621d49`).

### Missing / Absent (0 matches in `audit-main-wt`)
- `SHA256SUMS.txt`, `BUILD-EVIDENCE.txt`, `INTERNAL-SIGNATURE.txt`, `candidate-evidence.json`
- `latest.yml`, `latest-mac.yml`, `app-update.yml` (suppressed by `publish: null` — `DK-04`)
- Any signed `.exe`, `.dmg`, `.blockmap`, or `.sig` artifact / Ed25519 signature
- Windows Authenticode certificate config & passing signature verification
- macOS Developer ID certificate, Apple notarization ticket, & passing `spctl --assess`
- Completed `ST-07` desktop acceptance results & physical printer/cutter/scanner sign-off
- Verified public releases repository feed (`babindulal7/babin-sticker-studio-releases`)
- Exact-head packaging artifacts for `f621d49` or `d60d2e2`

**Release-readiness statement:** Unsigned/test-only builds are **NOT approved** for distribution or staff installation. `PACKAGED_RELEASE_UPDATES_APPROVED` must remain `false` until Wave 1 security/QR/data fixes land, signing & notarization certificates are configured, exact-head artifacts and checksums exist, `ST-07` completes, and physical print/cut/scan acceptance is signed off.
