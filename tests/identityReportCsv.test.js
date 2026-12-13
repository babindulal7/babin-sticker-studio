import { describe, it, expect } from "vitest";
import { identityReportCsv } from "../src/utils/assetIdentity.js";

describe("identityReportCsv", () => {
  it("writes a header and one quoted row per problem", () => {
    const csv = identityReportCsv({
      clashes: [{ sku: "CAM-1", items: [{ name: "Camera" }, { name: "Kit" }] }],
      collisions: [],
      duplicates: [],
      newCodes: [],
    });
    expect(csv.split("\r\n")).toEqual(['"problem","sku","detail"', '"library clash","CAM-1","Camera / Kit"']);
  });

  it("stops item names and codes that a spreadsheet would run as a formula", () => {
    const csv = identityReportCsv({
      clashes: [{ sku: "CAM-1", items: [{ name: '=HYPERLINK("https://example.test")' }, { name: "Kit" }] }],
      collisions: [],
      duplicates: [],
      newCodes: ["+NEW"],
    });
    const lines = csv.split("\r\n");
    expect(lines[1]).toBe('"library clash","CAM-1","\'=HYPERLINK(""https://example.test"") / Kit"');
    expect(lines[2]).toBe('"new code","\'+NEW","not in library"');
    expect(csv).not.toMatch(/(^|,)"[=+\-@]/m);
  });

  it("names each column of the header once, so a spreadsheet reads it without ambiguity", () => {
    const csv = identityReportCsv({
      clashes: [],
      collisions: [{ sku: "CAM-1", item: "Camera", owner: "Kit" }],
      duplicates: [{ sku: "CAM-1", count: 2, size: "70 x 30 mm" }],
      newCodes: ["NEW-1"],
    });
    const header = csv.split("\r\n")[0].split(",");
    expect(new Set(header).size).toBe(header.length);
    expect(header).toEqual(['"problem"', '"sku"', '"detail"']);
  });
});
