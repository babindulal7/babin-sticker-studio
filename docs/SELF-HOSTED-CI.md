# Sticker Studio self-hosted integration CI

## Runner allocation (since 17 December 2026)

For pushes to `main` and pull requests from branches in this repository:

| Check                                              | Runner                                       |
| -------------------------------------------------- | -------------------------------------------- |
| Lint, format and typecheck                         | Either Mac runner                            |
| Unit tests on Node 22 and Node 24                  | Either Mac runner                            |
| Test & Build (Node 22, Ubuntu) (legacy name)       | BABIN-MAC-FULL-CI                            |
| Unit test coverage                                 | BABIN-MAC-FULL-CI                            |
| Browser acceptance (Chromium)                      | Either Mac runner; the only full browser run |
| Browser acceptance (dedicated macOS ARM64)         | Either Mac runner; reports the run above     |
| Full CI (dedicated macOS ARM64)                    | BABIN-MAC-FULL-CI; requires the run above    |
| Windows verification (unit, Electron, screenshots) | BABIN-WIN-STICKER                            |

Pull requests from forks run only on GitHub-hosted Linux and never reach these machines. Both Mac runners, Babins-Mac-mini and BABIN-MAC-FULL-CI, are on the same Mac mini and share one Chromium cache.

A Windows failure is reported only by the Windows verification check. If branch protection is turned on, make that check required too.

The rest of this page records the PR #64 setup. Where it differs, the table above is current.

## PR #64 setup (December 2026)

PR #64's trusted integration branch is routed to the dedicated Windows X64 runner BABIN-WIN-STICKER. Push and same-repository PR runs share a concurrency group; the exact source head is checked on Windows even while the PR has conflicts. Foreign PRs never target the self-hosted machine through this rule. Other branches retain the existing hosted workflow; no paid fallback is configured for the integration branch.

All six existing CI jobs retain their checks: formatting, zero-warning ESLint, typecheck, Node 22 and 24 tests, build/bundle/security/hygiene, coverage, Chromium, actual native Electron PDF and storage smoke, and matched Skin screenshots. The legacy Test & Build job name is retained for check-name compatibility. The Windows native smoke uses an isolated temporary profile and keeps the same assertions; the Linux-specific AppArmor wrapper is not executed on Windows and remains unchanged. A Windows failure is a failure, not a skipped release gate.

macOS acceptance, signing and packaging remain separate and unverified. Linux-specific acceptance is still required if releasing Linux builds. No release package is published or installed by this CI. No real printer, app data, credentials, production systems or OS security settings may be touched. The dedicated runner must be trusted and have a clean work area, with no production credentials available to job processes. Stop on an unexpected runner or failed isolation check.

GitHub-hosted compute allowance is exhausted; Windows CI uses existing hardware, no paid runner or fallback. Screenshot and coverage artifacts remain subject to account storage limits. No extra paid resources are authorized. A green exact-head run does not resolve PR conflicts or replace independent review, physical printer testing, or platform release gates.
