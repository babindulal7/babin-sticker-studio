// The width / height of a custom logo is read from its file header, so the category word's room matches the logo
// that is drawn. Built from small headers here rather than real image files.
import { describe, it, expect } from "vitest";
import { dataUrlImageAspect } from "../src/utils/imageAspect.js";

function pngDataUrl(width, height) {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

function jpegDataUrl(width, height) {
  // SOI, then a start-of-frame segment: length 8 (precision, height, width, one component).
  const bytes = Buffer.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
  ]);
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

describe("dataUrlImageAspect", () => {
  it("reads a PNG's width and height from its header", () => {
    expect(dataUrlImageAspect(pngDataUrl(2000, 100))).toBeCloseTo(20, 9);
    expect(dataUrlImageAspect(pngDataUrl(600, 393))).toBeCloseTo(600 / 393, 9);
  });

  it("reads a JPEG's size from its start-of-frame segment", () => {
    expect(dataUrlImageAspect(jpegDataUrl(400, 100))).toBeCloseTo(4, 9);
  });

  it("reads an SVG from its viewBox, or from its width and height", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 100"></svg>`;
    expect(dataUrlImageAspect(`data:image/svg+xml,${encodeURIComponent(svg)}`)).toBeCloseTo(20, 9);
    const sized = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150"></svg>`;
    expect(dataUrlImageAspect(`data:image/svg+xml;base64,${Buffer.from(sized).toString("base64")}`)).toBeCloseTo(2, 9);
  });

  it("reads an SVG whose data URL carries ;utf8 or ;charset parameters before the comma", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 100"></svg>`;
    expect(dataUrlImageAspect(`data:image/svg+xml;utf8,${svg}`)).toBeCloseTo(20, 9);
    expect(dataUrlImageAspect(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)).toBeCloseTo(20, 9);
  });

  it("returns null when the size cannot be read, so the caller keeps the built-in proportions", () => {
    expect(dataUrlImageAspect(undefined)).toBeNull();
    expect(dataUrlImageAspect("not a data url")).toBeNull();
    expect(dataUrlImageAspect("data:image/gif;base64,R0lGOD")).toBeNull();
    expect(dataUrlImageAspect("data:image/png;base64,AAAA")).toBeNull();
  });
});
