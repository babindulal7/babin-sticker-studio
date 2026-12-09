# Apple Silicon Mac: standalone app and Git updates

Use the local installer on your own Mac (not a CI runner). It builds an arm64 .app from the checked-out main branch and installs it in your personal Applications folder. There is no hosted updater, account token in the app, or additional service. Install only from reviewed and merged changes.

## First installation

Requirements: Apple Silicon Mac, native Terminal, Git, Node.js 22.12+ within the 22.x line, npm, and repository access. Network access is needed for Git and dependency/build downloads; it is not needed for normal local sticker work.

```bash
mkdir -p "$HOME/Projects"
cd "$HOME/Projects"
git clone https://github.com/babindulal7/babin-sticker-studio.git
cd babin-sticker-studio
git switch main
git pull --ff-only origin main
bash scripts/install-mac-app.sh
open "$HOME/Applications/Babin Rentals Sticker App.app"
```

If the repository is private, authenticate Git using your existing approved GitHub credentials. Do not paste a token into a command or put credentials in the app.

## Every subsequent approved update

Quit the app completely (Cmd+Q), then:

```bash
cd "$HOME/Projects/babin-sticker-studio"
git switch main
git pull --ff-only origin main
bash scripts/install-mac-app.sh
open "$HOME/Applications/Babin Rentals Sticker App.app"
```

A pull request is not a release: review and merge it first. The script does not merge PRs, deploy services, or update the live Rental OS database. If Git refuses a fast-forward or reports local changes, resolve those separately without resetting or deleting work.

The script checks the clean main branch, Node version, unit tests, desktop security checks, bundle executable and code signature before replacing the installed app. If the packaged staging bundle lacks a valid signature, the installer applies a local ad-hoc signature (preserving existing entitlements) and repeats strict verification. No Apple Developer certificate is required for this local-only workflow. It does not notarize the app or change Gatekeeper settings. If signing or verification still fails, stop and report the error; do not bypass verification. The previous app is retained in `~/Applications/.sticker-studio-backups/`. It does not launch the application automatically.

## Data and rollback

Before upgrading, use the app's backup export if available and, after quitting, copy the application's data folder to a safe separate location. The Electron store is normally at `~/Library/Application Support/Babin Rentals Sticker App/app-storage.json`; verify the actual path on the Mac. The installer does not touch this folder, but later app versions could migrate its contents. A binary rollback alone is not a data rollback.

If an update fails before replacement, the current app stays in place. If a newly installed app fails after launch, quit it, move the new app aside in Finder, and copy the previous app from the backup directory into ~/Applications. Restore data only if necessary, from a verified backup. Do not remove macOS security protections; local signing is not the same as Developer ID notarization.

## Mac acceptance before routine use

- Fresh install and Finder/Dock launch on the M4 Mac.
- Create a sample label, save it, quit and reopen; verify persistence.
- Install again from a reviewed main commit; verify saved items, settings and print history.
- Test PDF output, actual A4 and thermal printing, and offline operation.
- Check failure handling and rollback using synthetic data.

Do not report Mac installation or physical printing as verified until these checks actually pass on the device.
