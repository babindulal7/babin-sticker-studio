import React, { useRef } from "react";
import { TEMPLATES } from "../../config/tokens.js";
import { artworkGeometry } from "../../utils/layoutArtwork.js";
import { moveDraftElement, resizeDraftElement } from "../../utils/layoutDraft.js";

const LABELS = {
  logo: "Logo",
  name: "Name",
  sku: "SKU",
  caption: "Custom text",
  code: "QR code",
};

export function DesignerLayerOverlay({ elements, templateId, selectedLayer, onSelectLayer, onChangeElements }) {
  const overlayRef = useRef(null);
  const dragRef = useRef(null);

  let geometry;
  try {
    geometry = artworkGeometry(elements, templateId);
  } catch {
    return null;
  }

  const target = TEMPLATES[templateId] || TEMPLATES.t3;
  const masterScaleX = target.w - 2 * target.safe > 0 ? 65 / (target.w - 2 * target.safe) : 1;
  const masterScaleY = target.h - 2 * target.safe > 0 ? 25 / (target.h - 2 * target.safe) : 1;
  const activeLayer = geometry.layers.find((l) => l.id === selectedLayer);
  const alignedCenterX = activeLayer ? Math.abs(activeLayer.x + activeLayer.w / 2 - geometry.w / 2) <= 0.4 : false;
  const alignedCenterY = activeLayer ? Math.abs(activeLayer.y + activeLayer.h / 2 - geometry.h / 2) <= 0.4 : false;

  const commitMove = (id, dxPx, dyPx, rect) => {
    const masterEl = elements.find((e) => e.id === id);
    if (!masterEl || masterEl.locked || !rect.width || !rect.height) return;
    const dxMm = (dxPx / rect.width) * geometry.w * masterScaleX;
    const dyMm = (dyPx / rect.height) * geometry.h * masterScaleY;
    const res = moveDraftElement(elements, id, masterEl.x + dxMm, masterEl.y + dyMm);
    if (res.ok) onChangeElements(res.elements);
  };

  const commitResize = (id, dxPx, dyPx, rect) => {
    const masterEl = elements.find((e) => e.id === id);
    if (!masterEl || masterEl.locked || id === "code" || !rect.width || !rect.height) return;
    const dwMm = (dxPx / rect.width) * geometry.w * masterScaleX;
    const dhMm = (dyPx / rect.height) * geometry.h * masterScaleY;
    const res = resizeDraftElement(elements, id, masterEl.w + dwMm, masterEl.h + dhMm);
    if (res.ok) onChangeElements(res.elements);
  };

  return (
    <div
      ref={overlayRef}
      data-testid="designer-layer-overlay"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 4,
        pointerEvents: "auto",
      }}
    >
      {alignedCenterX && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "50%",
            top: 0,
            bottom: 0,
            borderLeft: "1px dashed rgba(37, 99, 235, 0.7)",
            pointerEvents: "none",
          }}
        />
      )}
      {alignedCenterY && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "50%",
            left: 0,
            right: 0,
            borderTop: "1px dashed rgba(37, 99, 235, 0.7)",
            pointerEvents: "none",
          }}
        />
      )}
      {geometry.layers.map((layer) => {
        const active = selectedLayer === layer.id;
        return (
          <div
            key={layer.id}
            role="button"
            tabIndex={0}
            data-testid={`designer-layer-${layer.id}`}
            aria-label={`${LABELS[layer.id] || layer.id} layer${layer.locked ? ", locked" : ""}`}
            aria-pressed={active}
            onClick={(ev) => {
              ev.stopPropagation();
              onSelectLayer(layer.id);
            }}
            onKeyDown={(ev) => {
              const dirs = {
                ArrowLeft: [-0.5, 0],
                ArrowRight: [0.5, 0],
                ArrowUp: [0, -0.5],
                ArrowDown: [0, 0.5],
              };
              if (!dirs[ev.key]) return;
              ev.preventDefault();
              ev.stopPropagation();
              const masterEl = elements.find((e) => e.id === layer.id);
              if (!masterEl || masterEl.locked) return;
              const [dx, dy] = dirs[ev.key];
              const res = moveDraftElement(elements, layer.id, masterEl.x + dx, masterEl.y + dy);
              if (res.ok) onChangeElements(res.elements);
            }}
            onPointerDown={(ev) => {
              ev.stopPropagation();
              onSelectLayer(layer.id);
              if (layer.locked) return;
              dragRef.current = { mode: "move", id: layer.id, startX: ev.clientX, startY: ev.clientY };
              ev.currentTarget.setPointerCapture?.(ev.pointerId);
            }}
            onPointerUp={(ev) => {
              const d = dragRef.current;
              dragRef.current = null;
              const rect = overlayRef.current?.getBoundingClientRect();
              if (
                d?.mode === "move" &&
                d.id === layer.id &&
                rect &&
                (Math.abs(ev.clientX - d.startX) > 2 || Math.abs(ev.clientY - d.startY) > 2)
              ) {
                commitMove(layer.id, ev.clientX - d.startX, ev.clientY - d.startY, rect);
              }
            }}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
            style={{
              position: "absolute",
              left: `${(layer.x / geometry.w) * 100}%`,
              top: `${(layer.y / geometry.h) * 100}%`,
              width: `${(layer.w / geometry.w) * 100}%`,
              height: `${(layer.h / geometry.h) * 100}%`,
              border: active ? "2px solid #2563eb" : "1px dashed rgba(37, 99, 235, 0.45)",
              background: active ? "rgba(37, 99, 235, 0.08)" : "transparent",
              boxSizing: "border-box",
              cursor: layer.locked ? "pointer" : "move",
            }}
          >
            {active && !layer.locked && layer.id !== "code" && (
              <span
                role="slider"
                aria-label={`Resize ${LABELS[layer.id] || layer.id}`}
                aria-valuenow={Math.round(layer.w)}
                tabIndex={-1}
                data-testid={`designer-resize-${layer.id}`}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  dragRef.current = { mode: "resize", id: layer.id, startX: ev.clientX, startY: ev.clientY };
                  ev.currentTarget.setPointerCapture?.(ev.pointerId);
                }}
                onPointerUp={(ev) => {
                  ev.stopPropagation();
                  const d = dragRef.current;
                  dragRef.current = null;
                  const rect = overlayRef.current?.getBoundingClientRect();
                  if (d?.mode === "resize" && d.id === layer.id && rect) {
                    commitResize(layer.id, ev.clientX - d.startX, ev.clientY - d.startY, rect);
                  }
                }}
                style={{
                  position: "absolute",
                  right: -4,
                  bottom: -4,
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  background: "#2563eb",
                  border: "1px solid #fff",
                  cursor: "nwse-resize",
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
