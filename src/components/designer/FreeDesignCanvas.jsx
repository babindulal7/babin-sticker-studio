// ST-22 / ST-23 / ST-24 / ST-26 / ST-27: Physical-mm interactive canvas for Free Design.
// Supports marquee selection, Shift+click multi-select, drag/resize/rotate with neighbor snap guides
// & Alt snap-override, Space+drag pan, wheel zoom, pointer-cancel safety, interactive Pen tool,
// thermal monochrome preview, rulers, safe-area/bleed overlays, and drag-and-drop image import.

import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { roundMm } from "../../utils/freeDesignDoc.js";
import {
  computeMoveWithSnapGuides,
  sameLayerGeometry,
  selectLayersInRect,
  updateLayer,
} from "../../utils/freeDesignOps.js";
import { renderDesignToSvgString } from "../../utils/freeDesignSvg.js";

const RULER_PX = 22;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function FreeDesignCanvas({
  doc,
  selectedIds = [],
  activeTool = "select",
  zoom = 1,
  scale = null,
  readOnly = false,
  monochrome = false,
  panOffset = { x: 0, y: 0 },
  onZoomChange,
  onPanChange,
  showRulers = true,
  showGrid = true,
  showSafe = true,
  showBleed = true,
  showCutContour = true,
  thermalPreview = false,
  snapGridMm = 1,
  logoUri,
  onSelectIds,
  onLiveChange,
  onCommitChange,
  onCanvasPlaceTool,
  onCommitPenPath,
  onDropImageFile,
}) {
  const stageRef = useRef(null);
  const svgRef = useRef(null);
  const gestureRef = useRef(null);
  const [snapGuides, setSnapGuides] = useState([]);
  const [marqueeMm, setMarqueeMm] = useState(null);
  const [penPoints, setPenPoints] = useState([]);
  const [spacePressed, setSpacePressed] = useState(false);
  const [dragHover, setDragHover] = useState(false);

  // Base scale: 6.5 px per mm at zoom=1 for a crisp 40x40mm => 260x260px default studio artboard.
  const pxPerMm = scale != null ? Math.max(0.5, Number(scale)) : 6.5 * clamp(zoom, 0.25, 6);
  const isThermal = Boolean(thermalPreview || monochrome);
  const artW = Math.round(doc.widthMm * pxPerMm);
  const artH = Math.round(doc.heightMm * pxPerMm);

  const svgMarkup = useMemo(
    () => renderDesignToSvgString(doc, { logoUri, includeCutContour: showCutContour, inlineUniqueIds: true }),
    [doc, logoUri, showCutContour]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedLayers = useMemo(
    () => doc.layers.filter((l) => selectedSet.has(l.id) && l.type !== "group" && l.visible !== false),
    [doc.layers, selectedSet]
  );

  // Track Spacebar for pan mode and Enter/Escape for Pen tool
  useEffect(() => {
    const isEditable = (el) => {
      if (!el) return false;
      const tag = (el.tagName || "").toLowerCase();
      return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
    };
    const onKeyDown = (e) => {
      if (e.isComposing || isEditable(e.target) || document.querySelector('[aria-modal="true"]')) return;
      if (e.code === "Space") {
        e.preventDefault();
        setSpacePressed(true);
      } else if (activeTool === "pen" && e.key === "Enter" && penPoints.length >= 2) {
        e.preventDefault();
        onCommitPenPath?.(penPoints, penPoints.length >= 3);
        setPenPoints([]);
      } else if (activeTool === "pen" && e.key === "Escape") {
        e.preventDefault();
        setPenPoints([]);
      }
    };
    const onKeyUp = (e) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [activeTool, penPoints, onCommitPenPath]);

  // Clear pending pen points if user switches away from pen tool
  useEffect(() => {
    if (activeTool !== "pen" && penPoints.length > 0) setPenPoints([]);
  }, [activeTool, penPoints.length]);

  const clientToMm = useCallback(
    (clientX, clientY) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return { xMm: 0, yMm: 0 };
      return {
        xMm: roundMm(((clientX - rect.left) / rect.width) * doc.widthMm),
        yMm: roundMm(((clientY - rect.top) / rect.height) * doc.heightMm),
      };
    },
    [doc.widthMm, doc.heightMm]
  );

  const cancelGesture = useCallback(() => {
    const g = gestureRef.current;
    if (!g) return;
    if (g.mode !== "pan" && g.mode !== "marquee" && g.baseDoc && g.hasMoved) {
      onLiveChange?.(g.baseDoc);
    }
    gestureRef.current = null;
    setSnapGuides([]);
    setMarqueeMm(null);
  }, [onLiveChange]);

  const startGesture = (e, mode, layer = null, corner = null) => {
    e.stopPropagation();
    const target = e.currentTarget;
    if (target.setPointerCapture) {
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events in tests may not support capture
      }
    }
    const pt = clientToMm(e.clientX, e.clientY);
    gestureRef.current = {
      mode,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: panOffset.x,
      startPanY: panOffset.y,
      startMmX: pt.xMm,
      startMmY: pt.yMm,
      baseDoc: doc,
      latestDoc: doc,
      layer,
      hasMoved: false,
      ids: mode === "move" ? (selectedSet.has(layer?.id) ? selectedIds : [layer.id]) : [layer?.id].filter(Boolean),
    };
  };

  const handlePointerMove = (e) => {
    const g = gestureRef.current;
    if (!g) return;

    if (g.mode === "pan") {
      const dx = e.clientX - g.startClientX;
      const dy = e.clientY - g.startClientY;
      onPanChange?.({ x: Math.round(g.startPanX + dx), y: Math.round(g.startPanY + dy) });
      return;
    }

    const pt = clientToMm(e.clientX, e.clientY);
    const dxMm = pt.xMm - g.startMmX;
    const dyMm = pt.yMm - g.startMmY;

    if (g.mode === "marquee") {
      setMarqueeMm({ x1: g.startMmX, y1: g.startMmY, x2: pt.xMm, y2: pt.yMm });
      g.hasMoved = Math.abs(dxMm) > 0.3 || Math.abs(dyMm) > 0.3;
      return;
    }

    if (Math.abs(dxMm) < 0.05 && Math.abs(dyMm) < 0.05 && g.mode !== "rotate") return;
    g.hasMoved = true;

    let next = g.baseDoc;
    if (g.mode === "move") {
      const { doc: movedDoc, guides } = computeMoveWithSnapGuides(g.baseDoc, g.ids, dxMm, dyMm, {
        snapGridMm,
        snapNeighbors: true,
        disableSnap: e.altKey,
      });
      next = movedDoc;
      setSnapGuides(guides);
    } else if (g.mode === "resize" && g.layer && !g.layer.locked) {
      const l = g.layer;
      let nx = l.xMm;
      let ny = l.yMm;
      let nw = l.widthMm;
      let nh = l.heightMm;
      if (g.corner.includes("e")) nw = Math.max(2, roundMm(l.widthMm + dxMm));
      if (g.corner.includes("s")) nh = Math.max(2, roundMm(l.heightMm + dyMm));
      if (g.corner.includes("w")) {
        nw = Math.max(2, roundMm(l.widthMm - dxMm));
        nx = roundMm(l.xMm + (l.widthMm - nw));
      }
      if (g.corner.includes("n")) {
        nh = Math.max(2, roundMm(l.heightMm - dyMm));
        ny = roundMm(l.yMm + (l.heightMm - nh));
      }
      if ((l.type === "qr" && l.aspectLocked !== false) || l.lockAspect || e.shiftKey) {
        const ratio = l.heightMm > 0 ? l.widthMm / l.heightMm : 1;
        if (Math.abs(dxMm) >= Math.abs(dyMm)) {
          nh = Math.max(2, roundMm(nw / ratio));
        } else {
          nw = Math.max(2, roundMm(nh * ratio));
        }
      }
      next = updateLayer(g.baseDoc, l.id, { xMm: nx, yMm: ny, widthMm: nw, heightMm: nh });
    } else if (g.mode === "rotate" && g.layer && !g.layer.locked) {
      const cx = g.layer.xMm + g.layer.widthMm / 2;
      const cy = g.layer.yMm + g.layer.heightMm / 2;
      const angle = (Math.atan2(pt.yMm - cy, pt.xMm - cx) * 180) / Math.PI + 90;
      const snappedAngle = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
      next = updateLayer(g.baseDoc, g.layer.id, { rotationDeg: snappedAngle });
    }
    g.latestDoc = next;
    onLiveChange?.(next);
  };

  const handlePointerUp = () => {
    const g = gestureRef.current;
    if (!g) return;
    gestureRef.current = null;
    setSnapGuides([]);
    if (g.mode === "marquee") {
      if (g.hasMoved && marqueeMm) {
        const hit = selectLayersInRect(doc, marqueeMm);
        onSelectIds?.(hit);
      } else {
        onSelectIds?.([]);
      }
      setMarqueeMm(null);
      return;
    }
    if (g.mode === "pan") return;
    // A drag that ends with every layer back where it started changes nothing, so it records no undo step.
    if (g.hasMoved && g.latestDoc && g.latestDoc !== g.baseDoc && !sameLayerGeometry(g.baseDoc, g.latestDoc)) {
      onCommitChange?.(g.latestDoc, { before: g.baseDoc });
    }
  };

  const handleWheel = (e) => {
    if (!onZoomChange) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      onZoomChange(clamp(Math.round(zoom * factor * 100) / 100, 0.25, 6));
    }
  };

  const handleArtboardPointerDown = (e) => {
    if (spacePressed || activeTool === "pan" || e.button === 1) {
      startGesture(e, "pan");
      return;
    }
    const pt = clientToMm(e.clientX, e.clientY);
    if (activeTool === "pen") {
      e.stopPropagation();
      // Close path if clicking near first vertex
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(pt.xMm - first.xMm, pt.yMm - first.yMm) <= 2.2) {
          onCommitPenPath?.(penPoints, true);
          setPenPoints([]);
          return;
        }
      }
      setPenPoints((prev) => [...prev, pt]);
      return;
    }
    if (activeTool === "text" || activeTool === "rect" || activeTool === "ellipse") {
      e.stopPropagation();
      onCanvasPlaceTool?.(activeTool, pt);
      return;
    }
    startGesture(e, "marquee");
  };

  const handleDoubleClickArtboard = (e) => {
    if (activeTool === "pen" && penPoints.length >= 2) {
      e.stopPropagation();
      onCommitPenPath?.(penPoints, penPoints.length >= 3);
      setPenPoints([]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!dragHover) setDragHover(true);
  };
  const handleDragLeave = () => setDragHover(false);
  const handleDrop = (e) => {
    e.preventDefault();
    setDragHover(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && onDropImageFile) onDropImageFile(file);
  };

  const tickStep = doc.widthMm > 120 ? 20 : doc.widthMm > 60 ? 10 : 5;
  const xTicks = [];
  for (let mm = 0; mm <= doc.widthMm; mm += tickStep) xTicks.push(mm);
  const yTicks = [];
  for (let mm = 0; mm <= doc.heightMm; mm += tickStep) yTicks.push(mm);

  const stageCursor =
    spacePressed || activeTool === "pan"
      ? "grab"
      : activeTool === "pen" || activeTool === "rect" || activeTool === "ellipse"
        ? "crosshair"
        : activeTool === "text"
          ? "text"
          : "default";

  return (
    <div
      ref={stageRef}
      className={`fd-canvas-stage${dragHover ? " is-drag-over" : ""}`}
      style={{ cursor: stageCursor }}
      onWheel={handleWheel}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onPointerDown={(e) => {
        if (spacePressed || activeTool === "pan" || e.button === 1) {
          startGesture(e, "pan");
        } else if (e.target === e.currentTarget) {
          onSelectIds?.([]);
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={cancelGesture}
      onLostPointerCapture={cancelGesture}
      role="region"
      aria-label={`Free Design canvas ${doc.widthMm} by ${doc.heightMm} millimeters`}
    >
      <div
        className="fd-canvas-frame"
        style={{
          paddingLeft: showRulers ? RULER_PX : 0,
          paddingTop: showRulers ? RULER_PX : 0,
          transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
        }}
      >
        {showRulers && (
          <>
            <div className="fd-ruler-corner" style={{ width: RULER_PX, height: RULER_PX }}>
              mm
            </div>
            <div className="fd-ruler-x" style={{ left: RULER_PX, width: artW, height: RULER_PX }}>
              {xTicks.map((mm) => (
                <span key={mm} className="fd-ruler-tick-x" style={{ left: `${(mm / doc.widthMm) * 100}%` }}>
                  {mm}
                </span>
              ))}
            </div>
            <div className="fd-ruler-y" style={{ top: RULER_PX, height: artH, width: RULER_PX }}>
              {yTicks.map((mm) => (
                <span key={mm} className="fd-ruler-tick-y" style={{ top: `${(mm / doc.heightMm) * 100}%` }}>
                  {mm}
                </span>
              ))}
            </div>
          </>
        )}

        <div
          data-testid="free-design-artboard"
          className={`fd-artboard-wrap${isThermal ? " is-thermal-preview" : ""}`}
          style={{ width: artW, height: artH }}
        >
          {/* Canonical physical-mm SVG artwork layer */}
          <div
            className="fd-artboard-svg"
            style={{ width: artW, height: artH }}
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />

          {/* Interactive mm overlay for guides, marquee, pen tool, hit targets & handles */}
          {!readOnly && (
            <svg
              ref={svgRef}
              className="fd-overlay-svg"
              viewBox={`0 0 ${doc.widthMm} ${doc.heightMm}`}
              width={artW}
              height={artH}
              onPointerDown={handleArtboardPointerDown}
              onDoubleClick={handleDoubleClickArtboard}
            >
              {/* Optional snap grid */}
              {showGrid && snapGridMm > 0 && (
                <g pointerEvents="none" opacity="0.22">
                  {Array.from({ length: Math.floor(doc.widthMm / Math.max(2, snapGridMm * 2)) }, (_, i) => {
                    const x = (i + 1) * Math.max(2, snapGridMm * 2);
                    return (
                      <line
                        key={`gx-${x}`}
                        x1={x}
                        y1={0}
                        x2={x}
                        y2={doc.heightMm}
                        stroke="#64748b"
                        strokeWidth={0.12}
                      />
                    );
                  })}
                  {Array.from({ length: Math.floor(doc.heightMm / Math.max(2, snapGridMm * 2)) }, (_, i) => {
                    const y = (i + 1) * Math.max(2, snapGridMm * 2);
                    return (
                      <line key={`gy-${y}`} x1={0} y1={y} x2={doc.widthMm} y2={y} stroke="#64748b" strokeWidth={0.12} />
                    );
                  })}
                </g>
              )}

              {/* Bleed overlay */}
              {showBleed && doc.bleedMm > 0 && (
                <rect
                  x={-doc.bleedMm}
                  y={-doc.bleedMm}
                  width={doc.widthMm + doc.bleedMm * 2}
                  height={doc.heightMm + doc.bleedMm * 2}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth={0.2}
                  strokeDasharray="0.9 0.7"
                  pointerEvents="none"
                />
              )}

              {/* Safe margin overlay */}
              {showSafe && doc.safeMarginMm > 0 && (
                <rect
                  x={doc.safeMarginMm}
                  y={doc.safeMarginMm}
                  width={Math.max(0, doc.widthMm - doc.safeMarginMm * 2)}
                  height={Math.max(0, doc.heightMm - doc.safeMarginMm * 2)}
                  rx={doc.shape === "rounded" ? Math.max(0, (doc.cornerRadiusMm || 2) - 0.5) : 0}
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth={0.2}
                  strokeDasharray="1 0.8"
                  pointerEvents="none"
                />
              )}

              {/* Smart alignment snap guides */}
              {snapGuides.map((g, idx) =>
                g.axis === "x" ? (
                  <line
                    key={`sgx-${idx}`}
                    x1={g.posMm}
                    y1={0}
                    x2={g.posMm}
                    y2={doc.heightMm}
                    stroke="#ec4899"
                    strokeWidth={0.26}
                    strokeDasharray="0.8 0.5"
                    pointerEvents="none"
                  />
                ) : (
                  <line
                    key={`sgy-${idx}`}
                    x1={0}
                    y1={g.posMm}
                    x2={doc.widthMm}
                    y2={g.posMm}
                    stroke="#ec4899"
                    strokeWidth={0.26}
                    strokeDasharray="0.8 0.5"
                    pointerEvents="none"
                  />
                )
              )}

              {/* Click/drag hitboxes for every visible non-group layer (only in select mode) */}
              {activeTool === "select" &&
                !spacePressed &&
                doc.layers
                  .filter((l) => l.visible !== false && l.type !== "group")
                  .map((l) => {
                    const isSel = selectedSet.has(l.id);
                    const tf = l.rotationDeg
                      ? `rotate(${l.rotationDeg} ${l.xMm + l.widthMm / 2} ${l.yMm + l.heightMm / 2})`
                      : undefined;
                    return (
                      <rect
                        key={`hit-${l.id}`}
                        x={l.xMm}
                        y={l.yMm}
                        width={l.widthMm}
                        height={l.heightMm}
                        transform={tf}
                        fill="transparent"
                        stroke={isSel ? "#2563eb" : "transparent"}
                        strokeWidth={isSel ? 0.35 : 0}
                        style={{ cursor: l.locked ? "not-allowed" : "move" }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (e.shiftKey) {
                            const nextIds = isSel ? selectedIds.filter((id) => id !== l.id) : [...selectedIds, l.id];
                            onSelectIds?.(nextIds);
                          } else if (!isSel) {
                            onSelectIds?.([l.id]);
                          }
                          if (!l.locked) startGesture(e, "move", l);
                        }}
                      />
                    );
                  })}

              {/* Marquee selection box */}
              {marqueeMm && (
                <rect
                  className="fd-marquee-rect"
                  x={Math.min(marqueeMm.x1, marqueeMm.x2)}
                  y={Math.min(marqueeMm.y1, marqueeMm.y2)}
                  width={Math.abs(marqueeMm.x2 - marqueeMm.x1)}
                  height={Math.abs(marqueeMm.y2 - marqueeMm.y1)}
                  fill="rgba(37, 99, 235, 0.12)"
                  stroke="#2563eb"
                  strokeWidth={0.28}
                  strokeDasharray="0.8 0.5"
                  pointerEvents="none"
                />
              )}

              {/* Live Pen tool polyline & vertices */}
              {activeTool === "pen" && penPoints.length > 0 && (
                <g pointerEvents="none">
                  <polyline
                    points={penPoints.map((p) => `${p.xMm},${p.yMm}`).join(" ")}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={0.35}
                  />
                  {penPoints.map((p, idx) => (
                    <circle
                      key={`pen-${idx}`}
                      cx={p.xMm}
                      cy={p.yMm}
                      r={idx === 0 ? 0.9 : 0.65}
                      fill={idx === 0 ? "#2563eb" : "#ffffff"}
                      stroke="#2563eb"
                      strokeWidth={0.28}
                    />
                  ))}
                </g>
              )}

              {/* Resize + Rotate handles for single selected unlocked layer */}
              {activeTool === "select" &&
                selectedLayers.length === 1 &&
                !selectedLayers[0].locked &&
                (() => {
                  const l = selectedLayers[0];
                  const hs = Math.max(1.1, 7 / pxPerMm);
                  const corners = [
                    { k: "nw", x: l.xMm, y: l.yMm, cur: "nwse-resize" },
                    { k: "ne", x: l.xMm + l.widthMm, y: l.yMm, cur: "nesw-resize" },
                    { k: "sw", x: l.xMm, y: l.yMm + l.heightMm, cur: "nesw-resize" },
                    { k: "se", x: l.xMm + l.widthMm, y: l.yMm + l.heightMm, cur: "nwse-resize" },
                  ];
                  const rotX = l.xMm + l.widthMm / 2;
                  const rotY = l.yMm - Math.max(2.6, 16 / pxPerMm);
                  return (
                    <g
                      transform={
                        l.rotationDeg
                          ? `rotate(${l.rotationDeg} ${l.xMm + l.widthMm / 2} ${l.yMm + l.heightMm / 2})`
                          : undefined
                      }
                    >
                      <line
                        x1={rotX}
                        y1={l.yMm}
                        x2={rotX}
                        y2={rotY}
                        stroke="#2563eb"
                        strokeWidth={0.25}
                        pointerEvents="none"
                      />
                      <circle
                        cx={rotX}
                        cy={rotY}
                        r={hs * 0.62}
                        fill="#ffffff"
                        stroke="#2563eb"
                        strokeWidth={0.3}
                        style={{ cursor: "grab" }}
                        onPointerDown={(e) => startGesture(e, "rotate", l)}
                      />
                      {corners.map((c) => (
                        <rect
                          key={c.k}
                          x={c.x - hs / 2}
                          y={c.y - hs / 2}
                          width={hs}
                          height={hs}
                          rx={0.2}
                          fill="#ffffff"
                          stroke="#2563eb"
                          strokeWidth={0.3}
                          style={{ cursor: c.cur }}
                          onPointerDown={(e) => startGesture(e, "resize", l, c.k)}
                        />
                      ))}
                    </g>
                  );
                })()}
            </svg>
          )}

          {!readOnly && isThermal && <div className="fd-thermal-badge">Thermal 1-bit Preview</div>}
          {activeTool === "pen" && (
            <div className="fd-pen-hint">
              Pen: click to place points ({penPoints.length}) · double-click or Enter to finish · Esc to cancel
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default FreeDesignCanvas;
