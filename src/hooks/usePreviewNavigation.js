import { useState, useRef, useEffect, useCallback } from "react";
import { fitZoom, clampZoom, previewShortcut, contentViewport } from "../utils/previewNavigation.js";
// Preview-only state. No planner, print HTML, physical geometry or history mutations.
export function usePreviewNavigation({
  viewport,
  zoom,
  setZoom,
  maxZoom = 2.5,
  resetZoom = 1,
  step = 0.2,
  baseWidth,
  baseHeight,
  extraHeight = 0,
  onPage = null,
}) {
  const [autoFit, setAutoFit] = useState(true),
    [dragging, setDragging] = useState(false);
  const drag = useRef(null);
  const fit = useCallback(() => {
    const el = viewport.current;
    if (!el) return;
    const available = contentViewport(el, getComputedStyle(el));
    const value = fitZoom({ ...available, baseWidth, baseHeight, extraHeight, maxZoom });
    if (value === null) return;
    setZoom((old) => (Math.abs(old - value) < 0.0001 ? old : value));
    el.scrollTo(0, 0);
  }, [viewport, setZoom, baseWidth, baseHeight, extraHeight, maxZoom]);
  useEffect(() => {
    if (!autoFit || !viewport.current) return;
    const el = viewport.current;
    fit();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", fit);
      return () => window.removeEventListener("resize", fit);
    }
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [autoFit, fit, viewport]);
  const manualZoom = (next) => {
    setAutoFit(false);
    setZoom((old) => clampZoom(typeof next === "function" ? next(old) : next, maxZoom));
  };
  const fitNow = () => {
    setAutoFit(true);
    fit();
  };
  const reset = () => {
    manualZoom(resetZoom);
    viewport.current?.scrollTo(0, 0);
  };
  const finish = (e) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };
  const panProps = {
    tabIndex: 0,
    "aria-label": "Preview canvas. Drag to pan; plus or minus to zoom; F to fit; zero to reset.",
    "data-panning": dragging ? "true" : "false",
    onPointerDown: (e) => {
      // Touch and pen keep native scrolling; do not suppress pinch or system accessibility zoom.
      if (
        e.pointerType !== "mouse" ||
        e.button !== 0 ||
        e.target.closest?.("button,input,select,a,textarea,[contenteditable=true]")
      )
        return;
      const el = e.currentTarget;
      el.focus({ preventScroll: true });
      if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
      el.setPointerCapture(e.pointerId);
      setDragging(true);
      e.preventDefault();
    },
    onPointerMove: (e) => {
      const s = drag.current;
      if (!s || s.id !== e.pointerId) return;
      e.currentTarget.scrollLeft = s.left + s.x - e.clientX;
      e.currentTarget.scrollTop = s.top + s.y - e.clientY;
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onKeyDown: (e) => {
      const action = previewShortcut(e);
      if (!action || ((action === "prev" || action === "next") && !onPage)) return;
      e.preventDefault();
      if (action === "fit") fitNow();
      else if (action === "reset") reset();
      else if (action === "in") manualZoom((z) => z + step);
      else if (action === "out") manualZoom((z) => z - step);
      else onPage(action === "next" ? 1 : -1);
    },
  };
  return { autoFit, setAutoFit, fitNow, manualZoom, reset, panProps, zoom };
}
