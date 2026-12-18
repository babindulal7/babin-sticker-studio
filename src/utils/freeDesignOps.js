// ST-23: Pure immutable object editing operations for Free Design layers:
// move, resize, rotate, reorder, group/ungroup, align, distribute, snap, clipboard, and coalesced undo/redo.

import { makeDesignId, roundMm } from "./freeDesignDoc.js";

function touch(doc, layers) {
  return {
    ...doc,
    layers,
    updatedAt: new Date().toISOString(),
    revision: (doc.revision || 1) + 1,
  };
}

export function snapValue(val, gridMm = 0, targets = [], thresholdMm = 0.8) {
  let out = val;
  for (const t of targets) {
    if (Math.abs(out - t) <= thresholdMm) return roundMm(t);
  }
  if (gridMm > 0) {
    out = Math.round(out / gridMm) * gridMm;
  }
  return roundMm(out);
}

export function moveLayers(doc, ids, dxMm, dyMm, { snapGridMm = 0 } = {}) {
  const idSet = new Set(ids);
  if (idSet.size === 0) return doc;
  const targetsX = [0, doc.widthMm / 2, doc.widthMm, doc.safeMarginMm || 0, doc.widthMm - (doc.safeMarginMm || 0)];
  const targetsY = [0, doc.heightMm / 2, doc.heightMm, doc.safeMarginMm || 0, doc.heightMm - (doc.safeMarginMm || 0)];

  let changed = false;
  const layers = doc.layers.map((l) => {
    if (!idSet.has(l.id) || l.locked) return l;
    changed = true;
    const nx = snapGridMm > 0 ? snapValue(l.xMm + dxMm, snapGridMm, targetsX, 0.5) : roundMm(l.xMm + dxMm);
    const ny = snapGridMm > 0 ? snapValue(l.yMm + dyMm, snapGridMm, targetsY, 0.5) : roundMm(l.yMm + dyMm);
    return { ...l, xMm: nx, yMm: ny };
  });
  return changed ? touch(doc, layers) : doc;
}

export function updateLayer(doc, id, patch) {
  let changed = false;
  const layers = doc.layers.map((l) => {
    if (l.id !== id) return l;
    if (l.locked && patch.locked === undefined && patch.visible === undefined) return l;
    changed = true;
    const next = { ...l, ...patch };
    if (next.widthMm !== undefined) next.widthMm = roundMm(Math.max(1, Number(next.widthMm) || 1));
    if (next.heightMm !== undefined) next.heightMm = roundMm(Math.max(1, Number(next.heightMm) || 1));
    if (next.xMm !== undefined) next.xMm = roundMm(Number(next.xMm) || 0);
    if (next.yMm !== undefined) next.yMm = roundMm(Number(next.yMm) || 0);
    if ((next.type === "qr" && next.aspectLocked !== false) || next.lockAspect) {
      if (patch.widthMm !== undefined && patch.heightMm === undefined) next.heightMm = next.widthMm;
      else if (patch.heightMm !== undefined && patch.widthMm === undefined) next.widthMm = next.heightMm;
    }
    return next;
  });
  return changed ? touch(doc, layers) : doc;
}

export function reorderLayer(doc, id, direction) {
  const idx = doc.layers.findIndex((l) => l.id === id);
  if (idx < 0) return doc;
  const layers = [...doc.layers];
  const [item] = layers.splice(idx, 1);
  let target = idx;
  if (direction === "up") target = Math.min(layers.length, idx + 1);
  else if (direction === "down") target = Math.max(0, idx - 1);
  else if (direction === "top") target = layers.length;
  else if (direction === "bottom") target = 0;
  layers.splice(target, 0, item);
  return touch(doc, layers);
}

export function duplicateLayers(doc, ids, offsetMm = 2) {
  const idSet = new Set(ids);
  const clones = [];
  for (const l of doc.layers) {
    if (!idSet.has(l.id)) continue;
    clones.push({
      ...l,
      id: makeDesignId("lyr"),
      name: `${l.name} copy`,
      xMm: roundMm(l.xMm + offsetMm),
      yMm: roundMm(l.yMm + offsetMm),
      locked: false,
      groupId: null,
    });
  }
  if (clones.length === 0) return { doc, createdIds: [] };
  return {
    doc: touch(doc, [...doc.layers, ...clones]),
    createdIds: clones.map((c) => c.id),
  };
}

export function deleteLayers(doc, ids) {
  const idSet = new Set(ids);
  const remaining = doc.layers.filter((l) => !idSet.has(l.id) || l.locked);
  if (remaining.length === doc.layers.length) return doc;
  const cleaned = remaining.map((l) =>
    l.type === "group" && Array.isArray(l.childIds)
      ? { ...l, childIds: l.childIds.filter((cid) => !idSet.has(cid)) }
      : l
  );
  return touch(doc, cleaned);
}

export function groupLayers(doc, ids) {
  const members = doc.layers.filter((l) => ids.includes(l.id) && l.type !== "group" && !l.locked);
  if (members.length < 2) return { doc, groupId: null };
  const minX = Math.min(...members.map((m) => m.xMm));
  const minY = Math.min(...members.map((m) => m.yMm));
  const maxX = Math.max(...members.map((m) => m.xMm + m.widthMm));
  const maxY = Math.max(...members.map((m) => m.yMm + m.heightMm));
  const groupId = makeDesignId("grp");
  const memberIds = new Set(members.map((m) => m.id));
  const groupLayer = {
    id: groupId,
    type: "group",
    name: `Group (${members.length})`,
    xMm: roundMm(minX),
    yMm: roundMm(minY),
    widthMm: roundMm(Math.max(1, maxX - minX)),
    heightMm: roundMm(Math.max(1, maxY - minY)),
    rotationDeg: 0,
    opacity: 1,
    visible: true,
    locked: false,
    groupId: null,
    childIds: members.map((m) => m.id),
  };
  const updated = doc.layers.map((l) => (memberIds.has(l.id) ? { ...l, groupId } : l));
  return { doc: touch(doc, [...updated, groupLayer]), groupId };
}

export function ungroupLayer(doc, groupId) {
  const grp = doc.layers.find((l) => l.id === groupId && l.type === "group");
  if (!grp) return doc;
  const childSet = new Set(grp.childIds || []);
  const next = doc.layers
    .filter((l) => l.id !== groupId)
    .map((l) => (childSet.has(l.id) || l.groupId === groupId ? { ...l, groupId: null } : l));
  return touch(doc, next);
}

export function alignLayers(doc, ids, alignment) {
  const selected = doc.layers.filter((l) => ids.includes(l.id) && !l.locked);
  if (selected.length === 0) return doc;
  const ref =
    selected.length === 1
      ? { minX: 0, maxX: doc.widthMm, minY: 0, maxY: doc.heightMm }
      : {
          minX: Math.min(...selected.map((l) => l.xMm)),
          maxX: Math.max(...selected.map((l) => l.xMm + l.widthMm)),
          minY: Math.min(...selected.map((l) => l.yMm)),
          maxY: Math.max(...selected.map((l) => l.yMm + l.heightMm)),
        };
  const idSet = new Set(selected.map((l) => l.id));
  const layers = doc.layers.map((l) => {
    if (!idSet.has(l.id)) return l;
    switch (alignment) {
      case "left":
        return { ...l, xMm: roundMm(ref.minX) };
      case "centerX":
        return { ...l, xMm: roundMm((ref.minX + ref.maxX - l.widthMm) / 2) };
      case "right":
        return { ...l, xMm: roundMm(ref.maxX - l.widthMm) };
      case "top":
        return { ...l, yMm: roundMm(ref.minY) };
      case "centerY":
        return { ...l, yMm: roundMm((ref.minY + ref.maxY - l.heightMm) / 2) };
      case "bottom":
        return { ...l, yMm: roundMm(ref.maxY - l.heightMm) };
      default:
        return l;
    }
  });
  return touch(doc, layers);
}

export function distributeLayers(doc, ids, axis) {
  const selected = doc.layers.filter((l) => ids.includes(l.id) && !l.locked);
  if (selected.length < 3) return doc;
  const sorted = [...selected].sort((a, b) => (axis === "horizontal" ? a.xMm - b.xMm : a.yMm - b.yMm));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = axis === "horizontal" ? last.xMm + last.widthMm - first.xMm : last.yMm + last.heightMm - first.yMm;
  const totalSize = sorted.reduce((acc, l) => acc + (axis === "horizontal" ? l.widthMm : l.heightMm), 0);
  const gap = (span - totalSize) / (sorted.length - 1);

  const posMap = new Map();
  let cursor = axis === "horizontal" ? first.xMm : first.yMm;
  for (const l of sorted) {
    posMap.set(l.id, roundMm(cursor));
    cursor += (axis === "horizontal" ? l.widthMm : l.heightMm) + gap;
  }

  const layers = doc.layers.map((l) => {
    if (!posMap.has(l.id)) return l;
    return axis === "horizontal" ? { ...l, xMm: posMap.get(l.id) } : { ...l, yMm: posMap.get(l.id) };
  });
  return touch(doc, layers);
}

export function copyLayersToClipboard(doc, ids) {
  const idSet = new Set(ids);
  return doc.layers.filter((l) => idSet.has(l.id)).map((l) => ({ ...l }));
}

export function pasteLayersFromClipboard(doc, clipboardLayers, offsetMm = 2) {
  if (!Array.isArray(clipboardLayers) || clipboardLayers.length === 0) return { doc, createdIds: [] };
  const pasted = clipboardLayers.map((l) => ({
    ...l,
    id: makeDesignId("lyr"),
    xMm: roundMm((l.xMm || 0) + offsetMm),
    yMm: roundMm((l.yMm || 0) + offsetMm),
    locked: false,
    groupId: null,
  }));
  return {
    doc: touch(doc, [...doc.layers, ...pasted]),
    createdIds: pasted.map((p) => p.id),
  };
}

function hasUniqueLayerIds(doc) {
  return new Set(doc.layers.map((l) => l.id)).size === doc.layers.length;
}

// True when two documents hold the same layers at the same position, size and rotation. Layers are matched by id, so
// object identity and the revision stamp do not matter. A repeated id makes that match ambiguous, so a document with
// one never counts as unchanged. A drag that ends where it started returns a new document object, so the canvas uses
// this to skip recording an undo step for it.
export function sameLayerGeometry(a, b) {
  if (a.layers.length !== b.layers.length) return false;
  if (!hasUniqueLayerIds(a) || !hasUniqueLayerIds(b)) return false;
  const fields = ["xMm", "yMm", "widthMm", "heightMm", "rotationDeg"];
  const bById = new Map(b.layers.map((l) => [l.id, l]));
  return a.layers.every((la) => {
    const lb = bById.get(la.id);
    return lb !== undefined && fields.every((f) => la[f] === lb[f]);
  });
}

/** Per-project undo/redo stack with gesture coalescing (e.g. pointer drag). */
export function createHistoryStack(initialDoc, maxSteps = 60) {
  return {
    past: [],
    present: initialDoc,
    future: [],
    lastCoalesceKey: null,
    maxSteps,
  };
}

// `before` is the document the step starts from; it defaults to the current present. A live drag has already written
// its moved document into present, so the drag passes its base document here or the step is dropped as a no-op.
export function pushHistory(stack, nextDoc, { coalesceKey = null, before = stack.present } = {}) {
  if (!nextDoc || nextDoc === before) return stack;
  if (coalesceKey && stack.lastCoalesceKey === coalesceKey && stack.past.length > 0) {
    return {
      ...stack,
      present: nextDoc,
      future: [],
    };
  }
  const past = [...stack.past, before].slice(-stack.maxSteps);
  return {
    ...stack,
    past,
    present: nextDoc,
    future: [],
    lastCoalesceKey: coalesceKey,
  };
}

export function undoHistory(stack) {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    ...stack,
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
    lastCoalesceKey: null,
  };
}

export function redoHistory(stack) {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    ...stack,
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
    lastCoalesceKey: null,
  };
}

export function computeMoveWithSnapGuides(
  doc,
  ids,
  dxMm,
  dyMm,
  { snapGridMm = 0, snapNeighbors = true, disableSnap = false, thresholdMm = 0.65 } = {}
) {
  const idSet = new Set(ids);
  if (idSet.size === 0) return { doc, guides: [] };
  const movable = doc.layers.filter((l) => idSet.has(l.id) && !l.locked && l.type !== "group");
  if (movable.length === 0) return { doc, guides: [] };

  let adjDx = dxMm;
  let adjDy = dyMm;
  const guides = [];

  if (!disableSnap) {
    const minX = Math.min(...movable.map((l) => l.xMm)) + dxMm;
    const maxX = Math.max(...movable.map((l) => l.xMm + l.widthMm)) + dxMm;
    const midX = (minX + maxX) / 2;
    const minY = Math.min(...movable.map((l) => l.yMm)) + dyMm;
    const maxY = Math.max(...movable.map((l) => l.yMm + l.heightMm)) + dyMm;
    const midY = (minY + maxY) / 2;

    const sm = doc.safeMarginMm || 0;
    const targetsX = [0, doc.widthMm / 2, doc.widthMm, sm, doc.widthMm - sm];
    const targetsY = [0, doc.heightMm / 2, doc.heightMm, sm, doc.heightMm - sm];

    if (snapNeighbors) {
      for (const other of doc.layers) {
        if (idSet.has(other.id) || other.visible === false || other.type === "group") continue;
        targetsX.push(other.xMm, other.xMm + other.widthMm / 2, other.xMm + other.widthMm);
        targetsY.push(other.yMm, other.yMm + other.heightMm / 2, other.yMm + other.heightMm);
      }
    }

    let bestSnapX = null;
    for (const candidate of [minX, midX, maxX]) {
      for (const target of targetsX) {
        const diff = target - candidate;
        if (Math.abs(diff) <= thresholdMm && (bestSnapX === null || Math.abs(diff) < Math.abs(bestSnapX.diff))) {
          bestSnapX = { diff, target };
        }
      }
    }
    if (bestSnapX) {
      adjDx += bestSnapX.diff;
      guides.push({ axis: "x", posMm: roundMm(bestSnapX.target) });
    } else if (snapGridMm > 0) {
      const snappedMinX = Math.round(minX / snapGridMm) * snapGridMm;
      adjDx += snappedMinX - minX;
    }

    let bestSnapY = null;
    for (const candidate of [minY, midY, maxY]) {
      for (const target of targetsY) {
        const diff = target - candidate;
        if (Math.abs(diff) <= thresholdMm && (bestSnapY === null || Math.abs(diff) < Math.abs(bestSnapY.diff))) {
          bestSnapY = { diff, target };
        }
      }
    }
    if (bestSnapY) {
      adjDy += bestSnapY.diff;
      guides.push({ axis: "y", posMm: roundMm(bestSnapY.target) });
    } else if (snapGridMm > 0) {
      const snappedMinY = Math.round(minY / snapGridMm) * snapGridMm;
      adjDy += snappedMinY - minY;
    }
  }

  const layers = doc.layers.map((l) => {
    if (!idSet.has(l.id) || l.locked) return l;
    return { ...l, xMm: roundMm(l.xMm + adjDx), yMm: roundMm(l.yMm + adjDy) };
  });
  return { doc: touch(doc, layers), guides };
}

export function flipLayers(doc, ids, axis = "x") {
  const idSet = new Set(ids);
  if (idSet.size === 0) return doc;
  const key = axis === "y" ? "flipY" : "flipX";
  let changed = false;
  const layers = doc.layers.map((l) => {
    if (!idSet.has(l.id) || l.locked || l.type === "group") return l;
    changed = true;
    return { ...l, [key]: !l[key] };
  });
  return changed ? touch(doc, layers) : doc;
}

export function selectLayersInRect(doc, rectMm) {
  if (!rectMm) return [];
  const rx1 = Math.min(rectMm.x1, rectMm.x2);
  const rx2 = Math.max(rectMm.x1, rectMm.x2);
  const ry1 = Math.min(rectMm.y1, rectMm.y2);
  const ry2 = Math.max(rectMm.y1, rectMm.y2);
  if (rx2 - rx1 < 0.4 && ry2 - ry1 < 0.4) return [];
  return doc.layers
    .filter((l) => {
      if (l.type === "group" || l.visible === false || l.locked) return false;
      const lx1 = l.xMm;
      const lx2 = l.xMm + l.widthMm;
      const ly1 = l.yMm;
      const ly2 = l.yMm + l.heightMm;
      return lx1 <= rx2 && lx2 >= rx1 && ly1 <= ry2 && ly2 >= ry1;
    })
    .map((l) => l.id);
}

export function replaceTextAndLogosBatch(doc, { findText = "", replaceText = "", logoVariant = null } = {}) {
  let changed = false;
  const layers = doc.layers.map((l) => {
    if (l.locked) return l;
    if (
      findText &&
      (l.type === "text" || l.type === "variable") &&
      typeof l.text === "string" &&
      l.text.includes(findText)
    ) {
      changed = true;
      return { ...l, text: l.text.split(findText).join(replaceText) };
    }
    if (logoVariant && l.type === "logo" && l.variant !== logoVariant) {
      changed = true;
      return { ...l, variant: logoVariant };
    }
    return l;
  });
  return changed ? touch(doc, layers) : doc;
}
