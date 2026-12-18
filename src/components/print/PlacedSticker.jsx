import React from "react";
import { StickerRender, stickerPaper } from "../sticker/StickerRender.jsx";

// One label placed on a sheet, in px (k = px per mm). A label turned 90 degrees is rotated into its
// footprint. With a bleed (cutter sheets), a coloured label prints a little past its cut line, so a
// slightly off cut still shows no white edge.
export function PlacedSticker({
  placed,
  k,
  bleed = 0,
  entry,
  theme,
  codeType,
  logoPlacement,
  fontScale,
  showCutMarks,
  outline,
  settings,
  paperSize = null,
  rollDpi = null,
}) {
  const b = bleed;
  const t = placed.t;
  return (
    <div
      // The artwork check reads these back from the printed markup and compares them with the plan.
      data-sku={entry.sku}
      data-template-id={t.id}
      data-theme={theme}
      style={{
        position: "absolute",
        left: (placed.x - b) * k,
        top: (placed.y - b) * k,
        width: (placed.w + b * 2) * k,
        height: (placed.h + b * 2) * k,
        background: b ? stickerPaper(theme) : "transparent",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: b * k,
          top: b * k,
          transform: placed.rotated ? `translateX(${t.h * k}px) rotate(90deg)` : undefined,
          transformOrigin: "0 0",
        }}
      >
        <StickerRender
          templateId={entry.templateId}
          item={entry.item}
          scale={k}
          theme={theme}
          codeType={codeType}
          logoPlacement={logoPlacement}
          fontScale={fontScale}
          showCutMarks={showCutMarks}
          outline={outline}
          settings={settings}
          paperSize={paperSize}
          rollDpi={rollDpi}
          qrConfig={entry?.options?.qrConfig || null}
          editableArtwork={entry?.options?.editableArtwork || null}
          freeDesignSnapshot={entry?.options?.freeDesignSnapshot || null}
        />
      </div>
    </div>
  );
}
