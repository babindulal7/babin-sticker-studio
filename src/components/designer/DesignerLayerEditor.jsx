import React, { useEffect, useState } from "react";
import { Lock, Redo2, RotateCcw, Undo2 } from "lucide-react";
import {
  DEFAULT_LAYOUT_DRAFT,
  DRAFT_SIZE,
  adjustDraftCode,
  boundDraftText,
  draftText,
  editDraftText,
  moveDraftElement,
  resizeDraftElement,
  setDraftLock,
} from "../../utils/layoutDraft.js";
import {
  artworkItemSupported,
  artworkPlan,
  artworkTemplateSupported,
  centredMasterPosition,
  mergePresetGeometry,
} from "../../utils/layoutArtwork.js";
import { LayoutLibrary } from "../production/LayoutLibrary.jsx";
import { Button, InlineAlert, StatusChip } from "../common/index.js";

const SMART_LAYOUT_PRESETS = [
  { id: "balanced", label: "Balanced", elements: DEFAULT_LAYOUT_DRAFT },
  {
    id: "large-qr",
    label: "Large QR",
    elements: [
      { id: "logo", x: 3.5, y: 3.5, w: 12, h: 9, locked: false },
      { id: "name", x: 17, y: 3.5, w: 24, h: 7, locked: false },
      { id: "sku", x: 17, y: 11.5, w: 24, h: 6, locked: false },
      { id: "caption", x: 3.5, y: 21.5, w: 37.5, h: 5, locked: false },
      { id: "code", x: 43.5, y: 3.5, w: 23, h: 23, locked: true },
    ],
  },
  {
    id: "compact-top",
    label: "Compact top",
    elements: [
      { id: "logo", x: 3.5, y: 3.5, w: 14, h: 7, locked: false },
      { id: "name", x: 19, y: 3.5, w: 27, h: 7, locked: false },
      { id: "sku", x: 3.5, y: 12.5, w: 42.5, h: 6.5, locked: false },
      { id: "caption", x: 3.5, y: 21, w: 42.5, h: 5, locked: false },
      { id: "code", x: 48, y: 5, w: 19, h: 19, locked: true },
    ],
  },
];

const ELEMENT_NAMES = {
  logo: "Logo",
  name: "Name",
  sku: "SKU",
  caption: "Custom text",
  code: "QR code",
};

const FONT_SIZES = [1.8, 2, 2.5, 3, 3.5, 4, 5];

export function DesignerLayerEditor({
  templateId,
  item,
  codeType,
  numbered,
  settings = null,
  enabled,
  onToggleEnabled,
  elements,
  onChangeElements,
  selectedLayer,
  onSelectLayer,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetLayout,
}) {
  const [notice, setNotice] = useState(null);
  const current = elements.find((e) => e.id === selectedLayer) || elements[0];
  const [textValue, setTextValue] = useState(() => draftText(current));

  useEffect(() => {
    setTextValue(draftText(current));
  }, [current]);

  const templateOk = artworkTemplateSupported(templateId);
  const itemOk = artworkItemSupported(item);
  const modeOk = codeType === "qr" && !numbered;
  const supported = templateOk && itemOk && modeOk;

  const unsupportedReason = !templateOk
    ? "Custom layer layout is available for 70×30, 62×29, 51×25, 45×25, and 40×40 mm."
    : !itemOk
      ? "Custom layer layout supports ordinary equipment items (not manual, serialized, cable, or OS unit tags)."
      : !modeOk
        ? "Switch Code type to QR code and turn off numbering to edit layers."
        : "";

  const applyResult = (result, failMessage) => {
    if (result.ok) {
      setNotice(null);
      onChangeElements(result.elements);
    } else {
      setNotice({ tone: "error", text: failMessage });
    }
  };

  let plan = null;
  if (supported && enabled) {
    try {
      plan = artworkPlan(elements, item, settings, templateId);
    } catch {
      plan = null;
    }
  }

  const editableText = ["name", "sku", "caption"].includes(current.id);
  const identityBound = current.id === "name" || current.id === "sku";
  const numVal = (v) => (String(v).trim() === "" ? NaN : Number(v));

  const fitHealthy = plan && plan.moduleMm >= 0.3 && Object.values(plan.text).every((layer) => layer.fits);

  return (
    <section className="dsg-section" data-testid="designer-layer-editor">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <h2 className="dsg-title" style={{ margin: 0 }}>
          Smart layout &amp; layers
        </h2>
        {plan && (
          <StatusChip tone={fitHealthy ? "green" : "amber"} data-testid="smart-layout-status">
            {fitHealthy ? "Fit OK" : "Check fit"}
          </StatusChip>
        )}
      </div>
      <div className="dsg-stack">
        <label className="ui-check">
          <input
            type="checkbox"
            checked={Boolean(enabled && supported)}
            disabled={!supported}
            onChange={(e) => onToggleEnabled(e.target.checked)}
          />
          <span>Customize layer layout for this size</span>
        </label>

        {!supported && (
          <InlineAlert tone="info" data-testid="layer-editor-unsupported">
            {unsupportedReason}
          </InlineAlert>
        )}

        {supported && enabled && (
          <>
            <div
              className="dsg-row"
              style={{ flexWrap: "wrap", gap: 6 }}
              role="group"
              aria-label="Smart layout presets"
            >
              {SMART_LAYOUT_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onChangeElements(mergePresetGeometry(elements, preset.elements));
                    setNotice({ tone: "ok", text: `Applied ${preset.label} smart layout.` });
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>

            <div className="prod-chips" role="group" aria-label="Sticker layers">
              {elements.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="ui-chip"
                  aria-pressed={selectedLayer === e.id}
                  aria-label={`Select ${ELEMENT_NAMES[e.id]}${e.locked ? ", locked" : ""}`}
                  onClick={() => onSelectLayer(e.id)}
                >
                  {e.locked && <Lock size={13} aria-hidden="true" focusable="false" />}
                  {ELEMENT_NAMES[e.id]}
                </button>
              ))}
            </div>

            <div className="dsg-row" style={{ flexWrap: "wrap", gap: 6 }}>
              <Button variant="secondary" size="sm" disabled={!canUndo} onClick={onUndo} leftIcon={<Undo2 size={14} />}>
                Undo
              </Button>
              <Button variant="secondary" size="sm" disabled={!canRedo} onClick={onRedo} leftIcon={<Redo2 size={14} />}>
                Redo
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={current.id === "code"}
                onClick={() =>
                  applyResult(setDraftLock(elements, current.id, !current.locked), "Could not change layer lock state.")
                }
                leftIcon={<Lock size={14} />}
              >
                {current.locked ? "Unlock" : "Lock"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onResetLayout(DEFAULT_LAYOUT_DRAFT);
                  setNotice({ tone: "ok", text: "Reset layout to default. Use Undo to restore." });
                }}
                leftIcon={<RotateCcw size={14} />}
              >
                Reset
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={current.locked && current.id !== "code"}
                onClick={() => {
                  // A layer is centred on the label itself, which the template maps differently from the master frame.
                  const centredX =
                    current.id === "code" ? null : centredMasterPosition(elements, templateId, current.id, "x");
                  const cx = Math.round((centredX ?? (DRAFT_SIZE.w - current.w) / 2) * 2) / 2;
                  current.id === "code"
                    ? applyResult(adjustDraftCode(elements, { x: cx }), "Cannot center QR without overlapping.")
                    : applyResult(
                        moveDraftElement(elements, current.id, cx, current.y),
                        "Cannot center layer without overlapping."
                      );
                }}
              >
                Center X
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={current.locked && current.id !== "code"}
                onClick={() => {
                  const centredY =
                    current.id === "code" ? null : centredMasterPosition(elements, templateId, current.id, "y");
                  const cy = Math.round((centredY ?? (DRAFT_SIZE.h - current.h) / 2) * 2) / 2;
                  current.id === "code"
                    ? applyResult(adjustDraftCode(elements, { y: cy }), "Cannot center QR without overlapping.")
                    : applyResult(
                        moveDraftElement(elements, current.id, current.x, cy),
                        "Cannot center layer without overlapping."
                      );
                }}
              >
                Center Y
              </Button>
            </div>

            {current.id === "code" && (
              <p className="ui-help">
                QR code stays locked and square with a protected quiet zone. Adjust position or size below.
              </p>
            )}

            {editableText && (
              <div className="dsg-stack">
                <label className="dsg-stack">
                  <span>{identityBound ? `${ELEMENT_NAMES[current.id]} (bound to product)` : "Custom text"}</span>
                  <input
                    className="ui-input"
                    value={identityBound ? boundDraftText(current, item) : textValue}
                    maxLength={80}
                    disabled={current.locked || identityBound}
                    onChange={(e) => setTextValue(e.target.value)}
                  />
                </label>
                {!identityBound && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={current.locked || textValue === draftText(current)}
                    onClick={() =>
                      applyResult(
                        editDraftText(elements, current.id, { text: textValue }),
                        "Invalid custom text (control characters or >80 chars)."
                      )
                    }
                  >
                    Apply text
                  </Button>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <label className="dsg-stack">
                    <span>Text size</span>
                    <select
                      className="ui-select"
                      aria-label="Layer text size"
                      value={current.fontMm ?? 2.5}
                      disabled={current.locked}
                      onChange={(e) =>
                        applyResult(
                          editDraftText(elements, current.id, { fontMm: Number(e.target.value) }),
                          "Could not update text size."
                        )
                      }
                    >
                      {FONT_SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s} mm
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="dsg-stack">
                    <span>Alignment</span>
                    <select
                      className="ui-select"
                      aria-label="Layer text alignment"
                      value={current.align || "center"}
                      disabled={current.locked}
                      onChange={(e) =>
                        applyResult(
                          editDraftText(elements, current.id, { align: e.target.value }),
                          "Could not update alignment."
                        )
                      }
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label className="dsg-stack">
                <span>X (mm)</span>
                <input
                  className="ui-input"
                  type="number"
                  step="0.5"
                  value={current.x}
                  disabled={current.locked && current.id !== "code"}
                  onChange={(e) =>
                    current.id === "code"
                      ? applyResult(
                          adjustDraftCode(elements, { x: numVal(e.target.value) }),
                          "Keep layers inside the safe area without overlapping."
                        )
                      : applyResult(
                          moveDraftElement(elements, current.id, numVal(e.target.value), current.y),
                          "Keep layers inside the safe area without overlapping."
                        )
                  }
                />
              </label>
              <label className="dsg-stack">
                <span>Y (mm)</span>
                <input
                  className="ui-input"
                  type="number"
                  step="0.5"
                  value={current.y}
                  disabled={current.locked && current.id !== "code"}
                  onChange={(e) =>
                    current.id === "code"
                      ? applyResult(
                          adjustDraftCode(elements, { y: numVal(e.target.value) }),
                          "Keep layers inside the safe area without overlapping."
                        )
                      : applyResult(
                          moveDraftElement(elements, current.id, current.x, numVal(e.target.value)),
                          "Keep layers inside the safe area without overlapping."
                        )
                  }
                />
              </label>
              <label className="dsg-stack">
                <span>Width (mm)</span>
                <input
                  className="ui-input"
                  type="number"
                  step="0.5"
                  value={current.w}
                  disabled={current.locked && current.id !== "code"}
                  onChange={(e) =>
                    current.id === "code"
                      ? applyResult(
                          adjustDraftCode(elements, { side: numVal(e.target.value) }),
                          "QR code must stay at least 19 mm and not overlap other layers."
                        )
                      : applyResult(
                          resizeDraftElement(elements, current.id, numVal(e.target.value), current.h),
                          "Keep layers inside the safe area without overlapping."
                        )
                  }
                />
              </label>
              <label className="dsg-stack">
                <span>Height (mm)</span>
                <input
                  className="ui-input"
                  type="number"
                  step="0.5"
                  value={current.h}
                  disabled={current.locked && current.id !== "code"}
                  onChange={(e) =>
                    current.id === "code"
                      ? applyResult(
                          adjustDraftCode(elements, { side: numVal(e.target.value) }),
                          "QR code must stay at least 19 mm and not overlap other layers."
                        )
                      : applyResult(
                          resizeDraftElement(elements, current.id, current.w, numVal(e.target.value)),
                          "Keep layers inside the safe area without overlapping."
                        )
                  }
                />
              </label>
            </div>

            {plan && plan.moduleMm < 0.3 && (
              <InlineAlert tone="warn">
                QR may be too dense ({plan.moduleMm.toFixed(2)} mm/module). Increase QR size or use a shorter payload.
              </InlineAlert>
            )}
            {plan && Object.values(plan.text).some((layer) => !layer.fits) && (
              <InlineAlert tone="warn">
                Some text may overflow its layer box. Increase layer width/height or reduce text size.
              </InlineAlert>
            )}
            {notice &&
              (notice.tone === "error" ? (
                <InlineAlert tone="error">{notice.text}</InlineAlert>
              ) : (
                <p className="ui-help" role="status">
                  {notice.text}
                </p>
              ))}

            <LayoutLibrary elements={elements} onLoad={(loaded) => onChangeElements(loaded)} />
          </>
        )}
      </div>
    </section>
  );
}
