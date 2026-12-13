import React, { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import { BARCODE_QUIET_MODULES, barcodeValue } from "../../utils/codeGeometry.js";

export { barcodeValue };

/**
 * JsBarcode options for a label barcode. The SVG keeps a blank quiet zone of 10 bars at each end, so
 * it scales with the bars when the barcode is shrunk to fit its label. Top and bottom stay tight.
 */
export function barcodeOptions({ width = 1.2, height = 24, lineColor = "#000000", displayValue = false } = {}) {
  return {
    format: "CODE128",
    width,
    height,
    displayValue,
    margin: 0,
    marginLeft: BARCODE_QUIET_MODULES * width,
    marginRight: BARCODE_QUIET_MODULES * width,
    background: "transparent",
    lineColor,
  };
}

export function BarcodeSvg({
  value,
  width = 1.2,
  height = 24,
  lineColor = "#000000",
  boxBg = null,
  boxPadding = 3,
  borderRadius = 3,
  displayValue = false,
}) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, barcodeValue(value), barcodeOptions({ width, height, lineColor, displayValue }));
    } catch (err) {
      console.warn("Barcode rendering error:", err);
    }
  }, [value, width, height, lineColor, displayValue]);

  // The inline styles stay: the print path copies this markup out of the DOM, where the app CSS does not apply.
  const barcodeElement = (
    <svg
      ref={svgRef}
      role="img"
      aria-label={`Barcode for ${String(value ?? "")}`}
      style={{
        display: "block",
        maxWidth: "100%",
        height: "auto",
        shapeRendering: "crispEdges",
      }}
    />
  );

  if (boxBg) {
    return (
      <div
        style={{
          backgroundColor: boxBg,
          padding: boxPadding,
          borderRadius,
          display: "inline-flex",
          maxWidth: "100%",
          boxSizing: "border-box",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          overflow: "hidden",
        }}
      >
        {barcodeElement}
      </div>
    );
  }

  return barcodeElement;
}

export default BarcodeSvg;
