import React, { useEffect, useRef, useState } from "react";
import { C, TEMPLATES, suggestTemplate } from "../../config/tokens.js";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { defaultQueueOptions } from "../../utils/queueAdd.js";
import { cutShortReport, markShortenedText, onLabelSettled } from "../../utils/textFit.js";

const buttonStyle = {
  minHeight: 32,
  padding: "4px 10px",
  fontSize: 12,
  background: "none",
  border: `1px solid ${C.border}`,
  color: C.white,
  borderRadius: 6,
  cursor: "pointer",
};

// One row of the import preview, drawn as the label it would print, at a size the operator picks. Previous and Next step
// through the rows the preview lists. The text cut short on the label is named under it, with the text it prints and the
// full value, as the designer names it.
export function ImportLabelPreview({ row, settings, position = "", onPrevious = null, onNext = null, onClose }) {
  const [templateId, setTemplateId] = useState(() => suggestTemplate(row.category, row.name));
  const [cut, setCut] = useState([]);
  const drawn = useRef(null);
  const { theme, codeType } = defaultQueueOptions(settings || {});
  const name = row.sku || "this row";

  // Measured after each redraw, and again once the sticker font and the label's images have loaded, since either can change
  // the layout. The label is drawn at the chosen size, in the theme and code type the queue uses.
  useEffect(() => {
    const measure = () => setCut(markShortenedText(drawn.current));
    measure();
    return onLabelSettled(drawn.current, measure);
  }, [row, templateId, theme, codeType, settings]);

  return (
    <section
      data-testid="import-label-preview"
      aria-label={`Label for ${name}`}
      style={{
        background: C.card,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: 12,
        marginBottom: 12,
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <strong style={{ color: C.white, fontSize: 12 }}>Label for {name}</strong>
        {position && <span style={{ fontSize: 11, color: C.muted }}>{position}</span>}
        <button type="button" onClick={onPrevious || undefined} disabled={!onPrevious} style={buttonStyle}>
          Previous row
        </button>
        <button type="button" onClick={onNext || undefined} disabled={!onNext} style={buttonStyle}>
          Next row
        </button>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: C.muted }}>
          Size
          <select
            aria-label="Label size"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            style={{ fontSize: 12, padding: "4px 8px", minHeight: 32 }}
          >
            {Object.values(TEMPLATES).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.size})
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={onClose} style={{ ...buttonStyle, marginLeft: "auto" }}>
          Close label
        </button>
      </div>
      <div ref={drawn} style={{ overflowX: "auto", paddingBottom: 4 }}>
        <StickerRender templateId={templateId} item={row} theme={theme} codeType={codeType} settings={settings} />
      </div>
      <p
        data-testid="import-label-report"
        role="status"
        style={{ margin: "8px 0 0", fontSize: 11, lineHeight: 1.4, color: cut.length ? C.yellow : C.muted }}
      >
        {cutShortReport(cut)}
      </p>
    </section>
  );
}
