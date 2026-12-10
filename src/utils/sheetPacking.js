// Packs labels onto sheets (A4 or Letter) with as few pages as possible.
//
// Uses the MaxRects method: the free space on a page is kept as a list of overlapping
// rectangles, and each label goes where it fits best. Several orders and fit rules are
// tried, with and without turning labels 90 degrees, and the layout with the fewest
// pages wins, then the one with fewest turned labels, then the one that leaves the most
// paper free on the last page. Areas such as cutter marks can be kept clear.
//
// All sizes are in mm. Page coordinates start at the page's top-left corner.

const EPS = 1e-6;

const overlaps = (a, b) =>
  a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;

const contains = (outer, inner) =>
  inner.x >= outer.x - EPS &&
  inner.y >= outer.y - EPS &&
  inner.x + inner.w <= outer.x + outer.w + EPS &&
  inner.y + inner.h <= outer.y + outer.h + EPS;

function splitFree(free, used) {
  const next = [];
  for (const fr of free) {
    if (!overlaps(fr, used)) {
      next.push(fr);
      continue;
    }
    if (used.x > fr.x + EPS) next.push({ x: fr.x, y: fr.y, w: used.x - fr.x, h: fr.h });
    if (used.x + used.w < fr.x + fr.w - EPS)
      next.push({ x: used.x + used.w, y: fr.y, w: fr.x + fr.w - used.x - used.w, h: fr.h });
    if (used.y > fr.y + EPS) next.push({ x: fr.x, y: fr.y, w: fr.w, h: used.y - fr.y });
    if (used.y + used.h < fr.y + fr.h - EPS)
      next.push({ x: fr.x, y: used.y + used.h, w: fr.w, h: fr.y + fr.h - used.y - used.h });
  }
  return next.filter(
    (r, i) => r.w > EPS && r.h > EPS && !next.some((o, j) => j !== i && contains(o, r) && (!contains(r, o) || j < i))
  );
}

const RULES = {
  // best short side fit: snug fits, good paper use
  bssf: (fr, w, h) => [Math.min(fr.w - w, fr.h - h), Math.max(fr.w - w, fr.h - h)],
  // top-left: tidy rows
  tl: (fr) => [fr.y, fr.x],
  // best area fit
  baf: (fr, w, h) => [fr.w * fr.h - w * h, Math.min(fr.w - w, fr.h - h)],
};

const better = (a, b) => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i] - EPS) return true;
    if (a[i] > b[i] + EPS) return false;
  }
  return false;
};

function newPage(binW, binH, blocked) {
  let free = [{ x: 0, y: 0, w: binW, h: binH }];
  blocked.forEach((b) => {
    free = splitFree(free, b);
  });
  return { free, items: [] };
}

function packOnce(items, { binW, binH, gap, blocked, firstBlocked = [], rule, allowRotate }) {
  const score = RULES[rule];
  const pages = [];
  let remaining = items.slice();
  const unplaced = [];
  // A label that cannot fit on an empty page is reported, never looped on.
  remaining = remaining.filter((it) => {
    const fits =
      (it.w + gap <= binW + EPS && it.h + gap <= binH + EPS) ||
      (allowRotate && it.h + gap <= binW + EPS && it.w + gap <= binH + EPS);
    if (!fits) unplaced.push(it);
    return fits;
  });
  while (remaining.length) {
    // The first sheet may be partly used already: its used areas are kept clear too.
    const page = newPage(binW, binH, pages.length === 0 ? blocked.concat(firstBlocked) : blocked);
    const left = [];
    for (const it of remaining) {
      let best = null;
      const options = allowRotate && Math.abs(it.w - it.h) > EPS ? [false, true] : [false];
      for (const rotated of options) {
        const w = (rotated ? it.h : it.w) + gap;
        const h = (rotated ? it.w : it.h) + gap;
        for (const fr of page.free) {
          if (w > fr.w + EPS || h > fr.h + EPS) continue;
          // turning a label is only worth it when it scores better
          const s = [...score(fr, w, h), rotated ? 1 : 0];
          if (!best || better(s, best.s)) best = { s, x: fr.x, y: fr.y, w, h, rotated };
        }
      }
      if (!best) {
        left.push(it);
        continue;
      }
      page.free = splitFree(page.free, { x: best.x, y: best.y, w: best.w, h: best.h });
      page.items.push({
        item: it,
        x: best.x,
        y: best.y,
        w: best.w - gap,
        h: best.h - gap,
        rotated: best.rotated,
      });
    }
    if (!page.items.length) {
      unplaced.push(...left);
      break;
    }
    pages.push(page);
    remaining = left;
  }
  return { pages, unplaced };
}

const SORTS = {
  height: (a, b) => b.h - a.h || b.w - a.w,
  width: (a, b) => b.w - a.w || b.h - a.h,
  area: (a, b) => b.w * b.h - a.w * a.h || b.h - a.h,
  longSide: (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
};

const RULE_RANK = { tl: 0, bssf: 1, baf: 2 };

function quality(result, rule) {
  const last = result.pages[result.pages.length - 1];
  const lastBottom = last ? Math.max(...last.items.map((p) => p.y + p.h)) : 0;
  const rotated = result.pages.reduce((n, p) => n + p.items.filter((i) => i.rotated).length, 0);
  // Fewest sheets first. Labels are turned only when that saves a sheet; then the layout that
  // leaves the most paper free at the bottom of the last sheet (in 10 mm steps), so the
  // rest of that sheet can be cut off and used again; then tidy rows.
  return [result.unplaced.length, result.pages.length, rotated, Math.round(lastBottom / 10), RULE_RANK[rule]];
}

/**
 * items: [{ w, h, ...anything }] in mm, in queue order.
 * options: pageW, pageH, margin (all four sides), gap (between labels),
 *          keepClear ([{x, y, w, h}] in page mm, every page), firstPageKeepClear (the same, first
 *          page only: areas of a partly used sheet), allowRotate.
 * Returns { pages: [{ items: [{ item, x, y, w, h, rotated }] }], unplaced: [item] },
 * with x and y in page mm (margin included). w and h are the footprint on the page,
 * so a turned label has its width and height swapped.
 */
export function packSheets(
  items,
  { pageW = 210, pageH = 297, margin = 5, gap = 1.5, keepClear = [], firstPageKeepClear = [], allowRotate = false } = {}
) {
  // Gap is added to every label and to the usable area, so labels keep the gap
  // between them but not along the margin.
  const binW = pageW - margin * 2 + gap;
  const binH = pageH - margin * 2 + gap;
  const toBin = (rects) =>
    rects
      .map((r) => ({ x: r.x - margin, y: r.y - margin, w: r.w + gap, h: r.h + gap }))
      .map((r) => {
        const x = Math.max(0, r.x);
        const y = Math.max(0, r.y);
        return { x, y, w: Math.min(binW, r.x + r.w) - x, h: Math.min(binH, r.y + r.h) - y };
      })
      .filter((r) => r.w > 0 && r.h > 0);
  const blocked = toBin(keepClear);
  const firstBlocked = toBin(firstPageKeepClear);
  const indexed = items.map((it, i) => ({ ...it, __i: i }));

  let best = null;
  for (const sortKey of Object.keys(SORTS)) {
    // stable sort keeps same-size labels (and sequenced SKUs) in queue order
    const ordered = indexed.slice().sort((a, b) => SORTS[sortKey](a, b) || a.__i - b.__i);
    for (const rule of Object.keys(RULES)) {
      for (const allowTurn of allowRotate ? [false, true] : [false]) {
        const r = packOnce(ordered, {
          binW,
          binH,
          gap,
          blocked,
          firstBlocked,
          rule,
          allowRotate: allowTurn,
        });
        const q = quality(r, rule);
        if (!best || better(q, best.q)) best = { r, q };
      }
    }
  }

  const strip = ({ __i, ...rest }) => rest;
  const pages = best.r.pages.map((p) => ({
    items: p.items
      .map((pl) => ({ ...pl, item: strip(pl.item), x: pl.x + margin, y: pl.y + margin }))
      // reading order on the sheet: rows top to bottom, then left to right
      .sort((a, b) => a.y - b.y || a.x - b.x),
  }));
  return { pages, unplaced: best.r.unplaced.map(strip) };
}

/**
 * Paper use for a packed job: label area, sheet area, waste and fill per sheet.
 * usedArea: area already used on the first sheet (a partly used sheet), counted neither as
 * label nor as waste.
 */
export function packingStats(pages, { pageW = 210, pageH = 297, usedArea = 0 } = {}) {
  const sheetArea = pageW * pageH;
  const perPage = pages.map((p, i) => {
    const labelArea = p.items.reduce((s, it) => s + it.w * it.h, 0);
    const available = sheetArea - (i === 0 ? usedArea : 0);
    return { labelArea, fill: available > 0 ? labelArea / available : 0 };
  });
  const labelArea = perPage.reduce((s, p) => s + p.labelArea, 0);
  const paperArea = pages.length * sheetArea - (pages.length ? usedArea : 0);
  return {
    sheets: pages.length,
    labelArea,
    paperArea,
    wasteArea: Math.max(0, paperArea - labelArea),
    utilization: paperArea > 0 ? labelArea / paperArea : 0,
    perPageFill: perPage.map((p) => p.fill),
    rotated: pages.reduce((n, p) => n + p.items.filter((it) => it.rotated).length, 0),
  };
}

/** Share of the page area covered by labels, 0 to 1. */
export function sheetFill(page, pageW = 210, pageH = 297) {
  return page.items.reduce((s, p) => s + p.w * p.h, 0) / (pageW * pageH);
}
