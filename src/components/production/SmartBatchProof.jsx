import React, { useMemo, useState } from "react";
import { planSmartProofBatch } from "../../utils/smartStickerPrintProof.js";

/** Synthetic mixed-size placement only; this never writes to a production queue. */
export function SmartBatchProof({ settings, overrides, canAdd, paper = "A4", rollDpi = null }) {
  const [drafts, setDrafts] = useState([]);
  const [quantity, setQuantity] = useState("1");
  const [rollWidth, setRollWidth] = useState("80");
  const [orientation, setOrientation] = useState("portrait");
  const result = useMemo(() => {
    if (!drafts.length) return null;
    try {
      return planSmartProofBatch(drafts, { paper, rollDpi, rollWidth: Number(rollWidth), orientation });
    } catch (error) {
      return { ok: false, errors: [error.message], pages: [] };
    }
  }, [drafts, paper, rollDpi, rollWidth, orientation]);
  const qty = Number(quantity);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= 50;
  const total = drafts.reduce((sum, draft) => sum + draft.qty, 0);
  return (
    <section className="prod-stack" aria-label="Mixed-size sheet proof">
      <h4 className="ui-card-title">Mixed-size sheet and roll proof</h4>
      <p className="prod-note">Placement estimate only. No print, PDF download, cutter export, or inventory changes.</p>
      <div className="prod-row" style={{ flexWrap: "wrap" }}>
        <label>
          Copies <input type="number" min="1" max="50" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </label>
        <button
          className="ui-btn ui-btn--secondary ui-btn--sm"
          type="button"
          disabled={!canAdd || !validQty || drafts.length >= 40 || total + qty > 200}
          onClick={() => setDrafts((old) => [...old, { settings: { ...settings }, overrides: { ...overrides }, qty }])}
        >
          Add current design to proof
        </button>
        <button
          className="ui-btn ui-btn--secondary ui-btn--sm"
          type="button"
          disabled={!drafts.length}
          onClick={() => setDrafts([])}
        >
          Clear proof
        </button>
      </div>
      {drafts.map((draft, index) => (
        <div className="prod-row" style={{ flexWrap: "wrap" }} key={index}>
          <span>
            {draft.settings.width} × {draft.settings.shape === "circle" ? draft.settings.width : draft.settings.height}{" "}
            mm · {draft.settings.mode} · {draft.qty} copies
          </span>
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            type="button"
            onClick={() => setDrafts((old) => old.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      {paper === "Roll" ? (
        <label>
          Proof roll (mm){" "}
          <input type="number" min="20" max="120" value={rollWidth} onChange={(e) => setRollWidth(e.target.value)} />
        </label>
      ) : (
        <label>
          Sheet orientation
          <select value={orientation} onChange={(e) => setOrientation(e.target.value)}>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>
      )}
      {result && (
        <>
          <p role="status">
            {result.ok ? "Preflight passed" : "Preflight blocked"} · {result.placed ?? 0}/{result.requested ?? total}{" "}
            placed
            {result.rollLengthMm != null
              ? " · Approx. " + result.rollLengthMm.toFixed(1) + " mm of roll"
              : " · " + result.pages.length + " sheets"}
          </p>
          {result.errors.length > 0 && (
            <ul className="prod-list">
              {result.errors.slice(0, 10).map((error, i) => (
                <li key={i}>{error}</li>
              ))}
            </ul>
          )}
          {result.pages.slice(0, 3).map((page, i) => (
            <svg
              key={i}
              aria-label={"Placement proof page " + (i + 1)}
              viewBox={`0 0 ${page.widthMm} ${page.heightMm}`}
              style={{ maxWidth: 300, width: "100%", background: "#fff", border: "1px solid #aaa" }}
            >
              {page.items.map((p) => (
                <g key={p.item.id}>
                  {["circle", "oval"].includes(p.item.shape) ? (
                    <ellipse
                      cx={p.x + p.w / 2}
                      cy={p.y + p.h / 2}
                      rx={p.w / 2}
                      ry={p.h / 2}
                      fill="#eee"
                      stroke="#666"
                      strokeWidth="0.3"
                    />
                  ) : (
                    <rect
                      x={p.x}
                      y={p.y}
                      width={p.w}
                      height={p.h}
                      rx={p.item.art.radius}
                      fill="#eee"
                      stroke="#666"
                      strokeWidth="0.3"
                    />
                  )}
                  <text
                    x={p.x + p.w / 2}
                    y={p.y + p.h / 2}
                    fill="#222"
                    fontSize="3"
                    textAnchor="middle"
                    dominantBaseline="middle"
                  >
                    {p.item.id}
                  </text>
                </g>
              ))}
            </svg>
          ))}
          {result.pages.length > 3 && (
            <p className="prod-note">Showing the first three pages of the placement estimate.</p>
          )}
        </>
      )}
    </section>
  );
}
