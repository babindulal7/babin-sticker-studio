import React, { useEffect, useRef, useState } from "react";
import { C, STORE_KEYS } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { AVOID_ZONES, placementAdvice } from "../../utils/placementGuide.js";
import { PlacementSizeReference } from "./PlacementSizeReference.jsx";
import { placementApplicationDrafts } from "../../utils/placementApplication.js";
import {
  placementKey,
  readPlacementStore,
  putPlacementRecord,
  MAX_PHOTO_CHARS,
  PLACEMENT_CHANGED,
} from "../../utils/placementRecords.js";
const control = {
  display: "block",
  width: "100%",
  minHeight: 44,
  boxSizing: "border-box",
  marginTop: 4,
};
const grid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))",
  gap: 12,
};
const blank = () => ({
  surface: "flat",
  widthMm: "",
  heightMm: "",
  avoid: [],
  choice: "candidate",
  note: "",
  photo: null,
  marker: null,
});
const num = (v) => (String(v).trim() === "" ? NaN : Number(v));
// Places where an error is shown next to the control that caused it. Any other error shows at the bottom.
const INLINE_ERRORS = ["photo", "save", "apply"];
const ALTERNATIVE_NOTE =
  "Saved decision is a safer alternative. Only a candidate clear surface can be recorded as applied.";
async function resizePhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw Error("Choose a JPEG, PNG or WebP photo under 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40000000)
      throw Error("Photo dimensions too large.");
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Photo could not be processed.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    let out = canvas.toDataURL("image/jpeg", 0.72);
    if (out.length > MAX_PHOTO_CHARS) out = canvas.toDataURL("image/jpeg", 0.45);
    if (out.length > MAX_PHOTO_CHARS || !out.startsWith("data:image/jpeg;base64,/9j/"))
      throw Error("Choose a smaller image.");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function PlacementEditor({ items = [], history }) {
  const [asset, A] = useState(""),
    [form, F] = useState(blank),
    [loaded, L] = useState(false),
    [expected, E] = useState(null),
    [busy, B] = useState(false),
    [working, Working] = useState(""),
    [message, M] = useState(""),
    [error, Err] = useState(""),
    [errorAt, ErrAt] = useState("");
  // Sets the error message and the control it belongs to ("photo", "save", "apply" or "" for the page).
  const fail = (msg, at = "") => {
    ErrAt(at);
    Err(msg);
  };
  const clearErr = () => {
    ErrAt("");
    Err("");
  };
  const gen = useRef(0);
  // Bump the generation counter. Kept outside the effects so cleanups can invalidate every
  // in-flight request without reading the ref's current value at cleanup time.
  const bumpGen = () => {
    gen.current += 1;
  };
  const [copy, Copy] = useState(""),
    [confirmed, Confirm] = useState(false);
  const selected = items.find((i) => placementKey(i) === asset);
  const unique =
    selected &&
    items.filter(
      (i) =>
        String(i.id ?? "") === String(selected.id ?? "") ||
        String(i.sku ?? "")
          .trim()
          .toUpperCase() ===
          String(selected.sku ?? "")
            .trim()
            .toUpperCase()
    ).length === 1;
  const advice = placementAdvice({
    ...form,
    widthMm: num(form.widthMm),
    heightMm: num(form.heightMm),
  });
  const set = (k, v) => F((old) => ({ ...old, [k]: v }));
  async function load(key) {
    const request = ++gen.current;
    L(false);
    E(null);
    clearErr();
    M("");
    F(blank());
    try {
      const saved = await storeLoadChecked(STORE_KEYS.placementGuides);
      if (!saved.ok) throw Error(saved.error);
      const store = readPlacementStore(saved.value);
      if (request !== gen.current) return;
      const old = store.records.find((r) => placementKey({ id: r.itemId, sku: r.sku }) === key) || null;
      E(old);
      F(old ? { ...old, widthMm: String(old.widthMm), heightMm: String(old.heightMm) } : blank());
      L(true);
    } catch (e) {
      if (request === gen.current) fail(e.message);
    }
  }
  useEffect(() => {
    if (asset) load(asset);
    else {
      bumpGen();
      F(blank());
      L(false);
      E(null);
      clearErr();
      M("");
    }
    return () => {
      bumpGen();
    };
    // load is re-created each render; the effect must run only when the selected equipment changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset]);
  useEffect(() => {
    const refresh = () => {
      if (asset) {
        bumpGen();
        L(false);
        fail("Backup changed the guides. Reopen before saving.");
      }
    };
    window.addEventListener(PLACEMENT_CHANGED, refresh);
    return () => window.removeEventListener(PLACEMENT_CHANGED, refresh);
  }, [asset]);
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selected || !unique || !loaded) return;
    const request = gen.current;
    B(true);
    Working("photo");
    clearErr();
    try {
      const photo = await resizePhoto(file);
      if (request === gen.current) F((old) => ({ ...old, photo, marker: null }));
    } catch (e) {
      if (request === gen.current) fail(e.message, "photo");
    } finally {
      B(false);
      Working("");
    }
  };
  const save = async () => {
    if (!selected || !unique || !loaded || busy) return;
    B(true);
    Working("save");
    clearErr();
    M("");
    try {
      const disk = await storeLoadChecked(STORE_KEYS.placementGuides);
      if (!disk.ok) throw Error(disk.error);
      const record = {
        ...form,
        itemId: String(selected.id ?? ""),
        sku: selected.sku,
        widthMm: num(form.widthMm),
        heightMm: num(form.heightMm),
        updatedAt: new Date().toISOString(),
      };
      const next = putPlacementRecord(disk.value, record, expected),
        result = await storeSave(STORE_KEYS.placementGuides, next);
      if (!result.ok) throw Error(result.error || "Save failed.");
      E(next.records.find((r) => placementKey({ id: r.itemId, sku: r.sku }) === asset));
      M("Placement guide saved locally.");
    } catch (e) {
      fail(e.message, "save");
    } finally {
      B(false);
      Working("");
    }
  };
  const saveBlocked = form.choice === "candidate" ? !advice.ok : !advice.alternative || !form.note.trim();
  const saveReason =
    form.choice === "alternative" && !form.note.trim()
      ? "Add placement instructions to save a safer alternative."
      : form.choice === "alternative"
        ? "Save a safer alternative only after the measurements above suggest a clear surface."
        : "Resolve the placement advice above before saving a candidate clear surface.";
  const eligible =
    expected && history?.status === "ready"
      ? [...history.view.labels.values()].filter((l) => l.sku === expected.sku && l.status === "verified")
      : [];
  const chosen = eligible.find((l) => l.key === copy);
  useEffect(() => {
    Copy("");
    Confirm(false);
  }, [asset, expected]);
  const apply = async () => {
    if (!unique || !loaded || busy || !expected || !chosen || !confirmed) return;
    B(true);
    Working("apply");
    clearErr();
    M("");
    try {
      const disk = await storeLoadChecked(STORE_KEYS.placementGuides);
      if (!disk.ok) throw Error(disk.error);
      const guide = readPlacementStore(disk.value).records.find(
        (r) => placementKey({ id: r.itemId, sku: r.sku }) === asset
      );
      if (JSON.stringify(guide) !== JSON.stringify(expected))
        throw Error("Saved placement guide changed. Reopen before confirming.");
      const result = await history.recordAll((view) =>
        placementApplicationDrafts(view, {
          guide,
          key: chosen.key,
          printedAt: chosen.printedAt,
          confirmed: true,
        })
      );
      if (!result.ok) throw Error(result.errors.join("; "));
      M("Physical application recorded in local print history.");
      Copy("");
      Confirm(false);
    } catch (e) {
      fail(e.message, "apply");
    } finally {
      B(false);
      Working("");
    }
  };
  const marker = (x, y) => set("marker", { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  const field = (label, k) => (
    <label>
      {label}
      <input style={control} type="number" value={form[k]} disabled={busy} onChange={(e) => set(k, e.target.value)} />
    </label>
  );
  const inlineError = (at) => error && errorAt === at && <p role="alert">{error}</p>;
  return (
    <section
      style={{
        padding: 16,
        border: "1px solid " + C.border,
        borderRadius: 8,
        background: C.card,
        minWidth: 0,
      }}
    >
      <h2>Equipment placement guide</h2>
      <p>Measure the actual clear surface. Guidance is not confirmation of safe or physical application.</p>
      <div className="studio-tool-split">
        <div className="studio-tool-controls" data-testid="placement-controls">
          <label>
            Equipment
            <select
              aria-label="Equipment"
              style={control}
              value={asset}
              disabled={busy}
              onChange={(e) => A(e.target.value)}
            >
              <option value="">Choose equipment (optional)</option>
              {items.map((i, n) => (
                <option key={n} value={placementKey(i)}>
                  {i.name} — {i.sku}
                </option>
              ))}
            </select>
          </label>
          {selected && !unique && (
            <p role="alert">Equipment identity is ambiguous. Resolve duplicate records before saving.</p>
          )}
          {selected && !loaded && (
            <button style={{ minHeight: 44 }} disabled={busy} onClick={() => load(asset)}>
              Reopen guide
            </button>
          )}
          <div style={grid}>
            <label>
              Surface
              <select
                style={control}
                value={form.surface}
                disabled={busy}
                onChange={(e) => set("surface", e.target.value)}
              >
                <option value="flat">Flat</option>
                <option value="curved">Curved</option>
                <option value="tiny">Tiny</option>
                <option value="case">Case</option>
              </select>
            </label>
            {field("Clear width (mm)", "widthMm")}
            {field("Clear height (mm)", "heightMm")}
          </div>
          <fieldset disabled={busy}>
            <legend>Protected zones in the candidate area</legend>
            {AVOID_ZONES.map((z) => (
              <label key={z} style={{ display: "block", padding: 6 }}>
                <input
                  type="checkbox"
                  checked={form.avoid.includes(z)}
                  onChange={(e) =>
                    set("avoid", e.target.checked ? [...form.avoid, z] : form.avoid.filter((v) => v !== z))
                  }
                />{" "}
                {z.replaceAll("_", " ")}
              </label>
            ))}
          </fieldset>
          {selected && unique && loaded && (
            <>
              <label>
                Placement decision
                <select
                  style={control}
                  value={form.choice}
                  disabled={busy}
                  onChange={(e) => set("choice", e.target.value)}
                >
                  <option value="candidate">Candidate clear surface</option>
                  <option value="alternative">Safer alternative (not yet approved)</option>
                </select>
              </label>
              <label>
                Placement instructions
                {form.choice === "alternative" && <span> (required for a safer alternative)</span>}
                <textarea
                  style={control}
                  maxLength={500}
                  required={form.choice === "alternative"}
                  value={form.note}
                  disabled={busy}
                  onChange={(e) => set("note", e.target.value)}
                />
              </label>
              <label>
                Equipment photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={control}
                  disabled={busy}
                  onChange={upload}
                />
              </label>
              {busy && working === "photo" && <p>Processing photo…</p>}
              {inlineError("photo")}
              {form.photo && (
                <>
                  <div style={grid}>
                    {["x", "y"].map((axis) => (
                      <label key={axis}>
                        Marker {axis.toUpperCase()} (%)
                        <input
                          style={control}
                          type="number"
                          min="0"
                          max="100"
                          disabled={busy}
                          value={form.marker ? Math.round(form.marker[axis]) : ""}
                          onChange={(e) => {
                            const v = num(e.target.value);
                            if (Number.isFinite(v))
                              marker(
                                axis === "x" ? v : (form.marker?.x ?? 50),
                                axis === "y" ? v : (form.marker?.y ?? 50)
                              );
                          }}
                        />
                      </label>
                    ))}
                  </div>
                  <button
                    style={{ minHeight: 44 }}
                    disabled={busy}
                    onClick={() => F((old) => ({ ...old, photo: null, marker: null }))}
                  >
                    Remove photo
                  </button>
                </>
              )}
              <p>
                Photos are resized and saved on this device and included in backup. Avoid people and customer details in
                photos.
              </p>
              {saveBlocked && !busy && <p id="placement-save-reason">{saveReason}</p>}
              {busy && working === "save" && <p>Saving placement guide…</p>}
              <button
                type="button"
                style={{ minHeight: 44, padding: "8px 12px" }}
                disabled={busy || saveBlocked}
                aria-describedby={saveBlocked && !busy ? "placement-save-reason" : undefined}
                onClick={save}
              >
                {busy && working === "save" ? "Saving…" : "Save placement guide"}
              </button>
              {inlineError("save")}
            </>
          )}
          {selected && unique && loaded && expected && (
            <div style={{ borderTop: "1px solid " + C.border, marginTop: 16, paddingTop: 12 }}>
              <h3>Confirm application using saved guide</h3>
              <p>
                Save any edits first. This explicit action requires a verified sticker, successful current scan and a
                measured clear surface. Existing manual history controls are unchanged.
              </p>
              <label>
                Verified sticker
                <select
                  aria-label="Verified sticker"
                  style={control}
                  disabled={busy}
                  value={copy}
                  onChange={(ev) => {
                    Copy(ev.target.value);
                    Confirm(false);
                  }}
                >
                  <option value="">Choose printed copy</option>
                  {eligible.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.key}
                    </option>
                  ))}
                </select>
              </label>
              {history?.status !== "ready" && (
                <p>
                  Print history is not loaded yet. Open print history to load the verified printed copies for this SKU.
                </p>
              )}
              {history?.status === "ready" && eligible.length === 0 && (
                <p>
                  No verified printed copy of {expected.sku} is in print history. Verify a printed copy in print
                  history, then return here.
                </p>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={!chosen || busy}
                  onChange={(ev) => Confirm(ev.target.checked)}
                />{" "}
                I physically applied the verified sticker in the saved clear area after checking clearance, adhesion and
                scan.
              </label>
              {expected.choice === "alternative" && <p id="placement-record-reason">{ALTERNATIVE_NOTE}</p>}
              {busy && working === "apply" && <p>Recording application…</p>}
              <button
                type="button"
                style={{ minHeight: 44 }}
                disabled={!chosen || !confirmed || busy || expected.choice !== "candidate"}
                aria-describedby={expected.choice === "alternative" ? "placement-record-reason" : undefined}
                onClick={apply}
              >
                {busy && working === "apply" ? "Recording…" : "Record physical application"}
              </button>
              {inlineError("apply")}
            </div>
          )}
          {error && !INLINE_ERRORS.includes(errorAt) && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
        </div>
        <div className="studio-tool-result" data-testid="placement-preview">
          <h3>Placement preview</h3>
          <p role="status">{advice.message}</p>
          {advice.sizeMm && <p>Suggested size: {advice.sizeMm.join(" × ")} mm</p>}
          {advice.alternative && <p>{advice.alternative}</p>}
          {selected && unique && (
            <PlacementSizeReference
              name={selected.name}
              widthMm={num(form.widthMm)}
              heightMm={num(form.heightMm)}
              placementOk={advice.ok}
            />
          )}
          {form.photo && (
            <>
              <p>Click the photo or enter percentages to mark the intended position.</p>
              <button
                type="button"
                disabled={busy}
                aria-label="Mark sticker position on equipment placement reference photo"
                onClick={(e) => {
                  // Keyboard activation has no pointer position, so the marker is left unchanged.
                  // Keyboard users set it with the labelled Marker X and Marker Y inputs.
                  if (e.detail === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  marker(((e.clientX - rect.left) / rect.width) * 100, ((e.clientY - rect.top) / rect.height) * 100);
                }}
                style={{
                  display: "block",
                  position: "relative",
                  padding: 0,
                  border: 0,
                  maxWidth: "100%",
                  width: "fit-content",
                  lineHeight: 0,
                  cursor: "crosshair",
                }}
              >
                <img
                  alt="Equipment placement reference"
                  src={form.photo}
                  style={{ display: "block", maxWidth: "100%", height: "auto" }}
                />
                {form.marker && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      left: form.marker.x + "%",
                      top: form.marker.y + "%",
                      transform: "translate(-50%,-50%)",
                      width: 20,
                      height: 20,
                      border: "3px solid #d71920",
                      borderRadius: "50%",
                      boxShadow: "0 0 0 2px white",
                      pointerEvents: "none",
                    }}
                  />
                )}
              </button>
            </>
          )}
          {!form.photo && (
            <div className="studio-tool-placeholder">
              No reference photo. Select equipment and upload a photo to mark the intended position.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
