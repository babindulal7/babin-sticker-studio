import React, { useMemo } from "react";
import { customTemplateId } from "../../utils/customTemplate.js";
import { planJob } from "../../utils/jobPlanner.js";
import { cutterSpacing } from "../../utils/cutterUtils.js";
import { planSheets, expectedCutPath, ARTWORK_PX_PER_MM } from "../../utils/jobBundle.js";
import { rollPageName } from "../../utils/printUtils.js";
import { PlacedSticker } from "../print/PlacedSticker.jsx";
import { CutterMarks } from "../print/CutterMarks.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
export function CustomGeometryProof({ size, paper, mixed = true, cut = false, rollDpi = null }) {
  const { shape, w, h, radius } = size;
  const result = useMemo(() => {
    try {
      const id = customTemplateId({ shape, w, h, radius });
      // Synthetic identifiers only: this proof never uses real equipment or touches the actual queue.
      const line = (sku, templateId) => ({
        item: { id: sku, sku, name: "Synthetic geometry sample", category: "Camera" },
        templateId,
        qty: 1,
        options: { theme: "light", codeType: "qr" },
      });
      const queue = [line("DEMO-CUSTOM", id), ...(mixed && paper !== "Roll" ? [line("DEMO-STANDARD", "t2x")] : [])];
      const cutter = cut && paper !== "Roll" ? cutterSpacing({}) : null;
      // A roll is checked at the loaded roll stock's resolution, as the size check above it is.
      const plan = planJob(queue, { paperSize: paper, customGeometryProof: true, cutter, rollDpi });
      const sheets = planSheets(plan);
      return { id, plan, sheets, cutter };
    } catch (e) {
      return { error: e.message };
    }
  }, [shape, w, h, radius, paper, mixed, cut, rollDpi]);
  return (
    <section style={{ borderTop: "1px solid var(--border)", marginTop: 14, paddingTop: 12 }}>
      <h3>Shared geometry proof</h3>
      <p>Illustrative synthetic labels only. No print, cutter download, PDF export or queue action.</p>
      {result.error ? (
        <p role="alert">{result.error}</p>
      ) : (
        <>
          <div role="status" aria-live="polite">
            <p data-testid="custom-geometry-status">
              {result.plan.ok ? "Geometry checks passed" : "Geometry checks blocked"} · {result.plan.counts.placed}/
              {result.plan.counts.requested} labels placed
            </p>
            {result.plan.errors.map((e) => (
              <p key={e} role="alert">
                {e}
              </p>
            ))}
            {result.plan.unplaced.map((e, i) => (
              <p key={i}>
                {e.sku}: {e.reason}
              </p>
            ))}
          </div>
          <div style={{ maxWidth: "100%", overflowX: "auto", margin: "12px 0" }}>
            <StickerRender
              templateId={result.id}
              item={{ sku: "DEMO-CUSTOM", name: "Synthetic geometry sample", category: "Camera" }}
              scale={Math.min(3, 240 / size.w)}
              codeType="qr"
              showPhone={false}
            />
          </div>
          {result.plan.ok && (
            <div
              aria-hidden="true"
              data-testid="custom-proof-artwork"
              style={{ position: "fixed", left: -100000, top: 0, pointerEvents: "none" }}
            >
              {result.sheets.map((sheet) =>
                paper === "Roll" ? (
                  <div
                    key={sheet.pageId}
                    className="roll-label"
                    data-sku={sheet.page.items[0].entry.sku}
                    data-template-id={sheet.page.items[0].t.id}
                    style={{ page: rollPageName(sheet.page.items[0].t.id) }}
                  >
                    <StickerRender
                      templateId={sheet.page.items[0].t.id}
                      item={sheet.page.items[0].entry.item}
                      scale={ARTWORK_PX_PER_MM}
                      theme="light"
                      codeType="qr"
                      outline={false}
                    />
                  </div>
                ) : (
                  <div
                    key={sheet.pageId}
                    className="page-sheet"
                    style={{
                      position: "relative",
                      width: sheet.widthMm + "mm",
                      height: sheet.heightMm + "mm",
                      padding: 0,
                    }}
                  >
                    {sheet.page.items.map((pl) => (
                      <PlacedSticker
                        key={pl.entry._uniqueId}
                        placed={pl}
                        entry={pl.entry}
                        k={ARTWORK_PX_PER_MM}
                        bleed={result.cutter?.bleed || 0}
                        theme="light"
                        codeType="qr"
                        outline={false}
                      />
                    ))}
                    {result.cutter && (
                      <CutterMarks
                        pageW={sheet.widthMm}
                        pageH={sheet.heightMm}
                        width={sheet.widthMm + "mm"}
                        height={sheet.heightMm + "mm"}
                        sheetNo={sheet.index}
                        sheetCount={result.sheets.length}
                      />
                    )}
                  </div>
                )
              )}
            </div>
          )}
          {result.sheets.map((sheet) => (
            <div key={sheet.pageId} style={{ marginBottom: 12 }}>
              <p>
                Page {sheet.index}: {sheet.widthMm} × {sheet.heightMm} mm
              </p>
              <svg
                viewBox={`0 0 ${sheet.widthMm} ${sheet.heightMm}`}
                style={{
                  width: "100%",
                  maxWidth: 330,
                  background: "#fff",
                  border: "1px solid #888",
                }}
                aria-label="Read-only planned label positions"
              >
                {sheet.placements.map((pl, i) => (
                  <g key={i}>
                    <rect x={pl.x} y={pl.y} width={pl.w} height={pl.h} fill="#eee" stroke="#333" strokeWidth=".4" />
                    <polyline
                      points={expectedCutPath(pl, 0)
                        .map((p) => p.x + "," + p.y)
                        .join(" ")}
                      fill="none"
                      stroke="#c22"
                      strokeWidth=".5"
                    />
                    <text x={pl.x + 2} y={pl.y + 6} fontSize="3" fill="#111">
                      {pl.sku}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
