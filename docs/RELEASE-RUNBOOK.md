# Release & Hardware Acceptance Runbook (Manual Gates Only)

All automatable code, doc, and unit-test checks pass on `main`. Complete these hardware/signing steps on your Mac and Windows machines before tagging `v0.1.0`.

## 1. Sync Mac Repositories & Clean Local Checkout

```bash
# Resolve or stash the uncommitted PrintView.jsx edit on feat/skin-finish-ui09 first:
cd ~/babin-sticker-studio
git status
git diff src/components/print/PrintView.jsx

# Then sync all three repos to main:
for repo in babin-sticker-studio uiux-skin-bros babin-rentals-os; do
  echo "=== Syncing $repo ==="
  (cd "$HOME/$repo" && git fetch origin && git switch main && git pull --ff-only origin main)
done
```

## 2. Configure Signing & Notarization Secrets (`DK-03`)

In GitHub repository settings (**Settings → Secrets and variables → Actions**):

- **macOS:** Add Apple Developer ID Application certificate (`.p12`), certificate password, Apple ID / App Store Connect API key, and Team ID.
- **Windows:** Add Authenticode code-signing certificate and password/KMS config.
- Once verified on a signed test build, enable `PACKAGED_RELEASE_UPDATES_APPROVED` and configure GitHub Releases publishing in `package.json` (`#36`, `#76`).

## 3. Build Release Candidates (`DK-04` & `UI-12`)

Run `.github/workflows/release-desktop.yml` via **Actions → Run workflow** on the exact release commit (keeps `--publish=never`), or build locally:

```bash
npm ci --ignore-scripts
npm run desktop:mac   # on macOS
npm run desktop:win   # on Windows
```

Verify outputs include Windows NSIS installer, macOS ARM64 DMG/ZIP, `SHA256SUMS.txt`, `BUILD-EVIDENCE.txt`, and `latest*.yml`.

## 4. Clean Windows Install & Persistence Check (`ST-07`)

On a clean Windows user account:

- [ ] App opens cleanly with sample Library items.
- [ ] Adding an item persists after closing and reopening.
- [ ] **Print Now** and **Print Queue** open the native print dialog; print 1 label on A4 or roll.
- [ ] Uninstall and reinstall preserves saved data.
- [ ] Confirm `%APPDATA%\Babin Rentals Sticker App\` (or `babin-rentals-sticker-app`) holds `app-storage.json`.
- [ ] Confirm **Build Mac App** still produces a working macOS bundle.

## 5. Physical Print, Cut & Scan Acceptance

- [ ] Test print on A4, A3, Letter, and thermal roll printers.
- [ ] Verify vinyl cutter registration marks align on actual media.
- [ ] Scan printed barcodes and QR codes with both a phone camera and USB scanner — including small labels (`h < 25 mm` with 2-module quiet zones).
- [ ] Run `npm run test:e2e` and `node scripts/capture-skin-evidence.mjs` locally on desktop (`UI-10`) to visually review screenshots before tagging.
