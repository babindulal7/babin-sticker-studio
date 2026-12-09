#!/bin/bash
# Install the reviewed, locally checked-out main branch as a native Mac application.
set -euo pipefail

fail() { printf 'Sticker Studio: %s\n' "$*" >&2; exit 1; }

[[ "$(uname -s)" == Darwin && "$(uname -m)" == arm64 ]] || fail "Run on an Apple Silicon Mac using native Terminal."
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
[[ "$(git branch --show-current)" == main ]] || fail "Switch to main first; do not install a PR branch."
[[ -z "$(git status --porcelain)" ]] || fail "Working tree is not clean. Keep or commit your changes before installing."
command -v node >/dev/null || fail "Install Node.js 22.12 or newer (22.x)."
node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major === 22 && minor >= 12 ? 0 : 1)' || fail "Use Node.js 22.12+ within the 22.x release."
command -v npm >/dev/null || fail "npm is required."

app_name="Babin Rentals Sticker App.app"
install_dir="$HOME/Applications"
installed="$install_dir/$app_name"
check_closed() {
  if pgrep -f '[B]abin Rentals Sticker App\.app/Contents/MacOS/' >/dev/null; then
    fail "Quit Sticker Studio before installing an update."
  fi
}
check_closed
mkdir -p "$install_dir"

build_dir=""
stage_dir=""
backup_dir=""
cleanup() {
  local rc=$?
  if [[ -n "$backup_dir" && -d "$backup_dir/$app_name" && ! -e "$installed" ]]; then
    if ! mv "$backup_dir/$app_name" "$installed"; then
      printf 'Restore manually from %s\n' "$backup_dir/$app_name" >&2
    fi
  fi
  [[ -z "$stage_dir" ]] || rm -rf "$stage_dir"
  [[ -z "$build_dir" ]] || rm -rf "$build_dir"
  return "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
build_dir="$(mktemp -d "${TMPDIR:-/tmp}/babin-sticker-build.XXXXXX")"
stage_dir="$(mktemp -d "$install_dir/.sticker-stage.XXXXXX")"

printf 'Building reviewed commit %s\n' "$(git rev-parse --short HEAD)"
npm ci
npm test
node scripts/check-electron-security.mjs
npm run build
./node_modules/.bin/electron-builder --mac --arm64 --dir --publish never "-c.directories.output=$build_dir"

built="$build_dir/mac-arm64/$app_name"
[[ -d "$built" ]] || fail "Expected arm64 app bundle was not produced."
/usr/bin/ditto "$built" "$stage_dir/$app_name"
exe="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$stage_dir/$app_name/Contents/Info.plist")"
[[ -n "$exe" && -x "$stage_dir/$app_name/Contents/MacOS/$exe" ]] || fail "App executable missing."
# This is a local build from reviewed source, not a distributable Developer ID release.
# Electron Builder 24 can skip signing when no certificate is available, leaving
# stale signatures on the modified Electron bundle. Keep valid signatures intact;
# otherwise re-sign this freshly built staging bundle only, then verify again.
if ! /usr/bin/codesign --verify --deep --strict "$stage_dir/$app_name"; then
  printf 'Signing locally built app with an ad-hoc signature...\n'
  /usr/bin/codesign --force --deep --sign - --timestamp=none --preserve-metadata=entitlements "$stage_dir/$app_name" || fail "Local signing failed; the installed copy was not changed."
fi
/usr/bin/codesign --verify --deep --strict --verbose=2 "$stage_dir/$app_name" || fail "App signature verification failed; the installed copy was not changed."

check_closed
[[ ! -L "$installed" ]] || fail "Installed app is a symbolic link; replace it manually."
if [[ -e "$installed" ]]; then
  [[ -d "$installed" ]] || fail "Unexpected file at the app installation path."
  mkdir -p "$install_dir/.sticker-studio-backups"
  backup_dir="$(mktemp -d "$install_dir/.sticker-studio-backups/previous.XXXXXX")"
  mv "$installed" "$backup_dir/$app_name"
fi
mv "$stage_dir/$app_name" "$installed"
printf 'Installed %s\n' "$installed"
if [[ -n "$backup_dir" ]]; then
  printf 'Previous app retained at %s\n' "$backup_dir/$app_name"
fi
printf 'Application data has not been removed. Open the app in Finder or use: open "%s"\n' "$installed"
