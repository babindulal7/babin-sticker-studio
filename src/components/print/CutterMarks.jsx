import React from "react";
import { markCentres, originArms, MARK_RADIUS_MM, labelCutPath, labelRadiusMm } from "../../utils/cutterUtils.js";

// The cutter marks printed on a sheet: four crosshairs, the ORIGIN mark with its X and Y
// arms, and a 100 mm ruler that shows whether the page printed at full size.
// width and height are CSS lengths for the whole page (mm for printing, px for the preview).
// cutLines (preview only): the placed labels, drawn as the blade's path so white labels
// show their edge on screen. They are never printed.
export function CutterMarks({
  pageW,
  pageH,
  corner = "bottom-right",
  width,
  height,
  sheetNo = 1,
  sheetCount = 1,
  cutLines = null,
}) {
  const marks = markCentres(pageW, pageH);
  const arms = originArms(pageW, pageH, corner, 5);
  const o = arms.origin;
  const rulerX = (pageW - 100) / 2;
  const rulerY = pageH - 9;
  const ink = "#000000";
  // labels for the arms sit just past their ends
  const xLabel = {
    x: arms.xEnd.x + (corner.endsWith("right") ? 1.2 : -2.6),
    y: arms.xEnd.y + (corner.startsWith("bottom") ? 1 : 2.2),
  };
  const yLabel = { x: arms.yEnd.x + (corner.endsWith("right") ? -2.2 : 0.8), y: arms.yEnd.y - 1 };
  const originText = {
    x: corner.endsWith("right") ? o.x - 4.5 : o.x + 4.5,
    y: corner.startsWith("bottom") ? o.y + 5.6 : o.y - 4.2,
    anchor: corner.endsWith("right") ? "end" : "start",
  };

  return (
    <svg
      viewBox={`0 0 ${pageW} ${pageH}`}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        pointerEvents: "none",
        overflow: "visible",
      }}
      aria-hidden="true"
    >
      {Object.entries(marks).map(([key, m]) => (
        <g key={key} stroke={ink} fill="none">
          <circle cx={m.x} cy={m.y} r={MARK_RADIUS_MM} strokeWidth={0.25} />
          <path d={`M${m.x - 4},${m.y}H${m.x + 4}M${m.x},${m.y - 4}V${m.y + 4}`} strokeWidth={0.15} />
          <circle cx={m.x} cy={m.y} r={0.35} fill={ink} stroke="none" />
        </g>
      ))}
      {/* the X and Y arms show where the alignment test should cut */}
      <path
        d={`M${o.x},${o.y}L${arms.xEnd.x},${arms.xEnd.y}M${o.x},${o.y}L${arms.yEnd.x},${arms.yEnd.y}`}
        stroke={ink}
        strokeWidth={0.6}
      />
      <text x={xLabel.x} y={xLabel.y} fontSize={2.2} fontWeight={800} fill={ink} fontFamily="Arial, sans-serif">
        X
      </text>
      <text x={yLabel.x} y={yLabel.y} fontSize={2.2} fontWeight={800} fill={ink} fontFamily="Arial, sans-serif">
        Y
      </text>
      <text
        x={originText.x}
        y={originText.y}
        textAnchor={originText.anchor}
        fontSize={2.4}
        fontWeight={800}
        fill={ink}
        fontFamily="Arial, sans-serif"
      >
        ORIGIN
      </text>

      {cutLines &&
        cutLines.map((p, i) => {
          const pts = labelCutPath(p, labelRadiusMm(p.templateId, p.labelH), 0);
          return (
            <path
              key={`cut-${i}`}
              d={`M${pts.map((pt) => `${pt.x},${pt.y}`).join("L")}Z`}
              fill="none"
              stroke="#E5484D"
              strokeWidth={0.25}
              strokeDasharray="1 0.8"
            />
          );
        })}

      {/* 100 mm ruler: if it does not measure 100 mm, the page was scaled and will not cut true */}
      <g stroke={ink} strokeWidth={0.2}>
        <line x1={rulerX} y1={rulerY} x2={rulerX + 100} y2={rulerY} />
        {Array.from({ length: 11 }, (_, i) => (
          <line key={i} x1={rulerX + i * 10} y1={rulerY - (i % 5 === 0 ? 2 : 1.2)} x2={rulerX + i * 10} y2={rulerY} />
        ))}
      </g>
      <text x={rulerX} y={rulerY + 3} fontSize={2} fill={ink} fontFamily="Arial, sans-serif">
        0
      </text>
      <text x={rulerX + 100} y={rulerY + 3} fontSize={2} textAnchor="end" fill={ink} fontFamily="Arial, sans-serif">
        100 mm
      </text>
      <text x={pageW / 2} y={rulerY + 3} fontSize={1.9} textAnchor="middle" fill={ink} fontFamily="Arial, sans-serif">
        Print at 100% · this line must measure 100 mm · sheet {sheetNo} of {sheetCount}
      </text>
    </svg>
  );
}

export default CutterMarks;
