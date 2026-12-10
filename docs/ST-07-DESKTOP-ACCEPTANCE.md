# ST-07 desktop persistence acceptance — PR #25

Status: **NOT RUN**. Owner or independent desktop verifier must record results. This is not production approval.

## Safety setup

- Use a disposable VM or separate test OS user account, not the production app profile. The Electron app stores data under its normal userData folder even when run from a different checkout. Do not open a candidate build against live inventory.
- Use only synthetic items, backup files and print jobs; do not connect Rental OS or a real printer. No deployment or paid service is required.
- Record OS version, exact candidate commit, Node version, and test evidence. Install lockfile dependencies with `npm ci`; run `npm test`, `npm run build`, `npm run test:e2e`, and `node scripts/check-electron-security.mjs`. Start the candidate with `npm run desktop:start` in the disposable environment.

## Required cases

| ID  | Steps                                                                                                        | Pass criterion                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Add synthetic item and queue; restart app.                                                                   | Both survive restart.                                                                                                                                                                    |
| D2  | Minimize first instance; launch same candidate again in same test user session.                              | First window restores/focuses; only one editing instance remains.                                                                                                                        |
| D3  | Create synthetic backup A; edit item and queue to B; restore A using replace; use undo restore.              | A appears after restore; B returns on undo, including queue and settings.                                                                                                                |
| D4  | Restart after creating a restore snapshot, then reopen settings and undo.                                    | Snapshot remains available across restart; restored content is correct.                                                                                                                  |
| D5  | Exercise cancelled print and a controlled failed print using only a virtual/test printer, not actual labels. | No phantom print success; dialog/window closes and temporary print file is cleaned up. If a failure cannot be induced, mark failed-print physical acceptance NOT RUN, do not claim PASS. |
| D6  | Repeat case D2 while no print dialog is active; change synthetic item and restart.                           | No duplicate writer and no lost save.                                                                                                                                                    |

Browser/IPC failure cases and duplicate queue merge are covered by `tests/persistenceSafety.test.js`; a passing stub test does not prove packaged Electron behavior.

## Evidence

Record PASS / FAIL / NOT RUN for each case, actual observations, screenshots with synthetic data only, exact tested SHA, and reviewer name. Any unexplained data loss, duplicate writer, restore failure, or print cleanup regression blocks acceptance. Retain both backups. Do not merge on the strength of this checklist alone.
