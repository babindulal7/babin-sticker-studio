# Repository hygiene

## What the CI check blocks

`node scripts/check-repo-hygiene.mjs --base origin/main` runs on every pull request. It fails when the pull request **adds**:

- a screenshot at the top of the repository (`*.png` in the root folder), or
- a spreadsheet anywhere (`.xlsx`, `.xls`, `.xlsm`). Exports can hold private inventory data.

`tests/fixtures/` and `tests-e2e/fixtures/` are allowed, for test inputs.

The check looks only at files the pull request adds, so files already in the repository are not flagged.

## Already in the repository

The ST-07 audit found these tracked files. This work did not remove or untrack any of them.

| Files                                                                                               | Why they are there                                                              | Suggested owner decision                                                      |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `dist/index.html`, `dist/assets/index-BgdPjedh.js`                                                  | Output of `npm run build`. The desktop scripts build it again before packaging. | Stop tracking `dist/` (`git rm -r --cached dist`) and add it to `.gitignore`. |
| 13 debug screenshots in the root folder (`dbg*.png`, `debug*.png`, `designer-*.png`, `print-*.png`) | Debugging captures                                                              | Delete them, or keep them outside the repository.                             |
| `products-export-2026-05-26-with-categories.xlsx`                                                   | An inventory export. Private business data.                                     | Move it outside the repository.                                               |

`.gitignore` already blocks new copies of these names. It does not remove files that are already tracked.

## Why nothing was removed

- On their next pull, git removes a tracked file from another person's folder if that copy is unchanged. The inventory export may be the only copy somebody has.
- Removing a file from history needs a history rewrite and a force push. The roadmap requires approval for that.

Options for the owner:

1. Keep the current state. The check still blocks new files of these kinds.
2. Stop tracking `dist/` and the debug screenshots, and keep local copies.
3. Also rewrite history to remove the spreadsheet and screenshots. This needs a force push, and everyone must re-clone.
