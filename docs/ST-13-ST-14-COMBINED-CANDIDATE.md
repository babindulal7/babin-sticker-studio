# ST-13/ST-14 combined candidate

Base: PR #10 at b29e7dbc79373b980a542eec0144a7bbe2764529; includes PR #11 at c2d06604d4f4c21c174c606c61ef127769455b3d as a second parent. This is a draft branch only, not a merge to main.

The Import view has three distinct inputs: standard CSV/Excel product inventory, physical-unit JSON (ST-13), and optional read-only relationship catalog JSON (ST-14). The shared print planner remains unchanged from PR #10. Catalog preview has no queue, library or printing callbacks and no scannable location codes. Both sets of original tests are retained, with one combined browser regression.

Verification: run npm test, npm run build and npm run test:e2e using normal CI. Require successful combined CI and independent review. Do not merge PRs #7, #9, #10 or #11 separately while evaluating this candidate. Preserve original branches. Location identifier namespace is provisional; actual label renderer and physical acceptance remain pending. No live OS sync, database writes, deployment or additional spend.
