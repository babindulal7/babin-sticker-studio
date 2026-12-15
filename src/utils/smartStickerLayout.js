// Independent adaptive layout preflight; not a print authorization or inventory identity.
export function smartStickerLayout({
  w,
  h,
  shape = "rect",
  radius = 0,
  inset = 2,
  logo = true,
  name = "",
  sku = "",
  qr = "",
  text = "",
  number = "",
  mode = "equipment",
} = {}) {
  if (
    ![w, h, radius, inset].every(Number.isFinite) ||
    w <= 0 ||
    h <= 0 ||
    inset < 0 ||
    radius < 0 ||
    !["rect", "rounded", "circle", "oval"].includes(shape) ||
    !["equipment", "branding"].includes(mode) ||
    (shape === "circle" && w !== h) ||
    (shape === "rounded" && radius > Math.min(w, h) / 2)
  )
    throw Error("Invalid sticker geometry.");
  const clean = (value) => String(value ?? "").trim();
  const aw = w - 2 * inset,
    ah = h - 2 * inset;
  if (aw <= 0 || ah <= 0) throw Error("Sticker has no safe area.");
  const curved = shape === "circle" || shape === "oval";
  const corner = shape === "rounded" ? Math.max(0, radius - inset) * (1 - Math.SQRT1_2) : 0;
  const bw = curved ? aw * Math.SQRT1_2 : aw - 2 * corner;
  const bh = curved ? ah * Math.SQRT1_2 : ah - 2 * corner;
  const box = { x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh };
  const layers = [];
  const gap = Math.min(1.2, bw / 20, bh / 20);
  const fit = (id, b, ratio, value) => {
    const width = Math.min(b.w, b.h * ratio),
      height = width / ratio;
    layers.push({
      id,
      x: b.x + (b.w - width) / 2,
      y: b.y + (b.h - height) / 2,
      w: width,
      h: height,
      ...(value ? { value } : {}),
    });
  };
  const stack = (items, b) => {
    const weights = items.map(({ id }) => (id === "number" || id === "sku" ? 0.8 : 1));
    const sum = weights.reduce((a, v) => a + v, 0);
    const free = b.h - gap * (items.length - 1);
    let y = b.y;
    items.forEach((item, i) => {
      const height = (free * weights[i]) / sum;
      layers.push({ ...item, x: b.x, y, w: b.w, h: height });
      y += height + gap;
    });
  };
  if (mode === "branding") {
    const labels = [
      { id: "text", value: clean(text) },
      { id: "number", value: clean(number) },
    ].filter((item) => item.value);
    if (logo && labels.length) {
      const top = bh * (labels.length === 1 ? 0.7 : 0.58);
      fit("logo", { ...box, h: top - gap / 2 }, 600 / 393);
      stack(labels, { x: box.x, y: box.y + top + gap / 2, w: bw, h: bh - top - gap / 2 });
    } else if (logo) fit("logo", box, 600 / 393);
    else if (labels.length) stack(labels, box);
  } else {
    const labels = [
      { id: "name", value: clean(name) },
      { id: "sku", value: clean(sku) },
    ].filter((item) => item.value);
    const graphics = [
      ...(logo ? [{ id: "logo", ratio: 600 / 393 }] : []),
      ...(clean(qr) ? [{ id: "qr", ratio: 1, value: clean(qr) }] : []),
    ];
    if (!graphics.length && labels.length) stack(labels, box);
    else if (!labels.length && graphics.length === 1) fit(graphics[0].id, box, graphics[0].ratio, graphics[0].value);
    else if (curved || w / h < 1.55) {
      const top = labels.length ? bh * 0.55 : bh;
      const cell = (bw - gap * (graphics.length - 1)) / graphics.length;
      graphics.forEach((item, i) =>
        fit(
          item.id,
          { x: box.x + i * (cell + gap), y: box.y, w: cell, h: top - (labels.length ? gap / 2 : 0) },
          item.ratio,
          item.value
        )
      );
      if (labels.length) stack(labels, { x: box.x, y: box.y + top + gap / 2, w: bw, h: bh - top - gap / 2 });
    } else {
      const slots = [
        ...graphics.filter((item) => item.id === "logo"),
        ...(labels.length ? [{ id: "labels" }] : []),
        ...graphics.filter((item) => item.id === "qr"),
      ];
      const weights = slots.map((item) => (item.id === "labels" ? 2 : 1));
      const free = bw - gap * (slots.length - 1),
        total = weights.reduce((a, v) => a + v, 0);
      let x = box.x;
      slots.forEach((item, i) => {
        const width = (free * weights[i]) / total,
          b = { x, y: box.y, w: width, h: bh };
        if (item.id === "labels") stack(labels, b);
        else fit(item.id, b, item.ratio, item.value);
        x += width + gap;
      });
    }
  }
  if (!layers.length) throw Error("Choose at least one visible sticker element.");
  return { w, h, shape, radius, layers };
}

export function brandingNumberAt(start, index = 0) {
  const value = String(start ?? "").trim();
  const match = /^(.*?)(\d+)$/.exec(value);
  if (!match || !Number.isSafeInteger(index) || index < 0 || !Number.isSafeInteger(Number(match[2]) + index))
    throw Error("Invalid numbering sequence.");
  return match[1] + String(Number(match[2]) + index).padStart(match[2].length, "0");
}
