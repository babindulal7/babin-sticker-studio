// Center X / Center Y must centre a layer on the label itself. Each template maps the designer's master frame in its own
// way, so the centred master position is measured through that template's mapping, not assumed from the master centre.
// A smart preset moves layers but keeps each layer's own text, size and alignment.
import { describe, it, expect } from "vitest";
import {
  ARTWORK_TEMPLATES,
  artworkGeometry,
  artworkTemplateSupported,
  centredMasterPosition,
  mergePresetGeometry,
} from "../src/utils/layoutArtwork.js";
import { DEFAULT_LAYOUT_DRAFT, validateLayoutDraft } from "../src/utils/layoutDraft.js";

const TOLERANCE_MM = 0.05;

// The default layout is dense, so centring most layers on some templates would overlap another layer and be refused.
// This sparse layout keeps the other layers in a bottom row, so every layer can be centred and its mapping measured.
let slot = 0;
const SPARSE = DEFAULT_LAYOUT_DRAFT.map((l) => {
  if (l.id === "code") return l;
  const x = 2.5 + slot * 9.5;
  slot += 1;
  return { ...l, x, y: 23, w: 8, h: 4 };
});

describe("centring a layer on the label under each template's mapping", () => {
  for (const templateId of ARTWORK_TEMPLATES.filter((id) => artworkTemplateSupported(id))) {
    it(`centres every non-QR layer on ${templateId} on each axis the Designer accepts`, () => {
      let checked = 0;
      for (const layer of SPARSE.filter((l) => l.id !== "code")) {
        for (const axis of ["x", "y"]) {
          const position = centredMasterPosition(SPARSE, templateId, layer.id, axis);
          expect(position, `${templateId} ${layer.id} ${axis}`).not.toBeNull();
          const moved = SPARSE.map((l) => (l.id === layer.id ? { ...l, [axis]: position } : l));
          // A centred position the validator refuses (overlap, or outside the master frame) is never saved: the Designer
          // says "Cannot center layer without overlapping." Only accepted moves have a centre to measure.
          if (!validateLayoutDraft(moved)) continue;
          checked += 1;
          const geometry = artworkGeometry(moved, templateId);
          const mapped = geometry.layers.find((l) => l.id === layer.id);
          const horizontal = axis === "x";
          const wanted = horizontal ? (templateId === "tc" ? geometry.w / 4 : geometry.w / 2) : geometry.h / 2;
          const actual = horizontal ? mapped.x + mapped.w / 2 : mapped.y + mapped.h / 2;
          expect(Math.abs(actual - wanted), `${templateId} ${layer.id} ${axis}`).toBeLessThan(TOLERANCE_MM);
        }
      }
      expect(checked, `${templateId} has at least one accepted centring`).toBeGreaterThan(0);
    });
  }
});

describe("smart presets", () => {
  it("move a layer but keep its own text, size and alignment", () => {
    const current = [
      { id: "name", x: 5, y: 5, w: 20, h: 5, locked: false, text: "Custom", fontMm: 3.2, align: "right" },
    ];
    const preset = [{ id: "name", x: 10, y: 8, w: 30, h: 6, locked: false }];
    const [merged] = mergePresetGeometry(current, preset);
    expect(merged).toMatchObject({ id: "name", x: 10, y: 8, w: 30, h: 6, text: "Custom", fontMm: 3.2, align: "right" });
  });
});
