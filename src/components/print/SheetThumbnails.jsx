import React from "react";
import { sheetThumbnail, thumbnailPages } from "../../utils/sheetThumbnails.js";

/**
 * Every sheet of the job, drawn small (ST-C05). Each thumbnail shows where the labels sit and how many there are;
 * clicking one shows that page in the preview. A partly used first sheet shows its used areas hatched.
 */
export function SheetThumbnails({ pages, pageW, pageH, usedAreas = [], activeIndex = 0, onPick }) {
  const { shown, hidden } = thumbnailPages(pages);
  if (shown.length < 2) return null;
  return (
    <div role="group" aria-label="Sheet pages" className="prt-thumbs" data-testid="sheet-thumbnails">
      <ol className="prt-thumbs-list">
        {shown.map((page, i) => {
          const thumb = sheetThumbnail(page, { pageW, pageH, usedAreas, first: i === 0 });
          const active = i === activeIndex;
          return (
            <li key={i}>
              <button
                type="button"
                className="prt-thumb"
                aria-current={active ? "page" : undefined}
                aria-label={`Page ${i + 1}, ${thumb.count} ${thumb.count === 1 ? "label" : "labels"}`}
                onClick={() => onPick(i)}
              >
                <svg
                  width={thumb.width}
                  height={thumb.height}
                  viewBox={`0 0 ${thumb.width} ${thumb.height}`}
                  aria-hidden="true"
                  focusable="false"
                >
                  <rect className="prt-thumb-sheet" x="0" y="0" width={thumb.width} height={thumb.height} />
                  {thumb.used.map((r, j) => (
                    <rect key={`u${j}`} className="prt-thumb-used" x={r.x} y={r.y} width={r.w} height={r.h} />
                  ))}
                  {thumb.labels.map((r, j) =>
                    r.round ? (
                      <ellipse
                        key={j}
                        className="prt-thumb-label"
                        cx={r.x + r.w / 2}
                        cy={r.y + r.h / 2}
                        rx={r.w / 2}
                        ry={r.h / 2}
                      />
                    ) : (
                      <rect key={j} className="prt-thumb-label" x={r.x} y={r.y} width={r.w} height={r.h} />
                    )
                  )}
                </svg>
                <span className="prt-thumb-caption">
                  {i + 1} · {thumb.count}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {hidden > 0 && (
        <p className="prt-mute">
          {hidden} more {hidden === 1 ? "page" : "pages"}: use Go to page.
        </p>
      )}
    </div>
  );
}
