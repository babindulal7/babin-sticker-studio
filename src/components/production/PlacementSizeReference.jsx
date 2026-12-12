import React from "react";
import { C } from "../../config/tokens.js";
import { assessReferenceFit, productSizeRecommendation } from "../../utils/productSizeRecommendations.js";

const messages = {
  review: "Reference is incomplete or conflicting. Measure the equipment and choose manually.",
  "no-preset": "No exact production preset. Consider a clear case surface or a separately verified label.",
  measure: "Measure the clear width and height before checking this reference.",
  blocked: "The current placement checks do not permit this candidate area.",
  "not-fit": "The referenced size exceeds the measured area. Choose another clear surface or a smaller verified label.",
  candidate:
    "Reference fits the entered dimensions. Confirm manufacturer clearance, adhesion and actual code scanning.",
};

export function PlacementSizeReference({ name, widthMm, heightMm, placementOk }) {
  const reference = productSizeRecommendation(name);
  const status = assessReferenceFit(reference, { widthMm, heightMm, placementOk });
  if (!status) return null;
  return (
    <div
      data-testid="placement-size-reference"
      style={{ border: "1px solid " + C.border, borderRadius: 6, padding: 10, marginBottom: 10 }}
    >
      <strong>Product size reference (advisory)</strong>
      {reference.status === "advisory" && (
        <p>
          {reference.widthMm} × {reference.heightMm} mm
        </p>
      )}
      <p>{messages[status]}</p>
      <p style={{ color: C.muted, fontSize: 12 }}>This does not approve placement or record a physical application.</p>
    </div>
  );
}
