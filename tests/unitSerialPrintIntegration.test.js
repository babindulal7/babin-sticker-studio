import { describe, expect, it } from "vitest";
import { unitItem } from "../src/config/tokens.js";

describe("unit serial printing", () => {
  const item = {
    sku: "CAM-FX3",
    quantity: 3,
    serial_number: "legacy",
    units: [
      { id: "a", serial: "001" },
      { id: "b", serial: "002" },
      { id: "c", serial: "" },
    ],
  };

  it("associates serials by canonical unit SKU even for a single reprint", () => {
    expect(unitItem(item, "CAM-FX3-02", false).serial_number).toBe("002");
    expect(unitItem(item, "CAM-FX3-01", true).serial_number).toBe("001");
    expect(unitItem(item, "CAM-FX3-03", true).serial_number).toBeUndefined();
  });

  it("never copies an unassigned legacy serial onto an unknown unit", () => {
    expect(unitItem(item, "CAM-FX3-99", true).serial_number).toBeUndefined();
    expect(unitItem(item, "CAM-FX3", false).serial_number).toBeUndefined();
  });
});
