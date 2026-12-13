import React, { useRef, useState } from "react";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { previewLabelCatalog, MAX_CATALOG_BYTES } from "../../utils/labelCatalogPreview.js";
import { Button } from "../common/Button.jsx";
import { Field } from "../common/Field.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";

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
  const clear = () => {
    setRows([]);
    setLoaded(false);
    setSelected("");
    setType("all");
  };
  return (
    <details data-testid="label-catalog-preview" className="ui-card imp-source">
      <summary className="imp-catalog-summary">
        <span>Equipment & location label preview</span>
      </summary>
      <div className="imp-source-body">
        <p className="imp-source-lede">
          Read-only layout and relationship review. No labels are added to inventory or the print queue. Location codes
          are proposals only.
        </p>
        <div className="imp-row">
          <label className="ui-btn ui-btn-secondary imp-file" data-busy={busy ? "true" : undefined}>
            Choose label catalog JSON
            <input
              data-testid="label-catalog-input"
              className="sr-only"
              type="file"
              accept=".json,application/json"
              onChange={read}
            />
          </label>
        </div>
        {busy && (
          <p className="ui-help" role="status">
            Reading catalog…
          </p>
        )}
        {error && <InlineAlert>{error}</InlineAlert>}
        {loaded && (
          <>
            <p className="imp-line imp-line--strong" role="status">
              {rows.length > 0 ? `${rows.length} catalog labels · preview only` : "Catalog loaded with 0 labels."}
            </p>
            {rows.length > 0 && (
              <>
                <Field label="Label type" id="catalog-label-type">
                  <select
                    className="ui-select"
                    value={type}
                    onChange={(event) => {
                      setType(event.target.value);
                      setSelected("");
                    }}
                  >
                    <option value="all">All types</option>
                    {Object.entries(TYPES).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name} ({rows.filter((row) => row.type === id).length})
                      </option>
                    ))}
                  </select>
                </Field>
                {visible.length === 0 ? (
                  <p className="imp-line">No labels of this type.</p>
                ) : (
                  <>
                    <Field label="Choose label" id="catalog-label-choice">
                      <select
                        className="ui-select"
                        value={current.id}
                        onChange={(event) => setSelected(event.target.value)}
                      >
                        {visible.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name} — {row.code}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <section aria-label="Selected label details" className="imp-detail">
                      <p className="imp-line imp-line--strong">
                        {TYPES[current.type]} · {current.sizeMm.width} × {current.sizeMm.height} mm
                      </p>
                      <div
                        data-testid="catalog-label-layout"
                        className="imp-paper"
                        style={{
                          maxWidth: Math.max(200, current.sizeMm.width * 3.5),
                          minHeight: Math.max(76, current.sizeMm.height * 3.5),
                        }}
                      >
                        <small className="imp-micro">BABIN RENTALS · PREVIEW ONLY</small>
                        <strong>{current.name}</strong>
                        <span>{current.code}</span>
                        <small>
                          {current.codeKind === "proposed-location-code"
                            ? "Location code rendering disabled"
                            : "Existing asset artwork preview — not a print instruction"}
                        </small>
                        <div className="imp-stage">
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
                      <p className="imp-line">
                        {current.codeKind === "proposed-location-code"
                          ? "Proposed location identifier — not approved for printing"
                          : "Existing asset tag — unchanged"}
                      </p>
                      <p className="imp-line">
                        <strong>Parent:</strong> {current.parent ? current.parent.name : "None"}
                      </p>
                      <p className="imp-line">
                        <strong>Direct contents / children:</strong> {current.children.length}
                      </p>
                      {current.children.length > 0 && (
                        <ul className="imp-list">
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
            <div className="imp-row">
              <Button variant="ghost" onClick={clear}>
                Clear preview
              </Button>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
