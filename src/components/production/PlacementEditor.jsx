import React, { useEffect, useId, useRef, useState } from "react";
import { STORE_KEYS } from "../../config/tokens.js";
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
import { Button, Field, InlineAlert, Skeleton } from "../common/index.js";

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

// Equipment placement guide. Five numbered sections on one card. Errors are inline alerts; the saved
// confirmation is a status line. The disabled save button always states why it is disabled.
export function PlacementEditor({ items = [], history }) {
  const [asset, A] = useState(""),
    [form, F] = useState(blank),
    [loaded, L] = useState(false),
    [expected, E] = useState(null),
    [busy, B] = useState(false),
    [working, Working] = useState(""),
    [message, M] = useState(""),
    [error, Err] = useState(""),
    [errorAt, ErrAt] = useState(""),
    [filter, Filter] = useState("");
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
  const ids = {
    preview: useId(),
    equipment: useId(),
    surface: useId(),
    protect: useId(),
    photo: useId(),
    save: useId(),
    apply: useId(),
  };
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
  const needle = filter.trim().toLowerCase();
  const options = items
    .map((i, n) => ({ i, n }))
    .filter(
      ({ i }) => !needle || `${i.name ?? ""} ${i.sku ?? ""}`.toLowerCase().includes(needle) || placementKey(i) === asset
    );
  const saveBlocked = busy || (form.choice === "candidate" ? !advice.ok : !advice.alternative || !form.note.trim());
  const saveReason = busy
    ? "Saving…"
    : form.choice === "candidate"
      ? advice.ok
        ? "Saved on this device only."
        : "Resolve the advice in section 3 before saving."
      : !advice.alternative
        ? "Resolve the advice in section 3 before saving."
        : !form.note.trim()
          ? "Add placement instructions to save the safer alternative."
          : "Saved on this device only.";
  const inlineError = (at) => error && errorAt === at && <InlineAlert>{error}</InlineAlert>;
  const applyBlocked = !chosen || !confirmed || busy || expected?.choice !== "candidate";
  const applyReason = !chosen
    ? "Choose a verified printed copy first."
    : !confirmed
      ? "Tick the confirmation to record the application."
      : expected?.choice !== "candidate"
        ? "Only a candidate clear surface can be recorded."
        : "";
  return (
    <div className="prod-placement" aria-busy={busy ? "true" : undefined}>
      <div className="prod-split">
        <section
          className="ui-card ui-card--pad prod-card-section"
          aria-labelledby={ids.preview}
          data-testid="placement-preview"
        >
          <h3 id={ids.preview} className="ui-card-title">
            Placement preview
          </h3>
          <InlineAlert tone={advice.ok ? "ok" : "warn"}>{advice.message}</InlineAlert>
          {advice.sizeMm && <p className="prod-result">Suggested size: {advice.sizeMm.join(" × ")} mm</p>}
          {advice.alternative && <p className="prod-note">{advice.alternative}</p>}
          {selected && unique && (
            <PlacementSizeReference
              name={selected.name}
              widthMm={num(form.widthMm)}
              heightMm={num(form.heightMm)}
              placementOk={advice.ok}
            />
          )}
          {/* The save sits with the advice it acts on, near the top of the tool, so it is in the first view. */}
          {selected && unique && loaded && (
            <div className="prod-save">
              {busy && working === "save" && <p className="prod-note">Saving placement guide…</p>}
              <p id={ids.save + "-reason"} className="ui-actionbar-info">
                {saveReason}
              </p>
              <Button
                variant="primary"
                tall
                block
                disabled={saveBlocked}
                aria-describedby={ids.save + "-reason"}
                onClick={save}
              >
                Save placement guide
              </Button>
              {message && <InlineAlert tone="ok">{message}</InlineAlert>}
              {inlineError("save")}
            </div>
          )}
        </section>
        <div className="prod-placement prod-split-controls" data-testid="placement-controls">
          <section className="ui-card ui-card--pad prod-card-section" aria-labelledby={ids.equipment}>
            <h3 id={ids.equipment} className="ui-card-title">
              Equipment placement guide
            </h3>
            <p className="prod-note">
              Measure the actual clear surface. Guidance is not confirmation of safe or physical application.
            </p>
            <div className="prod-fields">
              <Field label="Filter equipment">
                <input
                  className="ui-input"
                  value={filter}
                  placeholder="Name or SKU"
                  disabled={busy}
                  onChange={(e) => Filter(e.target.value)}
                />
              </Field>
              <Field label="Equipment">
                <select
                  aria-label="Equipment"
                  className="ui-select"
                  value={asset}
                  disabled={busy}
                  onChange={(e) => A(e.target.value)}
                >
                  <option value="">Choose equipment (optional)</option>
                  {options.map(({ i, n }) => (
                    <option key={n} value={placementKey(i)}>
                      {i.name} — {i.sku}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {selected && !unique && (
              <InlineAlert>Equipment identity is ambiguous. Resolve duplicate records before saving.</InlineAlert>
            )}
            {selected && !loaded && error && (
              <div className="prod-row">
                <Button variant="secondary" disabled={busy} onClick={() => load(asset)}>
                  Reopen guide
                </Button>
              </div>
            )}
            {selected && !loaded && !error && <Skeleton height={44} count={2} />}
          </section>

          {/* Sections 2 and 3 are always shown, as before: the measurements and the advice do not need equipment. */}
          <section className="ui-card ui-card--pad prod-card-section" aria-labelledby={ids.surface}>
            <h4 id={ids.surface} className="ui-card-title">
              2 · Clear surface
            </h4>
            <div className="prod-fields">
              <Field label="Surface">
                <select
                  className="ui-select"
                  value={form.surface}
                  disabled={busy}
                  onChange={(e) => set("surface", e.target.value)}
                >
                  <option value="flat">Flat</option>
                  <option value="curved">Curved</option>
                  <option value="tiny">Tiny</option>
                  <option value="case">Case</option>
                </select>
              </Field>
              <Field label="Clear width (mm)">
                <input
                  className="ui-input"
                  type="number"
                  inputMode="decimal"
                  value={form.widthMm}
                  disabled={busy}
                  onChange={(e) => set("widthMm", e.target.value)}
                />
              </Field>
              <Field label="Clear height (mm)">
                <input
                  className="ui-input"
                  type="number"
                  inputMode="decimal"
                  value={form.heightMm}
                  disabled={busy}
                  onChange={(e) => set("heightMm", e.target.value)}
                />
              </Field>
            </div>
          </section>

          <section className="ui-card ui-card--pad prod-card-section" aria-labelledby={ids.protect}>
            <h4 id={ids.protect} className="ui-card-title">
              3 · Protected zones
            </h4>
            <fieldset disabled={busy} className="prod-zones">
              <legend>Protected zones in the candidate area</legend>
              {AVOID_ZONES.map((z) => (
                <label key={z} className="ui-check">
                  <input
                    type="checkbox"
                    checked={form.avoid.includes(z)}
                    onChange={(e) =>
                      set("avoid", e.target.checked ? [...form.avoid, z] : form.avoid.filter((v) => v !== z))
                    }
                  />
                  <span>{z.replaceAll("_", " ")}</span>
                </label>
              ))}
            </fieldset>
          </section>

          {selected && unique && loaded && (
            <section className="ui-card ui-card--pad prod-card-section" aria-labelledby={ids.photo}>
              <h4 id={ids.photo} className="ui-card-title">
                4 · Photo and marker
              </h4>
              <Field label="Equipment photo">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="prod-file"
                  disabled={busy}
                  onChange={upload}
                />
              </Field>
              {busy && working === "photo" && <p className="prod-note">Processing photo…</p>}
              {inlineError("photo")}
              {form.photo && (
                <>
                  <p className="prod-note">Click the photo or enter percentages to mark the intended position.</p>
                  <button
                    type="button"
                    className="prod-photo-btn"
                    disabled={busy}
                    aria-label="Mark sticker position on equipment placement reference photo"
                    onClick={(e) => {
                      // Keyboard activation has no pointer position, so the marker is left unchanged.
                      // Keyboard users set it with the labelled Marker X and Marker Y inputs.
                      if (e.detail === 0) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      marker(
                        ((e.clientX - rect.left) / rect.width) * 100,
                        ((e.clientY - rect.top) / rect.height) * 100
                      );
                    }}
                  >
                    <img className="prod-photo-img" alt="Equipment placement reference" src={form.photo} />
                    {form.marker && (
                      <span
                        aria-hidden="true"
                        className="prod-marker"
                        style={{ left: form.marker.x + "%", top: form.marker.y + "%" }}
                      />
                    )}
                  </button>
                  <div className="prod-fields">
                    {["x", "y"].map((axis) => (
                      <Field key={axis} label={`Marker ${axis.toUpperCase()} (%)`}>
                        <input
                          className="ui-input"
                          type="number"
                          inputMode="decimal"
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
                      </Field>
                    ))}
                  </div>
                  <div className="prod-row">
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => F((old) => ({ ...old, photo: null, marker: null }))}
                    >
                      Remove photo
                    </Button>
                  </div>
                </>
              )}
              <p className="prod-note">
                Photos are resized and saved on this device and included in backup. Avoid people and client details in
                photos.
              </p>
            </section>
          )}

          {selected && unique && loaded && (
            <section className="ui-card ui-card--pad prod-card-section" aria-labelledby={ids.save}>
              <h4 id={ids.save} className="ui-card-title">
                5 · Save
              </h4>
              <Field label="Placement decision">
                <select
                  className="ui-select"
                  value={form.choice}
                  disabled={busy}
                  onChange={(e) => set("choice", e.target.value)}
                >
                  <option value="candidate">Candidate clear surface</option>
                  <option value="alternative">Safer alternative (not yet approved)</option>
                </select>
              </Field>
              <Field
                label="Placement instructions"
                help={form.choice === "alternative" ? "Required for a safer alternative." : undefined}
              >
                <textarea
                  className="ui-textarea"
                  maxLength={500}
                  required={form.choice === "alternative"}
                  value={form.note}
                  disabled={busy}
                  onChange={(e) => set("note", e.target.value)}
                />
              </Field>
            </section>
          )}

          {selected && unique && loaded && expected && (
            <section className="ui-card ui-card--pad prod-card-section" aria-labelledby={ids.apply}>
              <h4 id={ids.apply} className="ui-card-title">
                Confirm application using saved guide
              </h4>
              <p className="prod-note">
                Save any edits first. This explicit action requires a verified sticker, successful current scan and a
                measured clear surface. Existing manual history controls are unchanged.
              </p>
              <Field label="Verified sticker">
                <select
                  aria-label="Verified sticker"
                  className="ui-select"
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
              </Field>
              <label className="ui-check">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={!chosen || busy}
                  onChange={(ev) => Confirm(ev.target.checked)}
                />
                <span>
                  I physically applied the verified sticker in the saved clear area after checking clearance, adhesion
                  and scan.
                </span>
              </label>
              <div className="prod-row">
                <Button
                  variant="secondary"
                  disabled={applyBlocked}
                  aria-describedby={ids.apply + "-reason"}
                  onClick={apply}
                >
                  Record physical application
                </Button>
              </div>
              {busy && working === "apply" && <p className="prod-note">Recording application…</p>}
              <p id={ids.apply + "-reason"} className="prod-reason">
                {applyBlocked && !busy ? applyReason : ""}
              </p>
              {inlineError("apply")}
            </section>
          )}
          {error && !INLINE_ERRORS.includes(errorAt) && <InlineAlert>{error}</InlineAlert>}
        </div>
      </div>
    </div>
  );
}
