# Print, cut and job history (ST-11)

Status: implemented on `roadmap/st0102-planner` (PR #8). Not merged. Printing and cutting are not checked on a real printer, cutter or scanner. Those checks need an operator (see "Still needs the bench").

## What a job records

Every print, bundle export and cut is written to an append-only history (`src/utils/jobHistory.js`). No running total is stored. Each count is folded from the events, so a repeated, merged or refused event cannot count a label twice.

| Step                                                           | Event                                  | What it counts as                         |
| -------------------------------------------------------------- | -------------------------------------- | ----------------------------------------- |
| Labels sent to the printer                                     | `print_submitted`                      | Waiting for a result. Not printed         |
| Operator confirms the labels came out                          | `printed`                              | Printed                                   |
| Print cancelled in the dialog                                  | `print_cancelled`                      | Nothing. The labels can be printed again  |
| Print failed, or the operator says the labels did not come out | `print_failed`                         | Nothing. The labels can be printed again  |
| Job bundle saved                                               | `bundle_exported`                      | The zip's name, SHA-256 and size          |
| Cut confirmed, verified, applied                               | `cut_confirmed`, `verified`, `applied` | The next stage, for printed labels only   |
| Reprint requested                                              | `reprint_requested`                    | Printed labels are spoiled, with a reason |

## Rules the history enforces

- A print is recorded as sent before the print dialog opens. If the history cannot be written, nothing is printed.
- A print is counted only after the operator confirms it on the print page (`AwaitingPrints`). The browser print dialog cannot report whether the labels came out.
- A label already confirmed as printed cannot be sent to the printer again. The only way to print it again is a reprint, and a reprint needs a reason.
- A reprint keeps each label's SKU and copy number and records the job it reprints. It must use the same paper format and cutter setting as that job. The job card blocks a mismatch.
- A change to the geometry, the settings, or the printer or cutter calibration makes a new revision of the job. Repeating the same print reuses the revision.
- A cut can be confirmed only on a revision that has a cutter.

## Where it is kept

- The history is saved with the app's other data: localStorage, and the desktop storage file in the desktop app.
- Backup export includes the history. If the history cannot be read, no backup is made.
- Restore merges the history. Events the backup has are added, and events already on this computer are kept. A history the app cannot read, or one from a newer version, is skipped and reported. The rest of the backup still restores.
- Job bundle export is desktop only, because the print PDF is made by the desktop app. The zip holds the print PDF, the cut files, a README and a manifest. Its SHA-256 is recorded with the revision.

## Acceptance (ROADMAP ST-11)

| Criterion                                    | Where it is covered                                                                                                                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cancellation is not counted as printed       | "a print that is cancelled or fails counts nothing"; "a cancelled print frees its labels, and printing again reuses the same revision"                                                                                   |
| Reprinting a subset keeps SKU and audit link | "a reprint keeps the SKU and copy number of each label it reprints"; "a reprint prints the same SKU and copy number again, under the next reprint id"; "a reprint spoils the old sticker, and its new print counts once" |
| History survives restart and backup          | "a backup round trip gives the same totals" (`jobHistory.test.js`); backup and restore tests in `profileBackup.test.js` and `storage.test.js`                                                                            |
| No double counting                           | "two devices confirming the same label count it once, and the second confirmation is refused"; "the same event id twice is one event"; "merging is order-free, and merging again changes nothing"                        |

## Changed files

- New: `src/utils/jobHistory.js`, `src/utils/jobHistoryActions.js`, `src/components/print/useJobHistory.js`, `src/components/print/JobHistoryPanel.jsx`, `tests/jobHistory.test.js`, `tests/jobHistoryActions.test.js`, `tests/jobHistoryPanel.test.js`, `docs/PRINT-BUNDLE-AND-JOB-HISTORY.md`.
- Changed: `src/components/print/PrintView.jsx` (recording, reprint, job bundle export, job history panel), `BabinRentals-StickerApp.jsx` (restore announces the history change and reports a skipped history), `src/components/common/SettingsModal.jsx` (backup export includes the history), `src/utils/profileBackup.js`, `src/utils/storage.js`, `src/config/tokens.js`, `src/utils/jobPlanner.js` (doc comment only), `electron/main.cjs`, `tests/profileBackup.test.js`, `tests/storage.test.js`.

## Tests run

- `run-tests.sh /home/claude/babin-sticker-studio jobHistory`: 78 pass across `jobHistory`, `jobHistoryActions` and `jobHistoryPanel`.
- Full suite: 446 tests, 436 pass. The 7 failures are the QR (5) and Code 128 (2) checks that need the real `qrcode` and `jsbarcode` packages. The local harness stubs those packages, and CI runs them. ST-10 was green on CI for `e2e2e48`.
- The app bundles cleanly, and the harness's syntax check of `electron/*.cjs` reports no errors.

Not covered by automated tests: the React hook's write queue in `useJobHistory.js`, and the print, cancel, reprint and export handlers in `PrintView.jsx`. Those were checked by the bundle build and the panel's render tests only. They need a run in a browser and in the desktop app (see below).

## Known risks

1. Printing and cutting are not proven on hardware. Software tests cannot show that a printed code scans or that a cut lands on its sticker.
2. Printer calibration moves the printed artwork but not the cut file. The history records the profile versions, so a mismatch can be traced, but the app does not stop a job whose print and cut were made with different calibrations.
3. A revision's queue snapshot drops any text field longer than 2000 characters, such as embedded photos. Labels print from their text and codes, which do not need them. A reprint should still be checked against the original label.
4. Events are folded in timestamp order. A device whose clock runs far behind can record events that the history refuses when they arrive after newer ones. Stamps never go backwards on one device; they are not synchronised across devices.
5. A SKU and copy number used in a new job is refused as already printed. This is intended. Reprinting goes through the reprint path.
6. Each new event refolds the history. That is fine for thousands of events. It has not been measured at 20,000.
7. Browser print dialogs give no cancel signal. In the browser, the operator's confirmation is the only result. The desktop app reports cancellation.
8. The settings hash covers the whole settings object. An unrelated settings change makes a new revision of the same geometry.

## Still needs the bench

- Print a sheet at 100% on the Epson L3210 and check the 100 mm ruler.
- Scan the QR codes and Code 128 barcodes of the printed labels back to the bare SKU.
- Cut a sheet with the cutter and check the cut lands on each sticker.
- In the desktop app: print, cancel once, print again and confirm; reprint one label and confirm it keeps its SKU and copy number; export a job bundle and open it; restart the app; restore a backup into a clean profile.

## Next safe action

Review the diff and this document, then run the bench checks above. Nothing here should be merged before those checks pass. ST-13 is next in the roadmap. It needs the overlap check with draft PR #7 and PRs #5 and #6 first. Its first step is read-only fixture work. It makes no change to live Rental OS or Supabase without explicit approval.
