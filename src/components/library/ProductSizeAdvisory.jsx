import React from "react";
import { C, TEMPLATES } from "../../config/tokens.js";
import { productSizeRecommendation } from "../../utils/productSizeRecommendations.js";

export function ProductSizeAdvisory({ name }) {
  const recommendation = productSizeRecommendation(name);
  if (!recommendation) return null;
  return (
    <div
      data-testid="product-size-advisory"
      style={{ border: "1px solid " + C.border, borderRadius: 6, padding: 8, marginBottom: 8, fontSize: 12 }}
    >
      <strong>Product size reference</strong>
      {recommendation.status === "review" ? (
        <p style={{ margin: "4px 0", color: C.muted }}>
          Incomplete or conflicting reference. Measure the available surface and choose a size manually.
        </p>
      ) : (
        <>
          <p style={{ margin: "4px 0" }}>
            {recommendation.widthMm} × {recommendation.heightMm} mm (advisory)
          </p>
          <p style={{ margin: "4px 0", color: C.muted }}>
            {recommendation.templateId
              ? `Matching preset: ${TEMPLATES[recommendation.templateId].name}. `
              : "No exact matching preset. Do not substitute automatically. "}
            Check fit, stock and code readability before printing. Your selected sizes are unchanged.
          </p>
        </>
      )}
    </div>
  );
}
