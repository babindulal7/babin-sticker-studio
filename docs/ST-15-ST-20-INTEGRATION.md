# Combined roadmap core candidate

Preserves the ST-13/14 combined candidate and integrates the ST-15, ST-17, ST-19 and ST-20 source changes from their original draft branches. The job history reducer retains both accepted step timestamps and the last failed-print map. Production counts require actual cut and verification events, not an assumed step from applied status. No job history schema changes, no live access, no production deployment.

Original claim PRs remain open; review and CI required. ST-16 and ST-18 are claimed by another agent and not included here. Core modules do not imply completed interfaces, persistence, physical acceptance or production printing. Cost estimates remain estimates. The cost module's legacy verifiedLabelCount(view) behavior needs review before any use as a cost-per-verified denominator: applied status may not imply verification. Use actual recorded verification steps where applicable.
