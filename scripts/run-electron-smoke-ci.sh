#!/usr/bin/env bash
# GitHub-hosted Ubuntu only; grant user namespaces to the exact test executable,
# not the whole machine. Do not disable Chromium's sandbox or AppArmor.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != true || "${RUNNER_ENVIRONMENT:-}" != github-hosted || "${RUNNER_OS:-}" != Linux ]]; then
  echo "This wrapper is restricted to disposable GitHub-hosted Linux runners." >&2
  exit 1
fi
binary="$(node -p 'require("electron")' | tail -n 1)"
binary="$(realpath "$binary")"
expected="$(realpath node_modules/electron/dist/electron)"
[[ "$binary" == "$expected" && -x "$binary" && "$binary" =~ ^/[a-zA-Z0-9_./-]+$ ]] || { echo "Unexpected Electron executable"; exit 1; }
echo "Electron executable: $binary"
file "$binary"
ldd "$binary" | tee /tmp/babin-electron-ldd.txt
if grep -q 'not found' /tmp/babin-electron-ldd.txt; then
  echo "Electron runtime library missing"; exit 1
fi
profile=""
cleanup() {
  if [[ -n "$profile" ]]; then
    sudo apparmor_parser -R "$profile" || true
    rm -f "$profile"
  fi
}
trap cleanup EXIT
if [[ -r /proc/sys/kernel/apparmor_restrict_unprivileged_userns ]]; then
  restriction="$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns)"
  echo "AppArmor unprivileged user namespace restriction: $restriction"
  if [[ "$restriction" == 1 ]]; then
    command -v apparmor_parser >/dev/null || { echo "AppArmor parser is unavailable"; exit 1; }
    profile="$(mktemp)"
    printf 'abi <abi/4.0>,\ninclude <tunables/global>\nprofile babin-electron-ci "%s" flags=(unconfined) {\n  userns,\n}\n' "$binary" > "$profile"
    sudo apparmor_parser -r "$profile"
    echo "Loaded exact-executable, temporary AppArmor userns profile."
  fi
fi
# Explicit launch diagnostics, no --no-sandbox or global sysctl overrides.
xvfb-run -a node scripts/smoke-electron.mjs
