# Skin transfer register (PR #64)

Status key: TODO, DOING, IMPLEMENTED, VERIFYING, PASS, BLOCKED. IMPLEMENTED is not PASS.

Base for this register: merge commit 9ea2529 plus 64c2e8f (main merged into the owner's 137f4ff).

| Task                                    | Status       | Evidence so far                                                                                                 | Remaining                                                                                                          |
| --------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Reconcile with main                     | PASS (local) | merge commit 9ea2529; 1283 unit tests, format, lint, typecheck, build, bundle, security, repo hygiene, coverage | browser suite running; CI on BABIN-WIN-STICKER pending                                                             |
| UI-01 tokens                            | IMPLEMENTED  | src/config/skinReference.js, tests/skinReference.test.js                                                        | Outfit/Hind not embedded (offline Inter kept, see docs); contrast audit                                            |
| UI-02 shell                             | IMPLEMENTED  | ui-shell.spec.js (21 tests)                                                                                     | collapse persistence, tooltips, focus after collapse                                                               |
| UI-03 shared kit                        | TODO         | none                                                                                                            | audit buttons, inputs, dialogs against Skin                                                                        |
| UI-04 Library                           | IMPLEMENTED  | ui-library.spec.js (16), sort and custom sizes restored                                                         | measured density, 320-1920 px matrix                                                                               |
| UI-05 Designer                          | IMPLEMENTED  | ui-designer.spec.js (10)                                                                                        | owner decision: controls stay on the right (docs/LIGHT-GREY-WORKSPACE.md)                                          |
| UI-06 Print                             | IMPLEMENTED  | ui-print.spec.js (6), sheetOrientation, rollEstimate                                                            | warning-only duplicates, sticky Print at each width                                                                |
| UI-07 Production, History, Verify       | IMPLEMENTED  | ui-production.spec.js (13), dashboard, navigationFollowups                                                      | measured layout                                                                                                    |
| UI-08 Import, Settings, Software Update | IMPLEMENTED  | ui-import.spec.js (7), SettingsModal shows version, read-only update                                            | round-trip fixtures for CSV, XLSX, backup                                                                          |
| UI-09 responsive and accessibility      | TODO         | none                                                                                                            | dedicated spec at 320, 375, 390, 430, 767, 768, 820, 834, 1024, 1279, 1280, 1440, 1920, short landscape, 200% zoom |
| UI-10 before and after screenshots      | TODO         | scripts/capture-skin-evidence.mjs (128 captures in CI)                                                          | run locally against baseline 658821a; review the images                                                            |
| UI-11 regression on exact head          | PARTIAL      | local gates above                                                                                               | browser suite, CI on the Windows runner                                                                            |
| UI-12 desktop packages                  | TODO         | docs/WINDOWS-INSTALL.md, desktop:win script                                                                     | build locally, no publish, record SHA-256 and signing status                                                       |

## Open findings (not fixed in this pass)

- Main's commit 8f37841 says every page is wrapped in ErrorBoundary. No file mounts it on main or here (the component exists in src/components/common/ErrorBoundary.jsx).
- The Mac runner readiness probe on verify/self-hosted-runner-readiness-20261213 was still queued when last checked.

## Decisions taken

- PR #68 was closed by the owner. This branch merges main directly; #64 already has the features #68 restored.
- Designer and Print controls stay on the right (owner decision, 12 Dec), not the left the roadmap wording asks for.
- Main's shared template catalog includes tsq, tcr and tov (selectable_for_os false). Kept.
- Test expectations: #64's strict assertions kept; main's relaxations rejected where they removed round-label rendering checks.
