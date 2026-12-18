// ST-22 / ST-23: Interactive Free Design canvas with physical-mm rulers, bleed/safe overlays,
// canonical SVG rendering, selection bounding boxes, drag, corner resize, and rotation handles.

import React, { useMemo, useRef, useState } from "react";
import { renderDesignToSvgString } from "../../utils/freeDesignSvg.js";
import { roundMm } from "../../utils/freeDesignDoc.js";

const RULER_SIZE = 22;

export function FreeDesignCanvas({
  doc,
  scale = 5,
  selectedIds = [],
  onSelectIds,
  onMoveLayers,
  onUpdateLayer,
  showRulers = true,
  showGuides = true,
  monochrome = false,
  logoUri,
  readOnly = false,
}) {
  const stageRef = useRef(null);
  const [dragState, setDragState] = useState(null);

  const widthPx = doc.widthMm * scale;
  const heightPx = doc.heightMm * scale;

  const svgMarkup = useMemo(
    () =>
      renderDesignToSvgString(doc, {
        logoUri,
        includeCutContour: showGuides,
        monochrome,
      }).replace(/<svg\s+([^>]*?)>/, `<svg $1 style="display:block;width:${widthPx}px;height:${heightPx}px">`),
    [doc, logoUri, showGuides, monochrome, widthPx, heightPx]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleLayers = useMemo(
    () => (doc.layers || []).filter((l) => l.visible !== false && l.type !== "group"),
    [doc.layers]
  );

  const startPointerAction = (event, mode, layer, handle = null) => {
    if (readOnly) return;
    event.stopPropagation();
    const isSelected = selectedSet.has(layer.id);
    if (mode === "move") {
      if (event.shiftKey) {
        const next = isSelected ? selectedIds.filter((id) => id !== layer.id) : [...selectedIds, layer.id];
        onSelectIds?.(next);
      } else if (!isSelected) {
        onSelectIds?.([layer.id]);
      }
    }
    if (layer.locked) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const gestureKey = `${mode}-${layer.id}-${Date.now()}`;
    const orig = {
      xMm: layer.xMm,
      yMm: layer.yMm,
      widthMm: layer.widthMm,
      heightMm: layer.heightMm,
      rotationDeg: layer.rotationDeg || 0,
    };
    const activeIds =
      !isSelected && !event.shiftKey ? [layer.id] : isSelected ? selectedIds : [...selectedIds, layer.id];

    setDragState({ mode, layerId: layer.id, handle, gestureKey });

    let prevX = startX;
    let prevY = startY;

    const onMove = (moveEvent) => {
      const dxPx = moveEvent.clientX - prevX;
      const dyPx = moveEvent.clientY - prevY;
      prevX = moveEvent.clientX;
      prevY = moveEvent.clientY;

      if (mode === "move") {
        onMoveLayers?.(activeIds, dxPx / scale, dyPx / scale, gestureKey);
      } else if (mode === "resize") {
        const totalDx = (moveEvent.clientX - startX) / scale;
        const totalDy = (moveEvent.clientY - startY) / scale;
        let xMm = orig.xMm;
        let yMm = orig.yMm;
        let widthMm = orig.widthMm;
        let heightMm = orig.heightMm;

        if (handle.includes("e")) widthMm = Math.max(2, orig.widthMm + totalDx);
        if (handle.includes("s")) heightMm = Math.max(2, orig.heightMm + totalDy);
        if (handle.includes("w")) {
          const nextW = Math.max(2, orig.widthMm - totalDx);
          xMm = orig.xMm + (orig.widthMm - nextW);
          widthMm = nextW;
        }
        if (handle.includes("n")) {
          const nextH = Math.max(2, orig.heightMm - totalDy);
          yMm = orig.yMm + (orig.heightMm - nextH);
          heightMm = nextH;
        }
        if (layer.type === "qr" && layer.aspectLocked !== false) {
          const side = Math.max(widthMm, heightMm);
          widthMm = side;
          heightMm = side;
        }
        onUpdateLayer?.(
          layer.id,
          { xMm: roundMm(xMm), yMm: roundMm(yMm), widthMm: roundMm(widthMm), heightMm: roundMm(heightMm) },
          gestureKey
        );
      } else if (mode === "rotate") {
        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect) return;
        const cx = rect.left + (orig.xMm + orig.widthMm / 2) * scale;
        const cy = rect.top + (orig.yMm + orig.heightMm / 2) * scale;
        const angle = (Math.atan2(moveEvent.clientY - cy, moveEvent.clientX - cx) * 180) / Math.PI + 90;
        const snapped = moveEvent.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
        onUpdateLayer?.(layer.id, { rotationDeg: snapped }, gestureKey);
      }
    };

    const onUp = () => {
      setDragState(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const xTicks = useMemo(() => {
    const out = [];
    for (let mm = 0; mm <= doc.widthMm; mm += 5) out.push(mm);
    return out;
  }, [doc.widthMm]);

  const yTicks = useMemo(() => {
    const out = [];
    for (let mm = 0; mm <= doc.heightMm; mm += 5) out.push(mm);
    return out;
  }, [doc.heightMm]);

  const bleedPx = (doc.bleedMm || 0) * scale;
  const safePx = (doc.safeMarginMm || 0) * scale;

  return (
    <div
      className="fd-canvas-wrap"
      data-testid="free-design-canvas-wrap"
      onPointerDown={(e) => {
        if (!readOnly && (e.target === e.currentTarget || e.target.classList?.contains("fd-artboard")))
          onSelectIds?.([]);
      }}
      style={{ paddingLeft: showRulers ? RULER_SIZE : 0, paddingTop: showRulers ? RULER_SIZE : 0 }}
    >
      {showRulers && (
        <>
          <div
            className="fd-ruler fd-ruler-x"
            style={{ left: RULER_SIZE, width: widthPx, height: RULER_SIZE }}
            aria-hidden="true"
          >
            {xTicks.map((mm) => (
              <span key={mm} className="fd-tick-x" style={{ left: mm * scale }}>
                {mm % 10 === 0 ? mm : ""}
              </span>
            ))}
          </div>
          <div
            className="fd-ruler fd-ruler-y"
            style={{ top: RULER_SIZE, height: heightPx, width: RULER_SIZE }}
            aria-hidden="true"
          >
            {yTicks.map((mm) => (
              <span key={mm} className="fd-tick-y" style={{ top: mm * scale }}>
                {mm % 10 === 0 ? mm : ""}
              </span>
            ))}
          </div>
        </>
      )}

      <div
        ref={stageRef}
        className="fd-artboard"
        data-testid="free-design-artboard"
        data-dragging={dragState ? "true" : "false"}
        style={{ width: widthPx, height: heightPx }}
      >
        {showGuides && bleedPx > 0 && (
          <div
            className="fd-guide-bleed"
            style={{
              left: -bleedPx,
              top: -bleedPx,
              width: widthPx + bleedPx * 2,
              height: heightPx + bleedPx * 2,
            }}
            aria-hidden="true"
          />
        )}

        <div className="fd-svg-host" dangerouslySetInnerHTML={{ __html: svgMarkup }} />

        {showGuides && safePx > 0 && (
          <div
            className="fd-guide-safe"
            style={{
              left: safePx,
              top: safePx,
              width: Math.max(0, widthPx - safePx * 2),
              height: Math.max(0, heightPx - safePx * 2),
            }}
            aria-hidden="true"
          />
        )}

        {!readOnly &&
          visibleLayers.map((l) => {
            const isSel = selectedSet.has(l.id);
            return (
              <div
                key={l.id}
                role="button"
                tabIndex={0}
                aria-label={`${l.name} (${l.type}${l.locked ? ", locked" : ""})`}
                data-testid={`fd-layer-box-${l.id}`}
                className={`fd-layer-hit${isSel ? " is-selected" : ""}${l.locked ? " is-locked" : ""}`}
                style={{
                  left: l.xMm * scale,
                  top: l.yMm * scale,
                  width: l.widthMm * scale,
                  height: l.heightMm * scale,
                  transform: l.rotationDeg ? `rotate(${l.rotationDeg}deg)` : undefined,
                }}
                onPointerDown={(e) => startPointerAction(e, "move", l)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectIds?.([l.id]);
                  }
                }}
              >
                {isSel && !l.locked && (
                  <>
                    <button
                      type="button"
                      className="fd-handle fd-handle-rot"
                      aria-label={`Rotate ${l.name}`}
                      onPointerDown={(e) => startPointerAction(e, "rotate", l)}
                    />
                    {["nw", "ne", "sw", "se"].map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        className={`fd-handle fd-handle-${dir}`}
                        aria-label={`Resize ${l.name} ${dir}`}
                        onPointerDown={(e) => startPointerAction(e, "resize", l, dir)}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
