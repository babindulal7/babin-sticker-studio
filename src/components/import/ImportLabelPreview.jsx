import React, { useEffect, useRef, useState } from "react";
import { C, TEMPLATES } from "../../config/tokens.js";
import { Button } from "../common/Button.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { designPreview, firstLibrarySize } from "../../utils/libraryLooks.js";
import { defaultQueueOptions } from "../../utils/queueAdd.js";
import { cutShortReport, markShortenedText, onLabelSettled } from "../../utils/textFit.js";

// One row of the import preview, drawn as the label it would print, at a size the operator picks. Previous and Next step
// through the rows the preview lists. The text cut short on the label is named under it, with the text it prints and the
// full value, as the designer names it.
export function ImportLabelPreview({
  row,
  settings,
  position = "",
  onPrevious = null,
  onNext = null,
  onClose,
  designFor = null,
}) {
  const design = designFor?.(row) ?? null;
  const [templateId, setTemplateId] = useState(() => firstLibrarySize(row, design));
  const [cut, setCut] = useState([]);
  const drawn = useRef(null);
  const look = designPreview(row, templateId, design) ?? defaultQueueOptions(settings || {});
  const lookKey = JSON.stringify(look);
  const name = row.sku || "this row";

  // Measured after each redraw, and again once the sticker font and the label's images have loaded, since either can change
  // the layout. The label is drawn at the chosen size, in the look the queue uses.
  useEffect(() => {
    const measure = () => setCut(markShortenedText(drawn.current));
    measure();
    return onLabelSettled(drawn.current, measure);
  }, [row, templateId, lookKey, settings]);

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
        <Button variant="secondary" size="sm" onClick={onPrevious || undefined} disabled={!onPrevious}>
          Previous row
        </Button>
        <Button variant="secondary" size="sm" onClick={onNext || undefined} disabled={!onNext}>
          Next row
        </Button>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            minWidth: 0,
            maxWidth: "100%",
            fontSize: 11,
            color: C.muted,
          }}
        >
          Size
          <select
            aria-label="Label size"
            className="ui-select"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            style={{ width: "auto", maxWidth: "100%", minWidth: 0 }}
          >
            {Object.values(TEMPLATES).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.size})
              </option>
            ))}
          </select>
        </label>
        <Button variant="secondary" size="sm" onClick={onClose} style={{ marginLeft: "auto" }}>
          Close label
        </Button>
      </div>
      <div ref={drawn} style={{ overflowX: "auto", paddingBottom: 4 }}>
        <StickerRender templateId={templateId} item={row} {...look} settings={settings} />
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
