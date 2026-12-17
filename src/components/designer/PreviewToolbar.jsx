import React from "react";
import { Maximize2, Redo2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { Button, IconButton } from "../common/Button.jsx";

/**
 * The tools that act on the sticker being drawn, next to it: undo and redo of the whole design, and the zoom.
 * @param {Object} props
 * @param {{ canUndo: boolean, canRedo: boolean, undo: () => void, redo: () => void }} props.history
 * @param {number} props.zoom 1 is the sticker's real size
 * @param {() => void} props.onZoomIn
 * @param {() => void} props.onZoomOut
 * @param {() => void} props.onFit
 */
export function PreviewToolbar({ history, zoom, onZoomIn, onZoomOut, onFit }) {
  return (
    <div className="dsg-toolbar" role="toolbar" aria-label="Design and preview tools" data-testid="designer-toolbar">
      <div className="dsg-toolbar-group">
        <IconButton
          ariaLabel="Undo"
          title="Undo (Ctrl+Z)"
          aria-keyshortcuts="Control+Z"
          disabled={!history.canUndo}
          onClick={history.undo}
        >
          <Undo2 size={18} aria-hidden="true" focusable="false" />
        </IconButton>
        <IconButton
          ariaLabel="Redo"
          title="Redo (Ctrl+Shift+Z)"
          aria-keyshortcuts="Control+Shift+Z Control+Y"
          disabled={!history.canRedo}
          onClick={history.redo}
        >
          <Redo2 size={18} aria-hidden="true" focusable="false" />
        </IconButton>
      </div>
      <div className="dsg-toolbar-group dsg-zoom" role="group" aria-label="Zoom">
        <IconButton ariaLabel="Zoom out" onClick={onZoomOut}>
          <ZoomOut size={18} aria-hidden="true" focusable="false" />
        </IconButton>
        <span className="dsg-zoom-read" aria-live="polite" data-testid="designer-zoom">
          {Math.round(zoom * 100)}%
        </span>
        <IconButton ariaLabel="Zoom in" onClick={onZoomIn}>
          <ZoomIn size={18} aria-hidden="true" focusable="false" />
        </IconButton>
        <Button variant="ghost" size="sm" ariaLabel="Fit preview" title="Fit preview (F)" onClick={onFit}>
          <Maximize2 size={16} aria-hidden="true" focusable="false" />
          <span className="dsg-toolbar-word">Fit</span>
        </Button>
      </div>
    </div>
  );
}

export default PreviewToolbar;
