import React, { useMemo, useState } from "react";
import { customTemplateId } from "../../utils/customTemplate.js";
import { planJob } from "../../utils/jobPlanner.js";
import { cutterSpacing } from "../../utils/cutterUtils.js";
import { planSheets, expectedCutPath, ARTWORK_PX_PER_MM } from "../../utils/jobBundle.js";
import { rollPageName } from "../../utils/printUtils.js";
import { PlacedSticker } from "../print/PlacedSticker.jsx";
import { CutterMarks } from "../print/CutterMarks.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { InlineAlert, StatusChip } from "../common/index.js";
export function CustomGeometryProof({ size, paper }) {
  const [mixed, Mixed] = useState(true),
    [cut, Cut] = useState(false);
  // The parent rebuilds the size object on every render, so keep the memo keyed on the
  // primitive geometry values instead of the object identity.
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
      const plan = planJob(queue, { paperSize: paper, customGeometryProof: true, cutter });
      const sheets = planSheets(plan);
      return { id, plan, sheets, cutter };
    } catch (e) {
      return { error: e.message };
    }
  }, [shape, w, h, radius, paper, mixed, cut]);
  return (
    <section className="prod-proof">
      <h4 className="ui-card-title">Shared geometry proof</h4>
      <p className="prod-note">
        Illustrative synthetic labels only. No print, cutter download, PDF export or queue action.
      </p>
      {paper !== "Roll" && (
        <div className="prod-stack">
          <label className="ui-check">
            <input type="checkbox" checked={mixed} onChange={(e) => Mixed(e.target.checked)} />
            <span>Mix with standard 51 × 25 mm label</span>
          </label>
          <label className="ui-check">
            <input type="checkbox" checked={cut} onChange={(e) => Cut(e.target.checked)} />
            <span>Reserve vinyl cutter marks</span>
          </label>
        </div>
      )}
      {result.error ? (
        <InlineAlert tone="error">{result.error}</InlineAlert>
      ) : (
        <>
          <div className="prod-stack" data-testid="custom-geometry-status">
            <StatusChip tone={result.plan.ok ? "green" : "red"}>
              {result.plan.ok ? "Geometry checks passed" : "Geometry checks blocked"} · {result.plan.counts.placed}/
              {result.plan.counts.requested} labels placed
            </StatusChip>
          </div>
          {result.plan.errors.length > 0 && (
            <InlineAlert tone={result.plan.ok ? "warn" : "error"}>
              <ul className="prod-list">
                {result.plan.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </InlineAlert>
          )}
          {result.plan.unplaced.length > 0 && (
            <ul className="prod-list">
              {result.plan.unplaced.map((e, i) => (
                <li key={i}>
                  {e.sku}: {e.reason}
                </li>
              ))}
            </ul>
          )}
          <div className="prod-proof-preview">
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
          <div className="prod-legend">
            <span>
              <span className="prod-swatch prod-swatch--box" aria-hidden="true" />
              Grey box = label
            </span>
            <span>
              <span className="prod-swatch prod-swatch--cut" aria-hidden="true" />
              Red line = cut path
            </span>
          </div>
          {result.sheets.map((sheet) => (
            <div key={sheet.pageId} className="prod-stack">
              <p className="prod-note">
                Page {sheet.index}: {sheet.widthMm} × {sheet.heightMm} mm
              </p>
              <svg
                className="prod-proof-svg"
                viewBox={`0 0 ${sheet.widthMm} ${sheet.heightMm}`}
                aria-label="Read-only planned label positions"
              >
                {sheet.placements.map((pl, i) => (
                  <g key={i}>
                    <rect className="prod-proof-rect" x={pl.x} y={pl.y} width={pl.w} height={pl.h} strokeWidth=".4" />
                    <polyline
                      className="prod-proof-cut"
                      points={expectedCutPath(pl, 0)
                        .map((p) => p.x + "," + p.y)
                        .join(" ")}
                      strokeWidth=".5"
                    />
                    <text className="prod-proof-text" x={pl.x + 2} y={pl.y + 6} fontSize="3">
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
