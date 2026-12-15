import React, { useEffect, useState } from "react";

const DENSITIES = ["compact", "standard", "comfortable"];

export function normalizeRowDensity(value) {
  return DENSITIES.includes(value) ? value : "standard";
}

/** Per-workspace display preference only. Never modifies queue, history or inventory. */
export function useRowDensity(workspace) {
  const key = `bsa.ui.row-density.${workspace}.v1`;
  const [density, setDensity] = useState(() => {
    try {
      return normalizeRowDensity(window.localStorage.getItem(key));
    } catch {
      return "standard";
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(key, density);
    } catch {
      // The preference is optional.
    }
  }, [key, density]);
  return [density, setDensity];
}

export function RowDensityControl({ workspace, density, onChange }) {
  return (
    <label className="ui-row-density">
      <span>Row density</span>
      <select
        className="lib-density-select"
        aria-label={`${workspace} row density`}
        value={density}
        onChange={(event) => onChange(normalizeRowDensity(event.target.value))}
      >
        <option value="compact">Compact</option>
        <option value="standard">Standard</option>
        <option value="comfortable">Comfortable</option>
      </select>
    </label>
  );
}
