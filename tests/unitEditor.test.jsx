// The unit serial editor: one serial box per unit, and the older unassigned serial shown for review.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UnitEditor } from "../src/components/library/UnitEditor.jsx";

const item = {
  id: "cam",
  sku: "CAM-FX3-01",
  name: "Sony FX3 Cinema Line Camera Kit",
  category: "Camera",
  quantity: 3,
  serial_number: "SN-OLD",
  units: [{ id: "u1" }, { id: "u2", serial: "A2" }, { id: "u3" }],
  unitsVersion: 1,
};

describe("UnitEditor", () => {
  it("shows one serial box per unit with its unit SKU", () => {
    const html = renderToStaticMarkup(<UnitEditor item={item} onClose={() => {}} onSave={() => {}} />);
    for (const n of [1, 2, 3]) {
      expect(html).toContain(`aria-label="Serial number for unit ${n}"`);
    }
    expect(html).toContain("CAM-FX3-01");
    expect(html).toContain("CAM-FX3-02");
    expect(html).toContain('value="A2"');
  });

  it("flags the older serial that no unit holds yet, with a way to clear it", () => {
    const html = renderToStaticMarkup(<UnitEditor item={item} onClose={() => {}} onSave={() => {}} />);
    expect(html).toContain("SN-OLD");
    expect(html).toContain("Clear it");
  });

  it("does not show the older serial banner for a single unit", () => {
    const html = renderToStaticMarkup(
      <UnitEditor item={{ ...item, quantity: 1, units: [{ id: "u1" }] }} onClose={() => {}} onSave={() => {}} />
    );
    expect(html).not.toContain("Clear it");
  });
});
