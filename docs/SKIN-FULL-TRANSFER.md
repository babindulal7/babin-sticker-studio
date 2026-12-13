# Skin source transfer and desktop release evidence

Canonical source: [Skin CF3](https://github.com/babindulal7/uiux-skin-bros/blob/61cb6a68f4285e8c0e505f2a7a9ef16ff8bce7b7/ux1/build/Babin_Rentals_OS_Prototype_2026-12-12_r129-uxm-CF3.html). This is still a draft, not an accepted release. The source CSS blocks are the light/dark theme, br-uxmB1c final status override, br-compact-final, initial nav/filter CSS and br-settings-owner-layout-css.

- UI-01: extracted shared theme and final status variables into skinReference.js. Existing print-specific tokens, offline UI font and label font stay unchanged. Source uses Outfit/Hind; licensed offline assets and independent typography acceptance remain required.
- UI-02: actual desktop sidebar 216px, collapsed 60px and tablet rail 108px, active marker, accessible collapse toggle. Sticker header and navigation destinations remain independent.
- UI-03: shared theme/component rules already present; compact spacing now uses exact source values (16px gutter, 8px gap, 12px card, 16px section). Full visual component comparison remains required.
- UI-04: source filter dock 244px, existing hideable filter panel, sort and edit functionality retained.
- UI-05 through UI-07: existing Designer, Print and Production receive shared compact tokens. Keep control-side placement and safety gates; visual and interaction review remains required.
- UI-08: Settings uses compact horizontal tabs below 1280px and a 200px wide navigation track on desktop, matching the source layout pattern. Import uses the shared compact rules.
- UI-09 and UI-10: existing CI plus synthetic screenshot matrix (four widths, two themes, eight surfaces, two builds). Baseline is the preceding integration commit, not a screenshot of Skin itself. Review the 128 captures before claiming visual parity. Compare against the actual Skin reference separately.
- UI-11: existing six CI jobs, source contract tests and navigation regression; no gate removed. Record exact-head results independently.
- UI-12: existing manual desktop workflows and local installation scripts remain unchanged. Test-only packages are not approved for distribution; do not trigger paid or unapproved workflows, publish, install, or bypass signing and rollback gates.

No production merge or deployment. The full transfer is not complete until visual parity, exact-head CI, independent review and desktop acceptance are demonstrated.
