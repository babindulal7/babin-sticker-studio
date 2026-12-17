import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { TEMPLATES } from "../../config/tokens.js";
import { Button } from "../common/Button.jsx";
import { Modal } from "../common/Modal.jsx";
import { StatusChip } from "../common/StatusChip.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { checkRows } from "../../utils/batchReview.js";
import { designCategory } from "../../utils/categoryDesigns.js";
import { resolveSizeOptions } from "../../utils/designerDrafts.js";
import { markShortenedText, onLabelSettled } from "../../utils/textFit.js";

// Products are checked and drawn this many at a time, so a large batch does not freeze the page.
const CHUNK = 12;
// Every sticker is laid out at this scale, where its text is measured, and shown smaller to fit its card.
const DRAW_PX_PER_MM = 6;
const CARD_W_PX = 220;
const CARD_H_PX = 120;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function sourceText(row) {
  if (row.source === "screen") return "On screen now";
  if (row.source === "own") return "Its own design";
  if (row.source === "category") return `${designCategory(row.item)} look`;
  if (row.source === "look") return "Sets the look of this batch";
  return row.lookName ? `Same look as ${row.lookName}` : "Same look as on screen";
}

// One sticker of a product. Its text is measured at the full drawing size, with the shrinking taken off for the moment.
function ReviewSticker({ item, templateId, options, settings, onCut }) {
  const drawn = useRef(null);
  const t = TEMPLATES[templateId];
  const shrink = Math.min(1, CARD_W_PX / (t.w * DRAW_PX_PER_MM), CARD_H_PX / (t.h * DRAW_PX_PER_MM));
  useEffect(() => {
    const el = drawn.current;
    const measure = () => {
      const { transform } = el.style;
      el.style.transform = "none";
      const found = markShortenedText(el);
      el.style.transform = transform;
      onCut(templateId, found);
    };
    measure();
    return onLabelSettled(el, measure);
  }, [item, templateId, options, settings, onCut]);
  return (
    <div
      className="dsg-review-sticker"
      style={{ width: t.w * DRAW_PX_PER_MM * shrink, height: t.h * DRAW_PX_PER_MM * shrink }}
    >
      <div ref={drawn} className="dsg-review-drawn" style={{ transform: `scale(${shrink})` }}>
        <StickerRender
          templateId={templateId}
          item={item}
          scale={DRAW_PX_PER_MM}
          theme={options.theme}
          codeType={options.codeType}
          logoPlacement={options.logoPlacement}
          fontScale={options.fontScale}
          settings={settings}
          qrConfig={options.codeType === "qr" ? options.qrConfig : null}
          editableArtwork={options.editableArtwork ?? null}
        />
      </div>
    </div>
  );
}

const ReviewCard = memo(function ReviewCard({ row, settings, cut, hidden, onCut, onEdit }) {
  const { item, draft, key } = row;
  const report = useCallback((templateId, found) => onCut(key, draft, templateId, found), [key, draft, onCut]);
  // The options each size is queued with, kept between renders so the stickers are not drawn again for nothing.
  const sizes = useRef({ draft: null, list: [] });
  if (sizes.current.draft !== draft) {
    sizes.current = { draft, list: draft.sizes.map((id) => [id, resolveSizeOptions(draft.options, id, item)]) };
  }
  return (
    <li className="dsg-review-card" data-testid="batch-review-card" data-filtered={hidden || undefined}>
      <div className="dsg-review-stage">
        {sizes.current.list.map(([id, options]) => (
          <ReviewSticker key={id} item={item} templateId={id} options={options} settings={settings} onCut={report} />
        ))}
      </div>
      <p className="dsg-review-name">{item.name}</p>
      <p className="ui-help">
        {item.sku} · {draft.sizes.map((id) => `${TEMPLATES[id].w}×${TEMPLATES[id].h} mm`).join(", ")} ·{" "}
        {plural(draft.quantity * draft.sizes.length, "label", "labels")}
      </p>
      <p className="ui-help">{sourceText(row)}</p>
      {row.problem && (
        <StatusChip tone="red" icon={AlertTriangle}>
          Cannot be added
        </StatusChip>
      )}
      {row.problem && <p className="dsg-reason">{row.problem}</p>}
      {row.already && (
        <StatusChip tone="gray" icon={CheckCircle2}>
          Already in the queue
        </StatusChip>
      )}
      {row.codeProblems.length > 0 && (
        <StatusChip tone="amber" icon={AlertTriangle}>
          QR may not scan
        </StatusChip>
      )}
      {row.codeProblems.length > 0 && <p className="dsg-reason">{row.codeProblems.join(" ")}</p>}
      {cut.length > 0 && (
        <StatusChip tone="amber" icon={AlertTriangle}>
          Text cut short
        </StatusChip>
      )}
      {cut.length > 0 && <p className="dsg-reason">{cut.map((text) => `"${text}"`).join(", ")}</p>}
      {onEdit && (
        <Button
          variant="secondary"
          size="sm"
          ariaLabel={`Edit the sticker of ${item.name}`}
          leftIcon={<Pencil size={14} />}
          onClick={() => onEdit(item)}
        >
          Edit
        </Button>
      )}
    </li>
  );
});

const NO_CUT = [];

/**
 * What the check shows: the products checked so far, what needs attention, and one button to add them.
 * @param {Object} props
 * @param {object[]} props.rows the rows checked so far, from checkRows
 * @param {number} props.total how many products there are
 */
export function BatchReviewScreen({ onClose, rows, total, sameForAll, onSameForAll, settings, onEdit, onAdd }) {
  const [cutByKey, setCutByKey] = useState({});
  const [onlyIssues, setOnlyIssues] = useState(false);
  const done = rows.length >= total;
  // What is cut short on each size, kept with the design it was measured on: a new design starts with nothing known.
  const onCut = useCallback((key, draft, templateId, found) => {
    const lines = found.map((line) => line.full);
    setCutByKey((old) => {
      const sizes = old[key]?.draft === draft ? old[key].sizes : {};
      const before = sizes[templateId];
      if (before && before.length === lines.length && before.every((line, i) => line === lines[i])) return old;
      return { ...old, [key]: { draft, sizes: { ...sizes, [templateId]: lines } } };
    });
  }, []);
  const cutOf = (row) => {
    const known = cutByKey[row.key];
    if (known?.draft !== row.draft) return NO_CUT;
    const lines = [...new Set(Object.values(known.sizes).flat())];
    return lines.length ? lines : NO_CUT;
  };
  // Every sticker changes with this, so the check starts again with nothing filtered out.
  const chooseSameForAll = (on) => {
    setOnlyIssues(false);
    onSameForAll(on);
  };

  const ready = rows.filter((row) => !row.problem && !row.already);
  const labels = ready.reduce((sum, row) => sum + row.labels, 0);
  const issues = rows.filter((row) => row.problem || row.codeProblems.length > 0 || cutOf(row).length > 0);
  const hasOther = sameForAll || rows.some((row) => row.source === "own" || row.source === "category");
  const filtering = onlyIssues && issues.length > 0;

  let addText = `Checking ${rows.length} of ${total}`;
  if (done) {
    if (!ready.length) addText = "Nothing to add";
    else if (ready.length === rows.length) {
      addText = `Add ${plural(rows.length, "product", "products")} (${plural(labels, "label", "labels")})`;
    } else addText = `Add ${ready.length} of ${rows.length} products (${plural(labels, "label", "labels")})`;
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={`Check ${total} products`}
      description="Each sticker as it will print. Nothing is queued until you add them."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Back to the Designer
          </Button>
          <Button disabled={!done || !ready.length} onClick={() => onAdd(ready)}>
            {addText}
          </Button>
        </>
      }
    >
      <div className="dsg-stack" data-testid="batch-review">
        <p className="dsg-review-summary" role="status">
          {!done
            ? `Checking the stickers: ${rows.length} of ${total}…`
            : issues.length
              ? `${plural(issues.length, "product needs", "products need")} attention.`
              : ready.length
                ? `All ${rows.length} look ready.`
                : "All of them are already in the queue with this design."}
        </p>
        {hasOther && (
          <label className="ui-check">
            <input type="checkbox" checked={sameForAll} onChange={(e) => chooseSameForAll(e.target.checked)} />
            <span>Use the sizes and look on screen for all. Saved designs stay as they are.</span>
          </label>
        )}
        {sameForAll && <p className="ui-help">To edit one product on its own, untick this first.</p>}
        {done && issues.length > 0 && rows.length > issues.length && (
          <label className="ui-check">
            <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
            <span>Show only the ones that need attention</span>
          </label>
        )}
        <ul className="dsg-review-grid">
          {rows.map((row) => (
            <ReviewCard
              key={row.key}
              row={row}
              settings={settings}
              cut={cutOf(row)}
              hidden={filtering && !issues.includes(row)}
              onCut={onCut}
              onEdit={sameForAll ? null : onEdit}
            />
          ))}
        </ul>
      </div>
    </Modal>
  );
}

const startCheck = (source) => ({ source, ...checkRows({ ...source, rows: source.rows.slice(0, CHUNK) }) });

// Checks the rows group by group, each group on the queue the one before it made. It starts again when the rows, the queue,
// the Library or the settings change.
function useBatchCheck(rows, queue, items, settings) {
  const source = useMemo(() => ({ rows, queue, items, settings }), [rows, queue, items, settings]);
  const [state, setState] = useState(() => startCheck(source));
  if (state.source !== source) setState(startCheck(source));
  const current = state.source === source ? state : null;
  const checked = current?.rows.length ?? 0;
  useEffect(() => {
    if (!current || checked >= rows.length) return undefined;
    const timer = setTimeout(() => {
      const part = checkRows({ ...source, queue: current.queue, rows: rows.slice(checked, checked + CHUNK) });
      setState((old) => (old === current ? { source, queue: part.queue, rows: [...old.rows, ...part.rows] } : old));
    }, 0);
    return () => clearTimeout(timer);
  }, [current, checked, rows, source]);
  return current?.rows ?? [];
}

function BatchReview({ rows, queue, items, ...props }) {
  const checked = useBatchCheck(rows, queue, items, props.settings);
  return <BatchReviewScreen {...props} rows={checked} total={rows.length} />;
}

/**
 * The check before a batch is queued: every selected product's sticker as it will be queued.
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {object[]} props.rows from batchRows. Keep the array between renders: a new one starts the check again.
 * @param {object[]} props.queue the print queue now
 * @param {object[]} props.items the Library
 * @param {boolean} props.sameForAll every product takes the sizes and look on screen, for this queueing only
 * @param {(on: boolean) => void} props.onSameForAll
 * @param {object} props.settings
 * @param {(item: object) => void} props.onEdit opens that product in the Designer. Keep it stable between renders.
 * @param {(rows: object[]) => void} props.onAdd gets the rows the queue accepts
 */
export function BatchReviewDialog({ isOpen, ...props }) {
  // Mounted only while open, so each check starts fresh.
  return isOpen ? <BatchReview {...props} /> : null;
}

export default BatchReviewDialog;
