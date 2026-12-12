import React, { useRef, useState } from "react";
import { C } from "../../config/tokens.js";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { previewLabelCatalog, MAX_CATALOG_BYTES } from "../../utils/labelCatalogPreview.js";

const TYPES = {
  equipment: "Equipment",
  kit: "Kit / case",
  accessory: "Child accessory",
  rack: "Rack / shelf",
  warehouse: "Warehouse",
};
export function LabelCatalogPreview() {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState("all");
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const visible = rows.filter((row) => type === "all" || row.type === type);
  const current = visible.find((row) => row.id === selected) || visible[0];
  const read = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const request = ++generation.current;
    setRows([]);
    setLoaded(false);
    setSelected("");
    setType("all");
    setError("");
    setBusy(true);
    try {
      if (!file.name.toLowerCase().endsWith(".json") || file.size > MAX_CATALOG_BYTES)
        throw new Error("Choose a catalog JSON file up to 5 MB.");
      const result = previewLabelCatalog(await file.text());
      if (request === generation.current) {
        setRows(result);
        setLoaded(true);
      }
    } catch (err) {
      if (request === generation.current) setError(err.message || "Catalog could not be read.");
    } finally {
      if (request === generation.current) setBusy(false);
    }
  };
  return (
    <details
      data-testid="label-catalog-preview"
      style={{
        border: "1px solid " + C.border,
        borderRadius: 8,
        padding: 16,
        marginBottom: 20,
        background: C.card,
        color: C.white,
      }}
    >
      <summary style={{ fontWeight: 700, cursor: "pointer", minHeight: 44, lineHeight: "44px" }}>
        Equipment & location label preview
      </summary>
      <p style={{ color: C.muted, fontSize: 12 }}>
        Read-only layout and relationship review. No labels are added to inventory or the print queue. Location codes
        are proposals only.
      </p>
      <label style={{ display: "block", margin: "12px 0" }}>
        Choose label catalog JSON
        <input
          data-testid="label-catalog-input"
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={read}
          style={{ display: "block", maxWidth: "100%", marginTop: 8 }}
        />
      </label>
      {busy && <p role="status">Reading catalog…</p>}
      {error && <p role="alert">{error}</p>}
      {loaded && (
        <>
          <p role="status">
            {rows.length > 0 ? `${rows.length} catalog labels · preview only` : "Catalog loaded with 0 labels."}
          </p>
          {rows.length > 0 && (
            <>
              <label style={{ display: "block" }}>
                Label type
                <select
                  value={type}
                  onChange={(event) => {
                    setType(event.target.value);
                    setSelected("");
                  }}
                  style={{ display: "block", width: "100%", minHeight: 44, margin: "6px 0 12px" }}
                >
                  <option value="all">All types</option>
                  {Object.entries(TYPES).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name} ({rows.filter((row) => row.type === id).length})
                    </option>
                  ))}
                </select>
              </label>
              {visible.length === 0 ? (
                <p style={{ color: C.muted, fontSize: 13 }}>No labels of this type.</p>
              ) : (
                <>
                  <label style={{ display: "block" }}>
                    Choose label
                    <select
                      value={current.id}
                      onChange={(event) => setSelected(event.target.value)}
                      style={{ display: "block", width: "100%", minHeight: 44, margin: "6px 0 12px" }}
                    >
                      {visible.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name} — {row.code}
                        </option>
                      ))}
                    </select>
                  </label>
                  <section
                    aria-label="Selected label details"
                    style={{ borderTop: "1px solid " + C.border, paddingTop: 12 }}
                  >
                    <p style={{ fontWeight: 700 }}>
                      {TYPES[current.type]} · {current.sizeMm.width} × {current.sizeMm.height} mm
                    </p>
                    <div
                      data-testid="catalog-label-layout"
                      style={{
                        background: "#fff",
                        color: "#111",
                        border: "1px solid #888",
                        padding: 10,
                        width: "100%",
                        maxWidth: Math.max(200, current.sizeMm.width * 3.5),
                        minHeight: Math.max(76, current.sizeMm.height * 3.5),
                        boxSizing: "border-box",
                        overflowWrap: "anywhere",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <small style={{ fontWeight: 700 }}>BABIN RENTALS · PREVIEW ONLY</small>
                      <strong>{current.name}</strong>
                      <span>{current.code}</span>
                      <small>
                        {current.codeKind === "proposed-location-code"
                          ? "Location code rendering disabled"
                          : "Existing asset artwork preview — not a print instruction"}
                      </small>
                      <div style={{ overflowX: "auto", maxWidth: "100%", padding: "4px 0" }}>
                        <StickerRender
                          templateId={current.templateId}
                          item={{ sku: current.code, name: current.name, category: current.category }}
                          scale={Math.min(3, 210 / current.sizeMm.width)}
                          theme="light"
                          codeType={current.codeKind === "proposed-location-code" ? "none" : "qr"}
                          showPhone={false}
                          settings={{ codeOnSmallLabels: true, showPhone: false }}
                        />
                      </div>
                    </div>
                    <p>
                      {current.codeKind === "proposed-location-code"
                        ? "Proposed location identifier — not approved for printing"
                        : "Existing asset tag — unchanged"}
                    </p>
                    <p>
                      <strong>Parent:</strong> {current.parent ? current.parent.name : "None"}
                    </p>
                    <p>
                      <strong>Direct contents / children:</strong> {current.children.length}
                    </p>
                    {current.children.length > 0 && (
                      <ul>
                        {current.children.map((child) => (
                          <li key={child.id}>
                            {child.name} ({TYPES[child.type]})
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setRows([]);
              setLoaded(false);
              setSelected("");
              setType("all");
            }}
            style={{ minHeight: 44, marginTop: 12 }}
          >
            Clear preview
          </button>
        </>
      )}
    </details>
  );
}
