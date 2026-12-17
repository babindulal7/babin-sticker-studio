# Navigation and settings organization

Status: approved by the owner on 2026-12-17.

## Intent

Make it faster for the owner and staff to find things while printing. (The why is our reading; the owner approved the design that came with it.)

## Goals

- Four menu entries on desktop, tablet and phone: Library, Designer, Print Queue, Production. No More sheet.
- Import is a button on the Library page.
- Print Queue has three tabs: Queue, Job history, Verify.
- One Verify place. It checks the current print job and looks up any printed label.
- Settings keeps four tabs, each with one subject.
- The two decisions approved on 2026-12-16 (A5) that were not done yet: the Production overview button opens Job history, and update information shows only on the Updates tab.

## Non-goals

- No change to stored settings, items, queue, history or backup format.
- No change to label artwork, print geometry or the Designer.
- No new settings.

## Anti-goals

- A scan check in progress loses its reads when the user changes tab.
- A reset button changes measured cutter values without asking.
- A link or button that used to reach Import, Job history or Verify stops working.

## Approaches considered

1. **Four entries with tabs on Print Queue (picked).** Reuses the menu work on the unmerged branch `feat/nav-four-destinations` (commit `ed1ca1b`). Job history is one click further away than today.
2. Keep seven entries and group them under headings. Smaller change, but Job history and Verify would still jump to the bottom of the print panel, and the phone would still need More.
3. Make Job history and Verify full pages. Matches the roadmap's "Print History" main view, but the scan check depends on the live print plan, so the plan would have to move out of the print page first.

The owner approved approach 1, knowing that it changes the roadmap's list of main views: Print History becomes a tab.

## Design

### Menu

| Entry       | Shortcut | Notes                                                                 |
| ----------- | -------- | --------------------------------------------------------------------- |
| Library     | Alt+1    | Has the Import button. The empty Library keeps its own Import button. |
| Designer    | Alt+2    | No change                                                             |
| Print Queue | Alt+3    | Tabs: Queue, Job history, Verify                                      |
| Production  | Alt+4    | Tools: Overview, Dimensions, Costs, Placement, Layout draft           |

To keep the Library buttons on one line, Custom sizes moves into the Library's More menu.

Alt+5 does nothing. The Import page still exists and marks no menu entry except Library, which is where it is opened from.

### Print Queue tabs

- Queue: everything on the panel today except job history and the scan check.
- Job history: the job history panel. Starting a reprint returns to Queue, where the sheet and Print button are.
- Verify: "Scan check after printing" for the current job, then "Find a printed label", which is the lookup and batch scan that Production has today. When no job is queued, the scan check says why and the lookup still works.
- All three panels stay mounted.
- The Print button stays visible under every tab (owner decision of 2026-12-12: keep a visible Print action).

### Settings tabs

- Brand & stickers: business details; logo (upload and position); sticker look (colour, code type, text size); what shows on the sticker (phone, category badge, "If found", codes on small labels); QR link. A "Reset sticker defaults" button.
- Printing: paper; cutter (bleed, gap, cut marks); printer calibration; cutter calibration. A "Reset paper and cutter defaults" button.
- Backup: export, import, safety snapshot and roll back.
- Updates: the update panel, plus the advice to export a backup before installing a release.
- Each reset lists what it changes and asks first. Neither touches calibration, brand details, the uploaded logo or the QR link.

## Left to the builder

- Wording of help text, and the exact order of fields inside a group.
