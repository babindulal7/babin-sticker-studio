# Dependency remediation candidate

Baseline PR #33 CI: 31 reported vulnerabilities (2 critical, 19 high, 9 moderate, 1 low).
Proposal run [48413414103](https://github.com/babindulal7/babin-sticker-studio/actions/runs/48413414103) resolved Electron 45.7.0, electron-builder 26.18.0, official SheetJS CE 0.20.3 and compatible lockfile updates. Linux unit tests (690), production build, desktop security and hygiene passed on the resolved candidate. Residual audit: 12 findings (1 high tar, 11 moderate packaging dependency findings). This is not a complete security sign-off. Remaining advisory chains are associated with build tooling; actual reachability needs review. Do not downgrade Electron Builder automatically or run forced upgrades.

SheetJS distribution source: https://docs.sheetjs.com/docs/getting-started/installation/nodejs/ . Exact tarball integrity is recorded in package-lock.json. Targets CVE-2023-30533 and CVE-2024-22363. No scanner suppressions.

Manifest and lockfile now committed from the proposal; temporary CI generator removed; normal CI must pass at this exact head. Mac workflow updated from Node 20 to 22 to match Vitest and existing Linux/Windows jobs. Native packaging and actual desktop runtime/print testing remain required. Do not install or publish until approved.
