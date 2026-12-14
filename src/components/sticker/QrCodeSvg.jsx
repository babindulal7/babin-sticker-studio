import React, { useMemo } from "react";
import QRCode from "qrcode";

export function QrCodeSvg({
  value,
  size = 40,
  fgColor = "#000000",
  bgColor = "transparent",
  margin = 0,
  errorCorrectionLevel = "M",
  boxBg = null,
  boxPadding = 2,
  borderRadius = 3,
  boxBorder = null,
  title = "Scan QR",
}) {
  const ecLevel = ["L", "M", "Q", "H"].includes(errorCorrectionLevel) ? errorCorrectionLevel : "M";
  const qrData = useMemo(() => {
    if (!value) return null;
    try {
      const qr = QRCode.create(String(value), { errorCorrectionLevel: ecLevel });
      const modCount = qr.modules.size;
      const total = modCount + margin * 2;
      const paths = [];
      for (let r = 0; r < modCount; r++) {
        for (let c = 0; c < modCount; c++) {
          if (qr.modules.get(r, c)) {
            paths.push(`M${c + margin},${r + margin}h1v1h-1z`);
          }
        }
      }
      return { total, pathString: paths.join(" ") };
    } catch (err) {
      console.warn("QR code generation error:", err);
      return null;
    }
  }, [value, margin, ecLevel]);

  if (!qrData) return null;

  const svgContent = (
    // The inline styles stay: the print path copies this markup out of the DOM, where the app CSS does not apply.
    <svg
      viewBox={`0 0 ${qrData.total} ${qrData.total}`}
      style={{
        width: "100%",
        height: "100%",
        display: "block",
        shapeRendering: "crispEdges",
      }}
      role="img"
      aria-label={title}
    >
      {bgColor !== "transparent" && <rect width={qrData.total} height={qrData.total} fill={bgColor} />}
      <path d={qrData.pathString} fill={fgColor} />
    </svg>
  );

  if (boxBg) {
    return (
      <div
        style={{
          width: size,
          height: size,
          backgroundColor: boxBg,
          padding: boxPadding,
          borderRadius,
          border: boxBorder ?? "none",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          overflow: "hidden",
        }}
      >
        {svgContent}
      </div>
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      {svgContent}
    </div>
  );
}

export default QrCodeSvg;
