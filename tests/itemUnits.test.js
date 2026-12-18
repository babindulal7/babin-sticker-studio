import { describe, it, expect } from "vitest";
import {
  unitSkuFor,
  serialSummary,
  unitFieldsFor,
  unitFieldsForCount,
  serialsFromPaste,
  skuChangeError,
  normalizeItemUnits,
  createUnitCodeRegistry,
  UNITS_VERSION,
  serialUnchanged,
} from "../src/utils/itemUnits.js";

const cam = (extra = {}) => ({
  id: "cam",
  sku: "CAM-FX3-01",
  name: "Sony FX3",
  category: "Camera",
  quantity: 1,
  ...extra,
});

describe("serial comparison", () => {
  it("treats a missing serial and an empty serial as the same, and other changes as changes", () => {
    expect(serialUnchanged(undefined, "")).toBe(true);
    expect(serialUnchanged(null, "")).toBe(true);
    expect(serialUnchanged("", undefined)).toBe(true);
    expect(serialUnchanged("A1", "")).toBe(false);
    expect(serialUnchanged("A1", "A1")).toBe(true);
    expect(serialUnchanged("A1", "a1")).toBe(false);
  });
});

describe("unit SKUs", () => {
  it("uses the item SKU for one unit", () => {
    expect(unitSkuFor(cam(), 1)).toBe("CAM-FX3-01");
  });

  it("numbers several units the way the printed labels do", () => {
    const item = cam({ quantity: 3 });
    expect([1, 2, 3].map((n) => unitSkuFor(item, n))).toEqual(["CAM-FX3-01", "CAM-FX3-02", "CAM-FX3-03"]);
  });
});

describe("normalizeItemUnits (migration)", () => {
  it("keeps a single item's serial in place and adds a unit id", () => {
    const item = cam({ serial_number: "SN-0042" });
    const next = normalizeItemUnits(item);
    expect(next.serial_number).toBe("SN-0042");
    expect(next.units).toHaveLength(1);
    expect(next.units[0].id).toBeTruthy();
    expect(next.unitsVersion).toBe(UNITS_VERSION);
  });

  it("is idempotent", () => {
    const once = normalizeItemUnits(cam({ quantity: 3, serial_number: "SN-LEGACY" }));
    expect(normalizeItemUnits(once)).toEqual(once);
  });

  it("does not give a multi-unit item's older serial to every unit", () => {
    const next = normalizeItemUnits(cam({ quantity: 3, serial_number: "SN-LEGACY" }));
    expect(next.serial_number).toBe("SN-LEGACY");
    expect(next.units.every((unit) => !unit.serial)).toBe(true);
  });

  it("leaves Rental OS units as they are", () => {
    const os = cam({ id: "os-unit:cam-1", quantity: 2, osUnitId: "cam-1" });
    expect(normalizeItemUnits(os)).toBe(os);
  });

  it("returns an item unchanged when its stored serials cannot be normalised", () => {
    const broken = cam({
      quantity: 2,
      units: [
        { id: "a", serial: "SN-1" },
        { id: "b", serial: "sn-1" },
      ],
    });
    expect(normalizeItemUnits(broken)).toBe(broken);
  });
});

describe("serial rules", () => {
  it("keeps leading zeros and exact serial strings", () => {
    const fields = unitFieldsFor(cam({ quantity: 2 }), [
      { id: "a", serial: "00123" },
      { id: "b", serial: "  0045 " },
    ]);
    expect(fields.units[0].serial).toBe("00123");
    expect(fields.units[1].serial).toBe("0045");
  });

  it("refuses a serial used on two units, ignoring case", () => {
    expect(() =>
      unitFieldsFor(cam({ quantity: 2 }), [
        { id: "a", serial: "ABC" },
        { id: "b", serial: "abc" },
      ])
    ).toThrow(/is on unit 1 and unit 2/);
  });

  it("refuses an over-long serial and control characters", () => {
    expect(() => unitFieldsFor(cam(), [{ id: "a", serial: "x".repeat(61) }])).toThrow(/at most 60/);
    expect(() => unitFieldsFor(cam(), [{ id: "a", serial: "A\tB" }])).toThrow(/control characters/);
  });

  it("allows blank serials for equipment without serials", () => {
    const fields = unitFieldsFor(cam({ quantity: 2 }), [
      { id: "a", serial: "" },
      { id: "b", serial: "" },
    ]);
    expect(fields.serial_number).toBe("");
  });
});

describe("quantity changes", () => {
  it("raising 3 to 5 adds blank units and keeps the filled ones", () => {
    const item = {
      ...cam({ quantity: 3 }),
      units: [
        { id: "u1", serial: "A1" },
        { id: "u2", serial: "A2" },
        { id: "u3", serial: "A3" },
      ],
      unitsVersion: 1,
    };
    const fields = unitFieldsForCount(item, 5);
    expect(fields.quantity).toBe(5);
    expect(fields.units.slice(0, 3).map((u) => u.serial)).toEqual(["A1", "A2", "A3"]);
    expect(fields.units.slice(3).map((u) => u.serial)).toEqual(["", ""]);
    expect(fields.units[0].id).toBe("u1");
  });

  it("refuses to lower the quantity while a dropped unit holds a serial", () => {
    const item = {
      ...cam({ quantity: 3 }),
      units: [
        { id: "u1", serial: "A1" },
        { id: "u2", serial: "" },
        { id: "u3", serial: "A3" },
      ],
    };
    expect(() => unitFieldsForCount(item, 2)).toThrow(/Clear the serial on unit 3/);
  });

  it("lowers the quantity once the dropped units are blank", () => {
    const item = {
      ...cam({ quantity: 3 }),
      units: [
        { id: "u1", serial: "A1" },
        { id: "u2", serial: "A2" },
        { id: "u3", serial: "" },
      ],
    };
    const fields = unitFieldsForCount(item, 2);
    expect(fields.quantity).toBe(2);
    expect(fields.units.map((u) => u.serial)).toEqual(["A1", "A2"]);
  });

  it("moves the serial of a one-unit item onto unit 1 when the quantity rises", () => {
    const fields = unitFieldsForCount(cam({ serial_number: "SN-9" }), 3);
    expect(fields.units[0].serial).toBe("SN-9");
    expect(fields.serial_number).toBe("");
  });

  it("returns a serial to the item when lowering back to one unit", () => {
    const item = {
      ...cam({ quantity: 2 }),
      units: [
        { id: "u1", serial: "A1" },
        { id: "u2", serial: "" },
      ],
    };
    const fields = unitFieldsForCount(item, 1);
    expect(fields.serial_number).toBe("A1");
  });

  it("keeps an older unassigned serial when more units are added", () => {
    const item = { ...cam({ quantity: 2 }), serial_number: "SN-OLD", units: [{ id: "u1" }, { id: "u2" }] };
    const fields = unitFieldsForCount(item, 4);
    expect(fields.serial_number).toBe("SN-OLD");
  });

  it("refuses a quantity outside 1 to 500", () => {
    expect(() => unitFieldsForCount(cam(), 0)).toThrow(/whole quantity/);
    expect(() => unitFieldsForCount(cam(), 501)).toThrow(/whole quantity/);
  });

  it("lowers a stored quantity of any size to 2 without building its units", () => {
    const item = { ...cam({ quantity: "99999999999" }), units: [{ id: "u1" }, { id: "u2" }] };
    const fields = unitFieldsForCount(item, 2);
    expect(fields.quantity).toBe(2);
    expect(fields.units.map((unit) => unit.id)).toEqual(["u1", "u2"]);
  });

  it("still refuses to lower a stored quantity of any size while a dropped unit holds a serial", () => {
    const item = { ...cam({ quantity: "99999999999" }), units: [{ id: "u1" }, { id: "u2", serial: "SN-2" }] };
    expect(() => unitFieldsForCount(item, 1)).toThrow(/Clear the serial on unit 2/);
  });
});

describe("unit code registry", () => {
  it("takes every unit code of an item with several units, and no other number", () => {
    const registry = createUnitCodeRegistry([cam({ quantity: 3 })]);
    expect(["CAM-FX3-01", "CAM-FX3-02", "CAM-FX3-03"].every((sku) => registry.has(sku))).toBe(true);
    expect(registry.has("cam-fx3-02")).toBe(true);
    expect(registry.has("CAM-FX3-04")).toBe(false);
  });

  it("takes only the SKU of an item with one unit", () => {
    const registry = createUnitCodeRegistry([cam({ quantity: 1 })]);
    expect(registry.has("CAM-FX3-01")).toBe(true);
    expect(registry.has("CAM-FX3-02")).toBe(false);
  });

  it("finds a code by its number, so a stored quantity of any size costs nothing", () => {
    const registry = createUnitCodeRegistry([cam({ quantity: "99999999999" })]);
    expect(registry.has("CAM-FX3-1234567")).toBe(true);
    expect(registry.has("CAM-FX3-99999999999")).toBe(true);
    expect(registry.has("CAM-FX3-100000000000")).toBe(false);
  });

  it("keeps the code of a unit past the quantity that still holds a serial", () => {
    const registry = createUnitCodeRegistry([
      cam({ quantity: 2, units: [{ id: "u1" }, { id: "u2" }, { id: "u3", serial: "SN-3" }] }),
    ]);
    expect(registry.has("CAM-FX3-03")).toBe(true);
    expect(registry.has("CAM-FX3-04")).toBe(false);
  });

  it("takes the codes of an item added later", () => {
    const registry = createUnitCodeRegistry();
    registry.addItem({ sku: "CAM-FX3-04", quantity: "2" });
    expect(registry.has("CAM-FX3-05")).toBe(true);
    expect(registry.has("CAM-FX3-06")).toBe(false);
  });

  it("numbers the codes from the item's own SKU, and from 01 when the SKU has no number", () => {
    const numbered = createUnitCodeRegistry([cam({ sku: "CAM-FX3-05", quantity: 2 })]);
    expect(numbered.has("CAM-FX3-06")).toBe(true);
    expect(numbered.has("CAM-FX3-04")).toBe(false);
    expect(numbered.has("CAM-FX3-07")).toBe(false);
    const plain = createUnitCodeRegistry([cam({ sku: "CAM-FX3", quantity: 2 })]);
    expect(plain.has("CAM-FX3")).toBe(true);
    expect(plain.has("CAM-FX3-02")).toBe(true);
    expect(plain.has("CAM-FX3-03")).toBe(false);
  });
});

describe("serial summary", () => {
  it("counts filled units against the quantity", () => {
    const item = {
      ...cam({ quantity: 3 }),
      units: [
        { id: "u1", serial: "A1" },
        { id: "u2", serial: "" },
        { id: "u3", serial: "A3" },
      ],
    };
    expect(serialSummary(item)).toEqual({ filled: 2, total: 3, unassigned: "" });
  });

  it("reports an older serial that no unit has taken", () => {
    const item = { ...cam({ quantity: 2 }), serial_number: "SN-OLD", units: [{ id: "u1" }, { id: "u2" }] };
    expect(serialSummary(item).unassigned).toBe("SN-OLD");
  });
});

describe("serials from paste", () => {
  const rows = [
    { id: "a", serial: "" },
    { id: "b", serial: "" },
    { id: "c", serial: "" },
  ];

  it("puts one serial per line on the units in order, keeping leading zeros", () => {
    const next = serialsFromPaste(rows, "007\r\n008\n");
    expect(next.map((r) => r.serial)).toEqual(["007", "008", ""]);
  });

  it("refuses more lines than units", () => {
    expect(() => serialsFromPaste(rows, "1\n2\n3\n4")).toThrow(/4 serials pasted for 3 units/);
  });
});

describe("SKU changes", () => {
  const others = [
    cam({ id: "lens", sku: "LNS-SIG-2470", name: "Sigma" }),
    cam({ id: "rig", sku: "CAM-RIG", name: "Rig", quantity: 2 }),
  ];

  it("accepts a free SKU", () => {
    expect(skuChangeError(others, cam(), "CAM-FX3-02")).toBeNull();
  });

  it("refuses a SKU another item uses, ignoring case and spacing", () => {
    expect(skuChangeError(others, cam(), "  lns-sig-2470 ")).toMatch(/already used by Sigma/);
  });

  it("refuses a SKU that would collide with another item's unit SKU", () => {
    expect(skuChangeError(others, cam({ quantity: 2 }), "CAM-RIG")).toMatch(/already used/);
    // Rig has two units, so CAM-RIG-01 and CAM-RIG-02 are taken; CAM-NEW is free.
    expect(skuChangeError(others, cam({ quantity: 2 }), "CAM-RIG-01")).toMatch(/already used by Rig/);
    expect(skuChangeError(others, cam({ quantity: 2 }), "CAM-NEW")).toBeNull();
  });

  it("refuses a blank SKU", () => {
    expect(skuChangeError(others, cam(), "   ")).toMatch(/Enter a SKU/);
  });

  it("refuses while the item has queued labels", () => {
    const queue = [{ item: { id: "cam", sku: "CAM-FX3-01" } }];
    expect(skuChangeError(others, cam(), "CAM-FX3-09", queue)).toMatch(/queued labels/);
  });
});
