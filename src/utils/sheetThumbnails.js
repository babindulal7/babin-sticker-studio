// Page thumbnails for the print preview (ST-C05): every sheet of the job drawn small, so the operator can see how the
// labels fill each sheet and jump to a page. Plain numbers only; the drawing is in SheetThumbnails.jsx. A thumbnail is
// never used for printing.

/** At most this many thumbnails are drawn; the rest are reached with the page picker. */
export const THUMBNAIL_LIMIT = 60;

const isRound = (t) => t?.shape === "circle" || t?.shape === "oval";

/**
 * One sheet scaled to fit a box of maxPx on its longest side.
 * page: a planned page ({ items: [{ x, y, w, h, t }] }, in mm). pageW, pageH: the sheet in mm.
 * usedAreas: parts of a partly used first sheet, drawn on page 0 only.
 * Returns { width, height, labels: [{ x, y, w, h, round }], used: [{ x, y, w, h }], count }, in px.
 */
export function sheetThumbnail(page, { pageW, pageH, usedAreas = [], first = false, maxPx = 72 } = {}) {
  const w = Number(pageW) > 0 ? Number(pageW) : 210;
  const h = Number(pageH) > 0 ? Number(pageH) : 297;
  const k = maxPx / Math.max(w, h);
  const box = (r) => ({ x: r.x * k, y: r.y * k, w: Math.max(1, r.w * k), h: Math.max(1, r.h * k) });
  const items = Array.isArray(page?.items) ? page.items : [];
  return {
    width: w * k,
    height: h * k,
    labels: items.map((p) => ({ ...box(p), round: isRound(p.t) })),
    used: first ? usedAreas.map(box) : [],
    count: items.length,
  };
}

/** The pages to draw as thumbnails, and how many are left out past the limit. */
export function thumbnailPages(pages = [], limit = THUMBNAIL_LIMIT) {
  const list = Array.isArray(pages) ? pages : [];
  return { shown: list.slice(0, limit), hidden: Math.max(0, list.length - limit) };
}
