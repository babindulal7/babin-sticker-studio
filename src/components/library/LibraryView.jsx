import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  Plus,
  QrCode,
  Ruler,
  Search,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  STORE_KEYS,
  SIZE_GROUPS,
  TEMPLATE_IDS,
  TEMPLATES,
  labelCountFor,
  suggestTemplate,
} from "../../config/tokens.js";
import {
  Button,
  CategoryTypeBadge,
  ConfirmDialog,
  EmptyState,
  IconButton,
  InlineAlert,
  Menu,
  Modal,
  Select,
  Skeleton,
  StatusChip,
  Tabs,
} from "../common/index.js";
import { exportItemsToExcel, exportItemsToCsv } from "../../utils/exportUtils.js";
import { batchFromSelection } from "../../utils/designerBatch.js";
import { LIBRARY_SORTS, compareLibraryName, compareLibraryText } from "../../utils/librarySort.js";
import {
  LIBRARY_COLUMNS,
  LIBRARY_WIDE_MIN_WIDTH,
  OPTIONAL_LIBRARY_COLUMNS,
  clampLibraryWidth,
  fitLibraryWidths,
  readLibraryChoices,
  resolveLibraryLayout,
  writeLibraryChoices,
} from "../../utils/libraryLayout.js";
import {
  editCustomPreferredSize,
  isSizeId,
  libraryCategories,
  normalizeBatchPreference,
  quickEditMetadata,
  rowQueueRequest,
  togglePreferredSize,
} from "../../utils/libraryBatch.js";
import { librarySizes } from "../../utils/libraryLooks.js";
import { isCustomTemplateId, parseCustomTemplate } from "../../utils/customTemplate.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { isOsUnit } from "../../utils/osUnitImport.js";
import { CustomSizeEditor } from "./CustomSizeEditor.jsx";
import { InlineField } from "./InlineField.jsx";
import { SkuField } from "./SkuField.jsx";
import { ItemModal } from "./ItemModal.jsx";
import { UnitEditor } from "./UnitEditor.jsx";
import {
  serialSummary,
  serialUnchanged,
  skuChangeError,
  unitFieldsFor,
  unitFieldsForCount,
  unitsOf,
} from "../../utils/itemUnits.js";
import { ProductSizeAdvisory } from "./ProductSizeAdvisory.jsx";
import { QrScanModal } from "./QrScanModal.jsx";
import {
  DEFAULT_QR_BASE_URL,
  DEFAULT_QR_ROUTE_PREFIX,
  QR_RESOLVER_STATUS,
  ensureBulkQrIdentities,
  hasBadProductLink,
  parseQrPayload,
} from "../../utils/qrIdentity.js";

const STORAGE_KEY = "bsa.ui.library";
const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "unprinted", label: "Not printed" },
  { id: "printed", label: "Printed" },
  { id: "reprint", label: "Needs reprint" },
];
const STATUS_IDS = STATUS_TABS.map((tab) => tab.id);
const NO_QUEUED_KEYS = new Set();
const XLSX_NAME = "BabinRentals-Inventory.xlsx";
const CSV_NAME = "BabinRentals-Inventory.csv";
const BATCH_MODE_HELP = {
  copies: "Every selected size keeps the same equipment SKU.",
  "inventory-copies": "Uses each item’s own inventory quantity for every selected size. Copies share that item’s SKU.",
  inventory: "Uses each item’s inventory quantity and numbers units. Choose exactly one size.",
};

// Selection is keyed by id, or by SKU for items that have no id (as before).
const keyOf = (item) => item.id || item.sku;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const matchesCategory = (item, category) =>
  category === "All" ||
  String(item.category ?? "")
    .trim()
    .toLowerCase() === category.toLowerCase();

const matchesStatus = (item, status) =>
  status === "all" ||
  (status === "printed" && item.isPrinted) ||
  (status === "unprinted" && !item.isPrinted) ||
  (status === "reprint" && item.needsReprint);

const matchesSearch = (item, query, rawSearch = "", settings = null) => {
  if (!query) return true;
  if (
    (item.name && item.name.toLowerCase().includes(query)) ||
    (item.sku && item.sku.toLowerCase().includes(query)) ||
    (item.category && item.category.toLowerCase().includes(query)) ||
    (item.serial_number && String(item.serial_number).toLowerCase().includes(query)) ||
    (Array.isArray(item.units) &&
      item.units.some((u) =>
        String(u?.serial ?? "")
          .toLowerCase()
          .includes(query)
      )) ||
    (item.qrToken && item.qrToken.toLowerCase().includes(query))
  ) {
    return true;
  }
  if (/^https?:\/\//i.test(rawSearch.trim())) {
    const parsed = parseQrPayload(rawSearch.trim(), {
      approvedBaseUrl: settings?.qrBaseUrl || DEFAULT_QR_BASE_URL,
      routePrefix: settings?.qrRoutePrefix || DEFAULT_QR_ROUTE_PREFIX,
      allowLocalhost: settings?.qrResolverStatus === QR_RESOLVER_STATUS.staging,
    });
    if (parsed.valid && parsed.kind === "dual_purpose_token") {
      if (item.qrToken === parsed.token) return true;
      if (item.unitQrTokens && Object.values(item.unitQrTokens).includes(parsed.token)) return true;
    }
    if (parsed.valid && parsed.sku) {
      return (
        String(item.sku ?? "")
          .trim()
          .toLowerCase() === parsed.sku.toLowerCase()
      );
    }
  }
  return false;
};

// The outline of a label's shape, for its size chip: rectangle, square, circle or oval.
const shapeOf = (t) =>
  t.shape === "circle" ? "circle" : t.shape === "oval" ? "oval" : t.w === t.h ? "square" : "rect";

// A size chip's text. Round, square and custom chips name their shape, since the dimensions alone do not show it.
const chipText = (t) => {
  if (t.custom) return t.shape === "circle" ? `Custom ${t.w} mm` : `Custom ${t.w}×${t.h}`;
  if (t.shape === "circle") return `Round ${t.w}`;
  if (t.shape === "oval") return `Oval ${t.w}×${t.h}`;
  if (t.w === t.h) return `Square ${t.w}`;
  return `${t.w}×${t.h}`;
};

// A size id's geometry: a standard template, or a custom label read from its identifier. Null for anything else,
// so a stored id that cannot be resolved is skipped rather than read as a template.
const sizeOf = (id) => {
  if (!isSizeId(id)) return null;
  return Object.hasOwn(TEMPLATES, id) ? TEMPLATES[id] : parseCustomTemplate(id);
};

function ShapeGlyph({ shape }) {
  return (
    <svg className="lib-shape-glyph" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      {shape === "circle" && <circle cx="5" cy="5" r="4" />}
      {shape === "oval" && <ellipse cx="5" cy="5" rx="4.5" ry="2.6" />}
      {shape === "square" && <rect x="1.5" y="1.5" width="7" height="7" />}
      {shape === "rect" && <rect x="0.8" y="2.7" width="8.4" height="4.6" />}
    </svg>
  );
}

// Column headings that sort the list, and the value each one sorts by.
const SORT_KEYS = { SKU: "sku", Item: "name", Category: "category", Units: "qty", Status: "status" };
const SORT_OPTIONS = [
  ...LIBRARY_SORTS,
  { id: "sku-desc", label: "SKU Z–A" },
  { id: "category-desc", label: "Category Z–A" },
  { id: "status-asc", label: "Not printed first" },
  { id: "status-desc", label: "Needs reprint first" },
];
const sortChoice = ({ key, dir }) => (key ? `${key === "qty" ? "units" : key}-${dir}` : "library");
const sortFromChoice = (choice) => {
  if (choice === "library" || !SORT_OPTIONS.some((option) => option.id === choice)) return { key: null, dir: "asc" };
  const [key, dir] = choice.split("-");
  return { key: key === "units" ? "qty" : key, dir };
};

const sortValue = (item, key) => {
  if (key === "qty") return labelCountFor(item);
  if (key === "status") return item.needsReprint ? 2 : item.isPrinted ? 1 : 0; // not printed, printed, needs reprint
  if (key === "name") return String(item.name ?? "");
  if (key === "category") return String(item.category ?? "");
  return String(item.sku ?? "");
};

// Sorts a copy of the list by one column. Equal values keep their order, so the list stays steady when reversed.
export function sortItems(list, { key, dir }) {
  if (!key) return list;
  const sign = dir === "desc" ? -1 : 1;
  return list
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const x = sortValue(a.item, key);
      const y = sortValue(b.item, key);
      const order = typeof x === "number" ? x - y : compareLibraryText(x, y);
      if (order !== 0) return order * sign;
      // Equal categories read in name order whichever way the column runs; any other tie keeps the list's own order.
      if (key === "category") {
        const byName = compareLibraryName(a.item.name, b.item.name);
        if (byName !== 0) return byName;
      }
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

// A heading click cycles: ascending, then descending, then back to the list's own order.
export function cycleSort(prev, key) {
  if (prev.key !== key) return { key, dir: "asc" };
  if (prev.dir === "asc") return { key, dir: "desc" };
  return { key: null, dir: "asc" };
}

// The message for a custom size the queue will not take yet. It sits inline, never in a toast.
const PREVIEW_ONLY_MESSAGE = "Custom sizes are preview-only for now. Remove them from the row to queue it.";

// Search, category and print state survive a trip to the Designer. sessionStorage only: UI preference, not data.
// Every access is in an effect, so server rendering never touches window.
function readSavedView() {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

function writeSavedView(patch) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...(readSavedView() || {}), ...patch }));
  } catch {
    // Storage can be blocked; the view still works without remembering its filters.
  }
}

/**
 * The item library: search, filter by category and print state, select rows and act on them together.
 * Selection never reaches rows the filters hide, so a bulk action can only touch what is on screen.
 */
export function LibraryView({
  items,
  setItems,
  onOpenDesigner,
  onOpenDesignerBatch,
  onAppendDesignerBatch,
  onOpenManualDesigner,
  onAddToQueue,
  onAddLibraryBatch,
  showToast,
  isPhone,
  onOpenPrintQueue,
  loaded = true,
  queuedKeys = NO_QUEUED_KEYS,
  queue = [],
  settings = null,
  retiredTokens = [],
  onSaveSettings,
  onOpenImport,
  designFor = null,
}) {
  // The sizes a row shows and queues in: its own, else its category look's, else the suggested one. A size changed on the
  // row starts from the ones it shows.
  const sizesOf = (item) => librarySizes(item, designFor?.(item));
  const withSizes = (item) => ({ ...item, preferredStickerSizes: sizesOf(item) });
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  // Only the user's own choices are stored. Anything unset follows the width the Library opened at: below
  // LIBRARY_WIDE_MIN_WIDTH the table starts narrow (optional columns hidden, minimum widths).
  const [startsNarrow] = useState(() => typeof window !== "undefined" && window.innerWidth < LIBRARY_WIDE_MIN_WIDTH);
  const [choices, setChoices] = useState(readLibraryChoices);
  const layout = useMemo(() => resolveLibraryLayout(choices, startsNarrow), [choices, startsNarrow]);
  const dragColumn = useRef(null);
  useEffect(() => {
    writeLibraryChoices(choices);
  }, [choices]);
  const resizeColumn = (column, width) => {
    setChoices((prev) => ({
      ...prev,
      widths: { ...prev.widths, [column]: clampLibraryWidth(column, width) },
    }));
  };
  const resetLayout = () => setChoices({});
  const toggleColumn = (column) => {
    setChoices((prev) => ({
      ...prev,
      hidden: { ...prev.hidden, [column]: !resolveLibraryLayout(prev, startsNarrow).hidden.includes(column) },
    }));
  };
  const fitColumns = () => {
    const wrapper = scrollRef.current;
    if (!wrapper) return;
    const visible = Object.keys(LIBRARY_COLUMNS).filter(
      (key) => !layout.hidden.includes(key) && (key !== "Category" || window.innerWidth >= 1280)
    );
    setChoices((prev) => ({
      ...prev,
      widths: { ...prev.widths, ...fitLibraryWidths(wrapper.clientWidth, visible) },
    }));
  };
  const tableWidths = Object.fromEntries(
    Object.entries(layout.widths).map(([column, width]) => [`--lib-width-${column.toLowerCase()}`, `${width}px`])
  );
  const resizeHandle = (column) => (
    // A focusable separator is an interactive window splitter, with explicit range values and keyboard controls.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The plugin treats separators as static.
    <span
      className="lib-column-resize"
      role="separator"
      aria-label={`Resize ${column} column`}
      aria-orientation="vertical"
      aria-valuemin={LIBRARY_COLUMNS[column].min}
      aria-valuemax={LIBRARY_COLUMNS[column].max}
      aria-valuenow={layout.widths[column]}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Focus is required for keyboard resizing.
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragColumn.current = {
          column,
          pointerId: event.pointerId,
          start: event.clientX,
          width: event.currentTarget.parentElement.getBoundingClientRect().width,
        };
      }}
      onPointerMove={(event) => {
        const drag = dragColumn.current;
        if (drag?.column === column && drag.pointerId === event.pointerId) {
          resizeColumn(column, drag.width + event.clientX - drag.start);
        }
      }}
      onLostPointerCapture={() => {
        dragColumn.current = null;
      }}
      onDoubleClick={() => resizeColumn(column, LIBRARY_COLUMNS[column].initial)}
      onKeyDown={(event) => {
        const width = layout.widths[column];
        const step = event.shiftKey ? 40 : 10;
        const next = {
          ArrowLeft: width - step,
          ArrowRight: width + step,
          Home: LIBRARY_COLUMNS[column].min,
          End: LIBRARY_COLUMNS[column].max,
        }[event.key];
        if (next !== undefined) {
          event.preventDefault();
          resizeColumn(column, next);
        }
      }}
    />
  );
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [catsOpen, setCatsOpen] = useState(() => !isPhone); // the category chips can fold away
  const [showEmptyCats, setShowEmptyCats] = useState(false);
  // Below LIBRARY_WIDE_MIN_WIDTH the filter card starts folded, so the table gets the room. A saved choice still wins.
  // Server rendering has no window, so there the card starts open, as it always has.
  const [filtersOpen, setFiltersOpen] = useState(() => !isPhone && !startsNarrow);
  const [customManager, setCustomManager] = useState(false); // the reusable custom sizes list, kept in the settings
  const [presetEditor, setPresetEditor] = useState(null); // null, or { id } where id is null for a new reusable size
  const [customEdit, setCustomEdit] = useState(null); // null, or { item, id } where id is null for a new custom size
  const [statusFilter, setStatusFilter] = useState("all");
  // Shows only items whose saved product link is not a valid HTTPS link. It sits beside the categories, not with
  // the print-state tabs.
  const [badLinkOnly, setBadLinkOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [unitEditKey, setUnitEditKey] = useState(null);
  const [itemModal, setItemModal] = useState(null); // null when closed, otherwise { item: null | item }
  const [scanOpen, setScanOpen] = useState(false);
  const [confirm, setConfirm] = useState(null); // null, or { kind: "delete", keys, count } | { kind: "queue" }
  const [hydrated, setHydrated] = useState(false);
  // The sticker-size chooser: null when closed, otherwise the keys of the rows it applies to.
  const [batchTarget, setBatchTarget] = useState(null);
  const [batchSizes, setBatchSizes] = useState([]);
  const [batchQty, setBatchQty] = useState({});
  const [batchMode, setBatchMode] = useState("copies");
  const [savedBatch, setSavedBatch] = useState(null);
  const [prefReady, setPrefReady] = useState(false);
  const [prefError, setPrefError] = useState("");
  const [sizesError, setSizesError] = useState("");
  // Errors from a size chip or an inline edit. They sit above the table, never in a toast.
  const [rowError, setRowError] = useState("");
  const [renderLimit, setRenderLimit] = useState(100);
  const scrollRef = useRef(null);
  const scrollPosRef = useRef(null);
  const pendingScrollRef = useRef(0);
  const headerCheckRef = useRef(null);

  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim().toLowerCase();
  const categories = useMemo(() => libraryCategories(items), [items]);
  const categoryCounts = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      const cat = String(item.category ?? "")
        .trim()
        .toLowerCase();
      if (cat) map.set(cat, (map.get(cat) || 0) + 1);
    }
    return map;
  }, [items]);
  const categoryCount = (category) => categoryCounts.get(category.trim().toLowerCase()) || 0;

  const inCategory = useMemo(
    () => (catFilter === "All" ? items : items.filter((item) => matchesCategory(item, catFilter))),
    [items, catFilter]
  );
  const tabCounts = useMemo(() => {
    let unprinted = 0;
    let printed = 0;
    let reprint = 0;
    for (const item of inCategory) {
      if (item.isPrinted) printed += 1;
      else unprinted += 1;
      if (item.needsReprint) reprint += 1;
    }
    return { all: inCategory.length, unprinted, printed, reprint };
  }, [inCategory]);
  const badLinkCount = useMemo(() => inCategory.filter(hasBadProductLink).length, [inCategory]);
  const filtered = useMemo(
    () =>
      sortItems(
        inCategory.filter(
          (item) =>
            matchesStatus(item, statusFilter) &&
            (!badLinkOnly || hasBadProductLink(item)) &&
            matchesSearch(item, query, deferredSearch, settings)
        ),
        sort
      ),
    [inCategory, statusFilter, badLinkOnly, query, deferredSearch, settings, sort]
  );
  const renderedItems = useMemo(
    () => (filtered.length > renderLimit ? filtered.slice(0, renderLimit) : filtered),
    [filtered, renderLimit]
  );

  useEffect(() => {
    setRenderLimit(100);
  }, [catFilter, statusFilter, badLinkOnly, query, sort]);

  const selectedVisible = useMemo(
    () => filtered.filter((item) => selectedIds.has(keyOf(item))),
    [filtered, selectedIds]
  );
  const selectedCount = selectedVisible.length;
  const allVisibleSelected = filtered.length > 0 && selectedCount === filtered.length;
  const someVisibleSelected = selectedCount > 0 && !allVisibleSelected;
  const hasRows = filtered.length > 0;

  // Labels still to print: never printed, or marked worn.
  const { toPrintItems, toPrintLabels } = useMemo(() => {
    const list = [];
    let labels = 0;
    for (const item of items) {
      if (item.needsReprint || !item.isPrinted) {
        list.push(item);
        labels += labelCountFor(item);
      }
    }
    return { toPrintItems: list, toPrintLabels: labels };
  }, [items]);

  const activeFilters = [
    catFilter !== "All" && { key: "cat", label: catFilter, kind: "category", clear: () => setCatFilter("All") },
    query && { key: "search", label: search.trim(), kind: "search", clear: () => setSearch("") },
    statusFilter !== "all" && {
      key: "status",
      label: STATUS_TABS.find((tab) => tab.id === statusFilter)?.label,
      kind: "print state",
      clear: () => setStatusFilter("all"),
    },
    badLinkOnly && { key: "link", label: "Bad link", kind: "link", clear: () => setBadLinkOnly(false) },
  ].filter(Boolean);

  // Selection follows the visible rows: when a filter hides a selected item, it is dropped from the selection.
  const visibleKeySet = useMemo(() => new Set(filtered.map(keyOf)), [filtered]);
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set();
      for (const key of prev) {
        if (visibleKeySet.has(key)) next.add(key);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [visibleKeySet]);

  // Restore the saved view once, in an effect. The save below waits for hydrated, so the defaults never overwrite it.
  useEffect(() => {
    const saved = readSavedView();
    if (saved) {
      if (typeof saved.search === "string") setSearch(saved.search);
      if (typeof saved.category === "string") setCatFilter(saved.category);
      if (STATUS_IDS.includes(saved.status)) setStatusFilter(saved.status);
      if (typeof saved.filtersChoice === "boolean") setFiltersOpen(saved.filtersChoice);
      if (typeof saved.sort === "string") setSort(sortFromChoice(saved.sort));
      if (typeof saved.scrollTop === "number") pendingScrollRef.current = saved.scrollTop;
      // The stored sort keeps the names it has always had: "quantity" is the "qty" key here.
      const savedSortKey = saved.sortKey === "quantity" ? "qty" : saved.sortKey;
      if (Object.values(SORT_KEYS).includes(savedSortKey))
        setSort({ key: savedSortKey, dir: saved.sortDir === "desc" ? "desc" : "asc" });
      if (typeof saved.categoriesOpen === "boolean") setCatsOpen(saved.categoriesOpen);
      if (typeof saved.filtersChoice === "boolean") setFiltersOpen(saved.filtersChoice);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    writeSavedView({ search, category: catFilter, status: statusFilter, sort: sortChoice(sort) });
  }, [hydrated, search, catFilter, statusFilter, sort]);

  // The saved sticker-size defaults for bulk selections. A corrupt value is reported, and never overwritten here.
  useEffect(() => {
    let live = true;
    storeLoadChecked(STORE_KEYS.libraryBatchPreference).then((r) => {
      if (!live) return;
      if (!r.ok) {
        setPrefError(r.error);
        return;
      }
      const pref = normalizeBatchPreference(r.value);
      if (r.value !== null && !pref) {
        setPrefError("Saved batch preference is invalid. Existing data has been left untouched.");
        return;
      }
      setSavedBatch(pref);
      setPrefReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  // Once the rows exist and the filters are applied, return to the scroll position the user left.
  useEffect(() => {
    const el = scrollRef.current;
    if (!hydrated || !loaded || !el || !pendingScrollRef.current) return;
    el.scrollTop = pendingScrollRef.current;
    pendingScrollRef.current = 0;
  }, [hydrated, loaded, hasRows]);

  // Remember the scroll position when the user leaves the Library. Only a real scroll is saved.
  useEffect(
    () => () => {
      if (scrollPosRef.current !== null) writeSavedView({ scrollTop: scrollPosRef.current });
    },
    []
  );

  // Indeterminate state cannot be set in markup; it is set on the element after each render.
  useEffect(() => {
    if (headerCheckRef.current) headerCheckRef.current.indeterminate = someVisibleSelected;
  });

  // Escape clears the selection, unless a dialog is open (the dialog owns Escape then).
  useEffect(() => {
    if (selectedCount === 0 || itemModal || confirm || batchTarget !== null) return undefined;
    function onKeyDown(event) {
      if (event.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return;
      setSelectedIds(new Set());
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedCount, itemModal, confirm, batchTarget]);

  const onScroll = (event) => {
    const el = event.currentTarget;
    scrollPosRef.current = el.scrollTop;
    if (renderLimit < filtered.length && el.scrollTop + el.clientHeight >= el.scrollHeight - 400) {
      setRenderLimit((prev) => Math.min(filtered.length, prev + 100));
    }
  };

  const isQueued = (item) =>
    (item.id != null && queuedKeys.has(String(item.id))) || (item.sku != null && queuedKeys.has(String(item.sku)));

  const toggleSelect = (key) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const toggleSelectAll = () => setSelectedIds(allVisibleSelected ? new Set() : new Set(filtered.map(keyOf)));

  const clearFilters = () => {
    setSearch("");
    setCatFilter("All");
    setStatusFilter("all");
    setBadLinkOnly(false);
  };

  // The rows the sizes chooser applies to, and what it would add.
  const batchItems = batchTarget === null ? [] : items.filter((item) => batchTarget.includes(keyOf(item)));
  const qtyFor = (id) => batchQty[id] ?? 1;
  const validQty = (id) => {
    const n = Number(qtyFor(id));
    return Number.isInteger(n) && n >= 1 && n <= 500;
  };
  const batchInvalid =
    !batchItems.length ||
    batchItems.some(isOsUnit) ||
    !batchSizes.length ||
    batchSizes.some((id) => isCustomTemplateId(id)) ||
    (batchMode === "inventory" && batchSizes.length !== 1) ||
    (batchMode === "copies" ? !batchSizes.every(validQty) : batchItems.some((item) => labelCountFor(item) > 500));
  const batchTotal =
    batchMode === "copies"
      ? batchItems.length * batchSizes.reduce((n, id) => n + (Number(qtyFor(id)) || 0), 0)
      : batchItems.reduce((n, item) => n + labelCountFor(item), 0) * batchSizes.length;

  const openSizes = (rows) => {
    if (!rows.length) return;
    setBatchTarget(rows.map(keyOf));
    // One row starts from the sizes it shows; several start from the bulk defaults, if there are any.
    const pref = rows.length > 1 ? savedBatch : null;
    setBatchSizes(rows.length === 1 ? sizesOf(rows[0]) : pref?.sizes || []);
    setBatchQty(pref?.quantities || {});
    setBatchMode(pref?.mode || "copies");
    setSizesError("");
  };

  const toggleSize = (id) =>
    setBatchSizes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const rememberBatch = async () => {
    if (!prefReady) return;
    const pref = normalizeBatchPreference({
      sizes: batchSizes,
      mode: batchMode,
      quantities: batchMode === "copies" ? Object.fromEntries(batchSizes.map((id) => [id, Number(qtyFor(id))])) : {},
    });
    if (!pref) {
      setSizesError("Choose valid sizes and quantities first.");
      return;
    }
    const saved = await storeSave(STORE_KEYS.libraryBatchPreference, pref);
    if (saved.ok) {
      setSavedBatch(pref);
      setSizesError("");
      showToast("Bulk size and quantity defaults saved.");
    } else {
      setSizesError(saved.error || "Could not save bulk defaults.");
    }
  };

  const submitSizes = (open) => {
    if (batchInvalid) return;
    const requests = batchItems.map((item) => ({
      item,
      sizes: batchSizes,
      mode: batchMode,
      quantities: Object.fromEntries(batchSizes.map((id) => [id, Number(qtyFor(id))])),
    }));
    // The App shows the result, or the refusal, itself.
    if (onAddLibraryBatch?.(requests)) {
      setBatchTarget(null);
      setSelectedIds(new Set());
      if (open) onOpenPrintQueue?.();
    }
  };

  const saveSizes = () => {
    if (batchItems.length !== 1 || !batchSizes.length || batchItems.some(isOsUnit)) return;
    const key = keyOf(batchItems[0]);
    setItems((prev) => prev.map((i) => (keyOf(i) === key ? { ...i, preferredStickerSizes: [...batchSizes] } : i)));
    showToast("Preferred sticker sizes saved.");
  };

  // One numbered label per unit owned: a quantity of 3 queues CAM-FX3-01, -02 and -03.
  // The App shows the success or "already queued" message itself, so this does not toast. Returns false when refused.
  const queueItem = (item) => {
    const count = labelCountFor(item);
    const sequence = count > 1 ? { enabled: true } : null;
    return onAddToQueue(item, sizesOf(item)[0], count, sequence, null, { wholeSet: true });
  };

  const hasCustomSize = (item) => sizesOf(item).some((id) => isCustomTemplateId(id));

  // Returns { added, refused }: how many labels were added, and whether any row was refused (the app has said why).
  // Returns null when nothing was tried, because the batch holds a custom size.
  const SOME_NOT_ADDED = "Some selected rows were not added. Check them, then try again.";
  // The multi-size batch goes first: it replaces the queue, and the single-size adds build on it.
  const queueRows = (rows) => {
    // Custom sizes are preview only for now. Checked first, so no row of the batch is queued.
    if (rows.some(hasCustomSize)) {
      setRowError(PREVIEW_ONLY_MESSAGE);
      return null;
    }
    const multi = rows.filter((item) => sizesOf(item).length > 1);
    let added = 0;
    let refused = false;
    if (multi.length) {
      const result = onAddLibraryBatch?.(
        multi.map((item) => rowQueueRequest(item, sizesOf(item))),
        { quiet: true }
      );
      if (result) added += result.added;
      else refused = true;
    }
    // Every other row is still queued, even when a multi-size row was refused. A refused row has already said
    // why, so the result is null for the caller.
    for (const item of rows) {
      if (sizesOf(item).length !== 1) continue;
      const result = queueItem(item);
      if (result === false) refused = true;
      else added += Number(result) || 0;
    }
    return { added, refused };
  };

  const handleQueueOne = (item) => {
    if (hasCustomSize(item)) {
      setRowError(PREVIEW_ONLY_MESSAGE);
      return;
    }
    const sizes = sizesOf(item).length;
    if (sizes === 1) {
      queueItem(item);
      return;
    }
    const result = queueRows([item]);
    if (!result || result.refused) return;
    if (!result.added) showToast(`${item.name} is already in the print queue`);
    else showToast(`Added ${result.added} labels of ${item.name} in ${sizes} sizes`);
  };

  // Opens every selected item in the Designer together. The selection is cleared, as the queue actions do.
  const handleBulkDesign = () => {
    const batch = batchFromSelection(items, new Set(selectedVisible.map(keyOf)));
    if (batch.length === 0) return;
    setSelectedIds(new Set());
    onOpenDesignerBatch(batch, suggestTemplate(batch[0].category, batch[0].name));
  };

  const handleAppendDesign = () => {
    const batch = batchFromSelection(items, new Set(selectedVisible.map(keyOf)));
    if (!batch.length || !onAppendDesignerBatch) return;
    onAppendDesignerBatch(batch, suggestTemplate(batch[0].category, batch[0].name));
  };

  const handleBulkQueue = (openPrint) => {
    if (selectedVisible.length === 0) return;
    const result = queueRows(selectedVisible);
    if (!result) return;
    if (result.refused) {
      if (result.added) showToast(`Added ${result.added} label(s) to print queue`);
      setRowError(SOME_NOT_ADDED);
      return;
    }
    showToast(
      result.added ? `Added ${result.added} label(s) to print queue` : "Those labels are already in the print queue"
    );
    setSelectedIds(new Set());
    if (openPrint === true && onOpenPrintQueue) onOpenPrintQueue();
  };

  const confirmQueueUnprinted = () => {
    const result = queueRows(toPrintItems);
    setConfirm(null);
    if (!result) return;
    if (result.refused) setRowError(SOME_NOT_ADDED);
    if (result.added) showToast(`Added ${result.added} label(s) for unprinted or worn items to print queue`);
    else if (!result.refused) showToast("Those labels are already in the print queue");
  };

  const handleBulkMarkPrinted = (printed) => {
    const keys = new Set(selectedVisible.map(keyOf));
    setItems((prev) =>
      prev.map((i) =>
        keys.has(keyOf(i)) ? { ...i, isPrinted: printed, ...(printed ? { needsReprint: false } : {}) } : i
      )
    );
    showToast(`Marked ${keys.size} items as ${printed ? "printed" : "unprinted"}`);
    setSelectedIds(new Set());
  };

  const confirmDelete = () => {
    const keys = new Set(confirm.keys);
    setItems((prev) => prev.filter((i) => !keys.has(keyOf(i))));
    showToast(`Deleted ${keys.size} items`);
    setSelectedIds(new Set());
    setConfirm(null);
  };

  const exportRows = async (kind) => {
    try {
      const done = kind === "excel" ? await exportItemsToExcel(filtered) : await exportItemsToCsv(filtered);
      if (done === true) {
        setRowError("");
        showToast(`Exported ${plural(filtered.length, "item", "items")} to ${kind === "excel" ? XLSX_NAME : CSV_NAME}`);
      }
    } catch (err) {
      setRowError(err?.message || `Could not export to ${kind === "excel" ? "Excel" : "CSV"}.`);
    }
  };

  const openAdd = () => setItemModal({ item: null });
  const openEdit = (item) => {
    if (isOsUnit(item)) {
      setRowError("Rental OS units are changed in their authoritative source, not here.");
      return;
    }
    setItemModal({ item });
  };

  // The row's size group keeps focus when a size chip that had it leaves the row.
  const sizesGroupId = (item) => `lib-sizes-${String(keyOf(item)).replace(/[^A-Za-z0-9_-]/g, "_")}`;
  // A chip that had focus can leave the row (a custom size removed, or swapped for new dimensions), and focus then
  // falls to the body. Focus moves to the group, which stays mounted. It does not move while focus is still on a
  // live element, such as the editor's opener, which the modal restores itself.
  const keepFocusOnRowSizes = (item) => {
    setTimeout(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      document.getElementById(sizesGroupId(item))?.focus();
    }, 0);
  };

  const effectiveRetiredTokens = retiredTokens.length ? retiredTokens : settings?.retiredQrTokens || [];

  const handleAssignBulkQrTokens = () => {
    try {
      const { items: nextItems, changed } = ensureBulkQrIdentities(items, effectiveRetiredTokens);
      if (!changed) {
        showToast("All items already have permanent QR links.");
        return;
      }
      const assigned = nextItems.filter((it, idx) => it.qrToken !== items[idx]?.qrToken).length;
      setItems(nextItems);
      setRowError("");
      showToast(`Assigned permanent QR links to ${plural(assigned, "item", "items")}.`);
    } catch (error) {
      setRowError(error.message);
    }
  };

  // A size chip on a row turns that size on or off for the item, and is remembered with it.
  const setRowSize = (item, templateId) => {
    try {
      const before = sizesOf(item);
      const sizes = togglePreferredSize(withSizes(item), templateId);
      if (sizes.length === before.length && sizes.every((id, n) => id === before[n])) {
        setRowError("Keep at least one size. Choose another size first.");
        return;
      }
      if (isCustomTemplateId(templateId) && !sizes.includes(templateId)) keepFocusOnRowSizes(item);
      const key = keyOf(item);
      setRowError("");
      setItems((prev) => prev.map((i) => (keyOf(i) === key ? { ...i, preferredStickerSizes: sizes } : i)));
    } catch (error) {
      setRowError(error.message);
    }
  };

  // The row as it is now, so an edit made after the editor opened never works from an old copy.
  const currentRow = (item) => items.find((i) => keyOf(i) === keyOf(item)) ?? item;

  // Adds a custom size to a row, or swaps the edited one for its new geometry. A row keeps each size once.
  // Returns the message the editor shows, or null once the size is saved.
  const saveCustomSize = (item, newId, oldId = null) => {
    if (!items.some((i) => keyOf(i) === keyOf(item))) return "This equipment is no longer in the Library.";
    const row = currentRow(item);
    // The library's own rules decide: a real custom geometry, no duplicate on the row, and a row that keeps a size.
    let sizes;
    try {
      sizes = editCustomPreferredSize(withSizes(row), oldId, newId);
    } catch (error) {
      return error.message;
    }
    const key = keyOf(row);
    setItems((prev) => prev.map((i) => (keyOf(i) === key ? { ...i, preferredStickerSizes: sizes } : i)));
    if (oldId) keepFocusOnRowSizes(row);
    setCustomEdit(null);
    showToast(
      oldId ? "Custom size updated. It is preview only for now." : "Custom size added. It is preview only for now."
    );
    return null;
  };

  // Takes a custom size off a row. The row keeps at least one size, as with the standard ones.
  const removeCustomSize = (item, id) => {
    const row = currentRow(item);
    const sizes = sizesOf(row).filter((s) => s !== id);
    if (!sizes.length) {
      setRowError("Keep at least one size. Choose another size first.");
      return;
    }
    const key = keyOf(row);
    setRowError("");
    setItems((prev) => prev.map((i) => (keyOf(i) === key ? { ...i, preferredStickerSizes: sizes } : i)));
    keepFocusOnRowSizes(row);
  };

  // Saves one edited field from the table. Only that field changes on the item.
  const commitField = (item, patch) => {
    try {
      const changed = quickEditMetadata(item, {
        name: item.name,
        category: item.category || "Other",
        quantity: labelCountFor(item),
        ...patch,
      });
      const fields = Object.fromEntries(Object.keys(patch).map((k) => [k, changed[k]]));
      if (Object.hasOwn(patch, "quantity") && changed.quantity !== labelCountFor(item)) {
        const problem = skuChangeError(items, { ...item, quantity: changed.quantity }, item.sku, queue);
        if (problem) throw Error(problem);
        Object.assign(fields, unitFieldsForCount(item, changed.quantity));
      }
      setRowError("");
      setItems((prev) => prev.map((i) => (i.id === item.id && i.sku === item.sku ? { ...i, ...fields } : i)));
      return true;
    } catch (error) {
      setRowError(error.message);
      return false;
    }
  };

  const commitSku = (item, rawSku) => {
    const sku = String(rawSku ?? "").trim();
    if (sku === item.sku) return true;
    const problem = skuChangeError(items, item, sku, queue);
    if (isOsUnit(item) || problem) {
      setRowError(problem || "Rental OS unit identity is read-only.");
      return false;
    }
    setItems((prev) =>
      prev.map((i) => (keyOf(i) === keyOf(item) ? { ...i, sku, ...(i.isPrinted ? { needsReprint: true } : {}) } : i))
    );
    setRowError("");
    if (item.isPrinted) showToast("SKU updated. Existing printed labels still show the previous SKU.");
    return true;
  };

  const renderSerials = (item) => {
    const { filled, total, unassigned } = serialSummary(item);
    const label = `${filled}/${total} serials`;
    if (isOsUnit(item)) return <span className="ui-help">{label}</span>;
    return (
      <Button variant="secondary" size="sm" onClick={() => setUnitEditKey(keyOf(item))}>
        {label}
        {unassigned ? " · unassigned serial" : ""}
      </Button>
    );
  };

  const exportItems = [
    {
      id: "excel",
      label: hasRows ? "Export to Excel" : "Export to Excel (no rows)",
      icon: FileSpreadsheet,
      disabled: !hasRows,
      onSelect: () => exportRows("excel"),
    },
    {
      id: "csv",
      label: hasRows ? "Export to CSV" : "Export to CSV (no rows)",
      icon: Download,
      disabled: !hasRows,
      onSelect: () => exportRows("csv"),
    },
  ];

  const statusChips = (item, queued) => {
    const chips = [];
    if (item.needsReprint)
      chips.push(
        <StatusChip key="print" tone="amber">
          Needs reprint
        </StatusChip>
      );
    else if (item.isPrinted)
      chips.push(
        <StatusChip key="print" tone="green">
          Printed
        </StatusChip>
      );
    else
      chips.push(
        <StatusChip key="print" tone="gray">
          Not printed
        </StatusChip>
      );
    if (queued)
      chips.push(
        <StatusChip key="queue" tone="blue">
          In queue
        </StatusChip>
      );
    return <div className="lib-chips">{chips}</div>;
  };

  // The row's sizes as chips: a pressed chip is a size the item queues in. Rental OS units keep their own sizes.
  const renderSizeChips = (item) => {
    const chosen = sizesOf(item);
    const suggested = suggestTemplate(item.category, item.name);
    const groupIds = SIZE_GROUPS.map((g) => g.templateId);
    const ids = [...groupIds, ...chosen.filter((id) => !groupIds.includes(id))];
    const locked = isOsUnit(item);
    return (
      <div
        role="group"
        id={sizesGroupId(item)}
        tabIndex={-1}
        aria-label={`Sticker sizes for ${item.sku}`}
        className="lib-chips"
      >
        {ids.map((id) => {
          const t = sizeOf(id);
          if (!t) return null; // an id that cannot be resolved has no chip, and cannot crash the row
          const custom = Boolean(t.custom);
          return (
            <span key={id} className="lib-chip-pair">
              <button
                type="button"
                className="library-size-chip"
                aria-pressed={chosen.includes(id)}
                aria-label={`${t.name} for ${item.sku}`}
                title={`${t.name} (${t.size})${id === suggested ? " · suggested" : ""}${locked ? " · set by Rental OS" : ""}${custom ? " · preview only" : ""}`}
                disabled={locked}
                onClick={() => setRowSize(item, id)}
              >
                <ShapeGlyph shape={shapeOf(t)} />
                {chipText(t)}
                {id === suggested ? " ★" : ""}
              </button>
              {custom && !locked && (
                <>
                  <button
                    type="button"
                    className="library-size-chip"
                    aria-label={`Edit custom ${t.size} for ${item.sku}`}
                    onClick={() => setCustomEdit({ item, id })}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="library-size-chip library-size-chip-icon"
                    aria-label={`Remove custom ${t.size} for ${item.sku}`}
                    onClick={() => removeCustomSize(item, id)}
                  >
                    ×
                  </button>
                </>
              )}
            </span>
          );
        })}
        {!locked && (
          <button
            type="button"
            className="library-size-chip"
            data-testid="add-custom-size"
            aria-label={`Add a custom size for ${item.sku}`}
            onClick={() => setCustomEdit({ item, id: null })}
          >
            + Custom Size
          </button>
        )}
      </div>
    );
  };

  // Phones give the queue action 56 px (the page's main verb there); tables keep the compact 44 px form.
  // Duplicate-only state never disables adding another copy; clicking an already-queued item warns and adds.
  const queueButton = (item, queued, { tall = false, className } = {}) => (
    <Button
      data-testid="queue-item"
      variant="secondary"
      size={tall ? "md" : "sm"}
      tall={tall}
      className={className}
      title={queued ? "Already in print queue — click to add another copy" : undefined}
      ariaLabel={
        queued
          ? `Add ${item.name || item.sku || "item"} again to print queue`
          : `Add ${item.name || item.sku || "item"} to print queue`
      }
      leftIcon={queued ? <CheckCircle2 size={16} /> : <Plus size={16} />}
      onClick={() => handleQueueOne(item)}
    >
      {queued ? "Added" : "Add to queue"}
    </Button>
  );

  const renderRow = (item) => {
    const key = keyOf(item);
    const checked = selectedIds.has(key);
    const suggested = suggestTemplate(item.category, item.name);
    const queued = isQueued(item);
    const locked = isOsUnit(item);
    return (
      <tr key={key} data-selected={checked ? "true" : undefined}>
        <td className="lib-col-check">
          <label className="lib-hit">
            <span className="sr-only">Select {item.name}</span>
            <input type="checkbox" checked={checked} onChange={() => toggleSelect(key)} />
          </label>
        </td>
        <td className="lib-sku">
          {locked ? item.sku : <SkuField value={item.sku} name={item.name} onCommit={(sku) => commitSku(item, sku)} />}
        </td>
        <td>
          {locked ? (
            <div className="lib-name">{item.name}</div>
          ) : (
            <InlineField
              value={item.name}
              ariaLabel={`Name of ${item.sku}`}
              // A table cell shrinks an input to nothing unless it has a floor; 168 px shows most of a typical name.
              style={{ minWidth: 168 }}
              onCommit={(name) => commitField(item, { name })}
            />
          )}
          {renderSerials(item)}
          {layout.hidden.includes("Units") && <div className="lib-inline-units">Units: {labelCountFor(item)}</div>}
          <div className="lib-cat-inline">
            <CategoryTypeBadge category={item.category} name={item.name} compact neutral />
          </div>
        </td>
        <td className="lib-col-cat">
          {locked ? (
            <CategoryTypeBadge category={item.category} name={item.name} compact />
          ) : (
            <div className="lib-cell-stack">
              <InlineField
                value={item.category || "Other"}
                ariaLabel={`Category of ${item.sku}`}
                list="library-category-options"
                onCommit={(category) => commitField(item, { category })}
              />
              <CategoryTypeBadge category={item.category} name={item.name} compact />
            </div>
          )}
        </td>
        <td className="lib-col-units">
          {locked ? (
            labelCountFor(item)
          ) : (
            <InlineField
              type="number"
              width={60}
              value={labelCountFor(item)}
              ariaLabel={`Units owned of ${item.sku}`}
              onCommit={(quantity) => commitField(item, { quantity })}
            />
          )}
        </td>
        <td className="lib-col-sizes">{renderSizeChips(item)}</td>
        <td>{statusChips(item, queued)}</td>
        <td className="lib-col-actions">
          <div className="lib-row-actions">
            {/* Design and Sizes are icon-only here: the Actions column would otherwise push the table sideways.
                The accessible names stay "Design" and "Sizes" (and the title shows them on hover). */}
            <IconButton ariaLabel="Design" className="lib-wide-only" onClick={() => onOpenDesigner(item, suggested)}>
              <Palette size={16} aria-hidden="true" focusable="false" />
            </IconButton>
            {queueButton(item, queued)}
            <IconButton ariaLabel="Sizes" className="lib-wide-only" onClick={() => openSizes([item])}>
              <Ruler size={16} aria-hidden="true" focusable="false" />
            </IconButton>
            {!isOsUnit(item) && (
              <IconButton ariaLabel={`Edit ${item.name}`} className="lib-wide-only" onClick={() => openEdit(item)}>
                <Edit3 size={16} aria-hidden="true" focusable="false" />
              </IconButton>
            )}
            <div className="lib-narrow-only">
              <Menu
                label="More"
                ariaLabel={`More actions for ${item.name}`}
                items={[
                  { id: "design", label: "Design", icon: Palette, onSelect: () => onOpenDesigner(item, suggested) },
                  { id: "sizes", label: "Sizes", onSelect: () => openSizes([item]) },
                  ...(isOsUnit(item)
                    ? []
                    : [{ id: "edit", label: "Edit", icon: Edit3, onSelect: () => openEdit(item) }]),
                ]}
              />
            </div>
          </div>
        </td>
      </tr>
    );
  };

  const renderCard = (item) => {
    const key = keyOf(item);
    const checked = selectedIds.has(key);
    const suggested = suggestTemplate(item.category, item.name);
    const chosen = sizesOf(item);
    const firstSize = sizeOf(chosen[0]);
    const queued = isQueued(item);
    return (
      <div key={key} className="ui-rowcard lib-card" data-selected={checked ? "true" : undefined}>
        <label className="lib-hit">
          <span className="sr-only">Select {item.name}</span>
          <input type="checkbox" checked={checked} onChange={() => toggleSelect(key)} />
        </label>
        <div className="lib-card-main">
          <div className="lib-card-name" title={item.name}>
            {item.name}
          </div>
          <div className="lib-card-ids">
            <div className="lib-sku">
              {isOsUnit(item) ? (
                item.sku
              ) : (
                <SkuField value={item.sku} name={item.name} onCommit={(sku) => commitSku(item, sku)} />
              )}
            </div>
            {renderSerials(item)}
          </div>
          <div className="lib-card-meta">
            {chosen.length > 1 ? `${chosen.length} sizes` : firstSize ? `${firstSize.name} · ${firstSize.size}` : ""}
            {labelCountFor(item) > 1 ? ` · ${labelCountFor(item)} units` : ""}
          </div>
          {statusChips(item, queued)}
          {/* The queue action comes before the secondary actions and the size chips, so it is on the first screen. */}
          {queueButton(item, queued, { tall: true, className: "lib-card-queue" })}
          <div className="lib-card-actions">
            <Button
              variant="secondary"
              leftIcon={<Palette size={16} />}
              onClick={() => onOpenDesigner(item, suggested)}
            >
              Design
            </Button>
            <Button variant="secondary" onClick={() => openSizes([item])}>
              Sizes
            </Button>
            {!isOsUnit(item) && (
              <IconButton ariaLabel={`Edit ${item.name}`} onClick={() => openEdit(item)}>
                <Edit3 size={18} aria-hidden="true" focusable="false" />
              </IconButton>
            )}
          </div>
          {renderSizeChips(item)}
        </div>
      </div>
    );
  };

  // A sortable column heading: a button, with aria-sort on its cell. Clicking cycles ascending, descending, none.
  const sortHeading = (label, className) => {
    const key = SORT_KEYS[label];
    const direction = sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none";
    const Mark = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ArrowUpDown;
    return (
      <th scope="col" className={className} aria-sort={direction}>
        <button
          type="button"
          className="lib-sort"
          data-testid={`sort-${key}`}
          data-sorted={direction !== "none"}
          title={`Sort by ${label}`}
          onClick={() => setSort((prev) => cycleSort(prev, key))}
        >
          {label}
          <Mark size={14} aria-hidden="true" focusable="false" />
        </button>
        {resizeHandle(label)}
      </th>
    );
  };

  const bulkBar = (
    <div className="lib-bulk" role="region" aria-label="Selection actions">
      <p className="lib-bulk-count" role="status">
        {selectedCount} selected
      </p>
      <div className="lib-bulk-actions">
        <Button variant="secondary" onClick={() => setSelectedIds(new Set())}>
          Clear
        </Button>
        <Button variant="secondary" leftIcon={<Palette size={16} />} onClick={handleBulkDesign}>
          Design {selectedCount} selected
        </Button>
        {onAppendDesignerBatch && (
          <Button variant="secondary" leftIcon={<Plus size={16} />} onClick={handleAppendDesign}>
            Add selected to Designer
          </Button>
        )}
        <Button variant="secondary" onClick={() => openSizes(selectedVisible)}>
          Choose sizes for selected
        </Button>
        <Button variant="primary" leftIcon={<Plus size={16} />} onClick={() => handleBulkQueue(false)}>
          Add to Print Queue
        </Button>
        <Menu
          label="More"
          ariaLabel="More selection actions"
          items={[
            { id: "add-open", label: "Add and open Print Queue", icon: Plus, onSelect: () => handleBulkQueue(true) },
            {
              id: "mark-printed",
              label: "Mark printed",
              icon: CheckCircle2,
              group: "Print state",
              onSelect: () => handleBulkMarkPrinted(true),
            },
            {
              id: "mark-unprinted",
              label: "Mark unprinted",
              icon: Clock,
              group: "Print state",
              onSelect: () => handleBulkMarkPrinted(false),
            },
          ]}
        />
        <span className="lib-bulk-sep" aria-hidden="true" />
        <Button
          variant="danger"
          leftIcon={<Trash2 size={16} />}
          onClick={() =>
            setConfirm({ kind: "delete", keys: selectedVisible.map(keyOf), count: selectedVisible.length })
          }
        >
          Delete
        </Button>
      </div>
    </div>
  );

  const addPrimary = !(isPhone && selectedCount > 0);

  let body;
  if (!loaded) {
    body = <Skeleton height={56} count={6} gap={8} />;
  } else if (!hasRows) {
    body = (
      <div role="status">
        {items.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="No items yet."
            actions={
              <>
                <Button variant="primary" leftIcon={<Plus size={16} />} onClick={openAdd}>
                  Add item
                </Button>
                {onOpenImport && (
                  <Button variant="secondary" onClick={onOpenImport}>
                    Import a spreadsheet
                  </Button>
                )}
              </>
            }
          >
            Add an item by hand, or import a spreadsheet to fill the library.
          </EmptyState>
        ) : (
          <EmptyState
            icon={Search}
            title={query ? `No items match "${search.trim()}".` : "No items match these filters."}
            actions={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        )}
      </div>
    );
  } else if (isPhone) {
    body = (
      <div className="lib-cards" ref={scrollRef} onScroll={onScroll}>
        {renderedItems.map(renderCard)}
        {filtered.length > renderedItems.length && (
          <div style={{ padding: "12px 0", textAlign: "center" }}>
            <Button variant="secondary" onClick={() => setRenderLimit((n) => Math.min(filtered.length, n + 100))}>
              Show more ({renderedItems.length} of {filtered.length})
            </Button>
          </div>
        )}
      </div>
    );
  } else {
    body = (
      <div className="ui-table-wrap" ref={scrollRef} onScroll={onScroll}>
        <table
          className="ui-table lib-table"
          data-density={layout.density}
          data-hide-category={layout.hidden.includes("Category") ? "true" : undefined}
          data-hide-units={layout.hidden.includes("Units") ? "true" : undefined}
          style={tableWidths}
        >
          <caption className="sr-only">Equipment library, {plural(filtered.length, "item", "items")} shown</caption>
          <thead>
            <tr>
              <th scope="col" className="lib-col-check">
                <label className="lib-hit">
                  <span className="sr-only">Select all {filtered.length} shown</span>
                  <input ref={headerCheckRef} type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} />
                </label>
              </th>
              {sortHeading("SKU")}
              {sortHeading("Item")}
              {sortHeading("Category", "lib-col-cat")}
              {sortHeading("Units", "lib-col-units")}
              <th scope="col" className="lib-col-sizes">
                Sizes
                {resizeHandle("Sizes")}
              </th>
              {sortHeading("Status")}
              <th scope="col" className="lib-col-actions">
                Actions
                {resizeHandle("Actions")}
              </th>
            </tr>
          </thead>
          <tbody>{renderedItems.map(renderRow)}</tbody>
        </table>
        {filtered.length > renderedItems.length && (
          <div style={{ padding: "12px 0", textAlign: "center" }}>
            <Button variant="secondary" onClick={() => setRenderLimit((n) => Math.min(filtered.length, n + 100))}>
              Show more ({renderedItems.length} of {filtered.length})
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="lib" data-filters={filtersOpen ? "open" : "collapsed"}>
      <datalist id="library-category-options">
        {categories
          .filter((c) => c !== "All")
          .map((c) => (
            <option key={c} value={c} />
          ))}
      </datalist>

      {/* Left column (the filters). On phones it stacks above the content. */}
      <aside id="library-sidebar" className="lib-controls" data-testid="library-controls" aria-label="Library filters">
        <div className="lib-filter-head">
          <button
            type="button"
            className="lib-filter-toggle"
            aria-label={filtersOpen ? "Hide filters" : "Show filters"}
            aria-expanded={filtersOpen}
            aria-controls="library-filter-body"
            aria-describedby={activeFilters.length > 0 ? "library-filter-applied-desc" : undefined}
            title={filtersOpen ? "Hide filters" : "Show filters"}
            onClick={() => {
              const next = !filtersOpen;
              setFiltersOpen(next);
              writeSavedView({ filtersChoice: next }); // only the user's own toggle is saved; the width sets the default
            }}
          >
            <SlidersHorizontal className="lib-filter-icon" size={18} aria-hidden="true" focusable="false" />
            {/* Folded on tablet and desktop, the title is screen-reader text only; on phones it stays visible. */}
            <span className={!filtersOpen && !isPhone ? "lib-filter-title sr-only" : "lib-filter-title"}>Filters</span>
            {activeFilters.length > 0 && (
              <>
                <span className="lib-filter-count" aria-hidden="true">
                  {activeFilters.length}
                </span>
                <span id="library-filter-applied-desc" className="sr-only">
                  {plural(activeFilters.length, "filter", "filters")} applied
                </span>
              </>
            )}
            {filtersOpen ? (
              <PanelLeftClose className="lib-filter-desk-icon" size={18} aria-hidden="true" focusable="false" />
            ) : (
              <PanelLeftOpen className="lib-filter-desk-icon" size={18} aria-hidden="true" focusable="false" />
            )}
            <ChevronDown className="lib-filter-chevron" size={16} aria-hidden="true" focusable="false" />
          </button>
        </div>

        <div id="library-filter-body" className="lib-filter-body" hidden={!filtersOpen}>
          <div className="ui-search lib-search">
            <Search size={18} aria-hidden="true" focusable="false" />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              className="ui-input"
              aria-label="Search library"
              placeholder="SKU or name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" className="ui-search-clear" aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={18} aria-hidden="true" focusable="false" />
              </button>
            )}
          </div>

          <Tabs
            className="lib-tabs"
            ariaLabel="Print state"
            items={STATUS_TABS.map((tab) => ({ ...tab, count: tabCounts[tab.id] }))}
            value={statusFilter}
            onChange={setStatusFilter}
          />

          {/* The only category filter: one chip per category (custom ones included). The chips wrap onto more rows.
              The count is for sighted users only. */}
          {/* The disclosure folds the chips away; when folded, its text still names the active category. */}
          <div className="lib-cat-group">
            <button
              type="button"
              className="lib-cat-toggle"
              data-testid="category-toggle"
              aria-expanded={catsOpen}
              aria-controls="library-category-chips"
              onClick={() => setCatsOpen((open) => !open)}
            >
              <span>Categories{catFilter !== "All" ? `: ${catFilter}` : ""}</span>
              {catsOpen ? (
                <ChevronDown size={16} aria-hidden="true" focusable="false" />
              ) : (
                <ChevronRight size={16} aria-hidden="true" focusable="false" />
              )}
            </button>
            <div
              id="library-category-chips"
              className="lib-cats"
              role="group"
              aria-label="Filter by category"
              hidden={!catsOpen}
            >
              {(() => {
                const emptyCats = categories.filter((c) => c !== "All" && c !== catFilter && categoryCount(c) === 0);
                const visibleCats = showEmptyCats
                  ? categories
                  : categories.filter((c) => c === "All" || c === catFilter || categoryCount(c) > 0);
                return (
                  <>
                    {visibleCats.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className="ui-chip"
                        aria-pressed={catFilter === cat}
                        onClick={() => setCatFilter(cat)}
                      >
                        {cat}
                        <span className="ui-n" aria-hidden="true">
                          {cat === "All" ? items.length : categoryCount(cat)}
                        </span>
                      </button>
                    ))}
                    {emptyCats.length > 0 && (
                      <button
                        type="button"
                        className="lib-cat-empty-toggle"
                        aria-expanded={showEmptyCats}
                        onClick={() => setShowEmptyCats((open) => !open)}
                      >
                        {showEmptyCats ? "Hide empty" : `Show empty (${emptyCats.length})`}
                      </button>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {(badLinkCount > 0 || badLinkOnly) && (
            <div className="lib-link-filter" role="group" aria-label="Filter by product link">
              <button
                type="button"
                className="ui-chip"
                data-testid="bad-link-filter"
                aria-pressed={badLinkOnly}
                title="Items whose saved product link is not a valid HTTPS link"
                onClick={() => setBadLinkOnly((on) => !on)}
              >
                Bad link
                <span className="ui-n" aria-hidden="true">
                  {badLinkCount}
                </span>
              </button>
            </div>
          )}

          <Select
            label="Sort by"
            value={sortChoice(sort)}
            onChange={(choice) => setSort(sortFromChoice(choice))}
            options={SORT_OPTIONS.map((option) => ({ value: option.id, label: option.label }))}
          />
          {activeFilters.length > 0 && (
            <div className="lib-active">
              <span>{plural(activeFilters.length, "filter", "filters")} applied</span>
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  className="ui-chip"
                  aria-label={`Remove ${filter.kind} filter: ${filter.label}`}
                  onClick={filter.clear}
                >
                  {filter.label}
                  <X size={14} aria-hidden="true" focusable="false" />
                </button>
              ))}
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear all
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Right column: the count and bulk bar, row messages, the table and the phone bulk dock. */}
      <div className="lib-content" data-testid="library-content">
        <div className="lib-head">
          <div className="lib-head-line">
            <div className="lib-head-body">
              {selectedCount > 0 && !isPhone ? (
                bulkBar
              ) : (
                <div className="lib-row">
                  <p className="lib-count">
                    Showing {filtered.length} of {plural(items.length, "item", "items")}
                  </p>
                  <div className="lib-actions">
                    {onOpenManualDesigner && (
                      <Menu
                        label="Create sticker"
                        icon={Plus}
                        items={[
                          {
                            id: "rack-shelf",
                            label: "Rack & Shelf sticker",
                            icon: Palette,
                            onSelect: () => onOpenManualDesigner("location"),
                          },
                          {
                            id: "other-sticker",
                            label: "Other sticker",
                            icon: Palette,
                            onSelect: () => onOpenManualDesigner("other"),
                          },
                        ]}
                      />
                    )}
                    {onOpenImport && (
                      <Button variant="secondary" leftIcon={<UploadCloud size={16} />} onClick={onOpenImport}>
                        Import
                      </Button>
                    )}
                    <Button
                      data-testid="library-scan-qr"
                      variant="secondary"
                      leftIcon={<QrCode size={16} />}
                      onClick={() => setScanOpen(true)}
                    >
                      Scan QR
                    </Button>
                    <Menu label="Export" icon={Download} items={exportItems} />
                    <Menu
                      label="More"
                      items={[
                        {
                          id: "queue-unprinted",
                          label: `Queue unprinted & worn (${toPrintItems.length})`,
                          icon: Plus,
                          disabled: toPrintItems.length === 0,
                          onSelect: () => setConfirm({ kind: "queue" }),
                        },
                        {
                          id: "assign-qr-tokens",
                          label: "Assign permanent QR links",
                          icon: QrCode,
                          disabled: items.length === 0,
                          onSelect: handleAssignBulkQrTokens,
                        },
                        ...(onSaveSettings
                          ? [
                              {
                                id: "custom-sizes",
                                label: "Custom sizes",
                                icon: SlidersHorizontal,
                                onSelect: () => setCustomManager(true),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                  <Button
                    data-testid="add-item"
                    className="lib-add"
                    variant={addPrimary ? "primary" : "secondary"}
                    leftIcon={<Plus size={16} />}
                    onClick={openAdd}
                  >
                    Add item
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>

        {rowError && (
          <div className="lib-alert">
            <InlineAlert tone="error" onDismiss={() => setRowError("")}>
              {rowError}
            </InlineAlert>
          </div>
        )}

        {!isPhone && loaded && hasRows && (
          <div className="lib-layout-controls" role="group" aria-label="Library table layout">
            <label>
              Row density
              <select
                className="lib-density-select"
                value={layout.density}
                onChange={(event) => setChoices((prev) => ({ ...prev, density: event.target.value }))}
              >
                <option value="compact">Compact</option>
                <option value="standard">Standard</option>
                <option value="comfortable">Comfortable</option>
              </select>
            </label>
            <Button variant="secondary" size="sm" onClick={fitColumns}>
              Fit columns
            </Button>
            <details className="lib-columns-menu">
              <summary>Columns</summary>
              <div>
                {OPTIONAL_LIBRARY_COLUMNS.map((column) => (
                  <label key={column}>
                    <input
                      type="checkbox"
                      checked={!layout.hidden.includes(column)}
                      onChange={() => toggleColumn(column)}
                    />
                    {column} column
                  </label>
                ))}
              </div>
            </details>
            <Button variant="secondary" size="sm" onClick={resetLayout}>
              Reset layout
            </Button>
          </div>
        )}
        <div className="lib-scroll">{body}</div>

        {selectedCount > 0 && isPhone && <div className="lib-dock">{bulkBar}</div>}
      </div>

      {customManager && presetEditor === null && (
        <Modal
          isOpen
          title="Reusable custom sizes"
          description="Saved with your settings and backups. Custom geometry is preview-only until verified for printing."
          onClose={() => setCustomManager(false)}
        >
          <div className="lib-form">
            {(Array.isArray(settings?.customSizePresets) ? settings.customSizePresets : [])
              .filter((id) => parseCustomTemplate(id))
              .map((id) => (
                <Button key={id} variant="secondary" onClick={() => setPresetEditor({ id })}>
                  Edit {parseCustomTemplate(id).name} · {parseCustomTemplate(id).size}
                </Button>
              ))}
            <Button variant="primary" onClick={() => setPresetEditor({ id: null })}>
              Add custom size
            </Button>
          </div>
        </Modal>
      )}

      {presetEditor && (
        <CustomSizeEditor
          initialId={presetEditor.id}
          onClose={() => setPresetEditor(null)}
          onSave={(id) => {
            if (!parseCustomTemplate(id)) return "Choose valid custom dimensions.";
            onSaveSettings?.((previous) => ({
              ...previous,
              customSizePresets: [
                ...new Set([
                  ...(Array.isArray(previous?.customSizePresets) ? previous.customSizePresets : []).filter(
                    (entry) => entry !== presetEditor.id
                  ),
                  id,
                ]),
              ],
            }));
            setPresetEditor(null);
            showToast("Custom preview size saved.");
            return null;
          }}
        />
      )}

      {batchTarget !== null && (
        <Modal
          isOpen
          onClose={() => setBatchTarget(null)}
          title="Choose sticker sizes"
          description={`${batchItems.length} equipment item(s) · ${batchTotal} label(s)`}
          size="md"
          showCloseButton={false}
        >
          <div className="lib-form" data-testid="library-batch-controls">
            {batchItems.length === 1 && !isOsUnit(batchItems[0]) && <ProductSizeAdvisory name={batchItems[0].name} />}

            <Select
              id="library-batch-mode"
              label="Quantity mode"
              value={batchMode}
              onChange={setBatchMode}
              helperText={BATCH_MODE_HELP[batchMode]}
              options={[
                { value: "copies", label: "Copies of each asset SKU" },
                { value: "inventory", label: "Numbered inventory units (one size)" },
                { value: "inventory-copies", label: "Inventory quantity as same-SKU copies per size" },
              ]}
            />

            <div className="lib-size-list" role="group" aria-label="Sticker sizes">
              {TEMPLATE_IDS.map((id) => (
                <div key={id} className="lib-size-row">
                  <label className="lib-size-pick">
                    <input
                      type="checkbox"
                      checked={batchSizes.includes(id)}
                      onChange={() => toggleSize(id)}
                      aria-label={`Select size ${TEMPLATES[id].name}`}
                    />
                    <span>
                      {TEMPLATES[id].name}
                      <span className="lib-size-dim">{TEMPLATES[id].size}</span>
                    </span>
                  </label>
                  {batchMode === "copies" && batchSizes.includes(id) && (
                    <input
                      type="number"
                      className="ui-input lib-qty"
                      min="1"
                      max="500"
                      value={qtyFor(id)}
                      onChange={(e) => setBatchQty((prev) => ({ ...prev, [id]: e.target.value }))}
                      aria-label={`Copies of ${TEMPLATES[id].name}`}
                    />
                  )}
                </div>
              ))}
            </div>

            {batchSizes.filter(isCustomTemplateId).map((id) => (
              <div key={id} className="lib-size-row">
                <label className="lib-size-pick">
                  <input type="checkbox" checked onChange={() => toggleSize(id)} />
                  <span>Custom {sizeOf(id)?.size} · preview only</span>
                </label>
              </div>
            ))}
            {batchItems.some(isOsUnit) && (
              <InlineAlert tone="warn">
                Rental OS imported units must use their authoritative label workflow.
              </InlineAlert>
            )}
            {batchSizes.some((id) => isCustomTemplateId(id)) && (
              <InlineAlert tone="warn">{PREVIEW_ONLY_MESSAGE}</InlineAlert>
            )}
            {prefError && <InlineAlert tone="warn">{prefError}</InlineAlert>}
            {sizesError && <InlineAlert tone="error">{sizesError}</InlineAlert>}

            <div className="lib-bulk-actions">
              {batchItems.length === 1 && (
                <Button
                  variant="secondary"
                  onClick={saveSizes}
                  disabled={!batchSizes.length || batchItems.some(isOsUnit)}
                >
                  Save preferred sizes
                </Button>
              )}
              <Button variant="secondary" onClick={rememberBatch} disabled={!prefReady || batchInvalid}>
                Remember as bulk defaults
              </Button>
              <Button variant="primary" disabled={batchInvalid} onClick={() => submitSizes(false)}>
                Queue {batchTotal} selected stickers
              </Button>
              <Button variant="secondary" disabled={batchInvalid} onClick={() => submitSizes(true)}>
                Queue & open print
              </Button>
              <Button variant="ghost" ariaLabel="Close size controls" onClick={() => setBatchTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {scanOpen && (
        <QrScanModal
          isOpen
          onClose={() => setScanOpen(false)}
          items={items}
          retiredTokens={effectiveRetiredTokens}
          settings={settings}
          onViewEquipment={(item) => onOpenDesigner?.(item)}
          showToast={showToast}
        />
      )}

      {customEdit && (
        <CustomSizeEditor
          initialId={customEdit.id}
          onClose={() => setCustomEdit(null)}
          onSave={(id) => saveCustomSize(customEdit.item, id, customEdit.id)}
        />
      )}

      {itemModal && (
        <ItemModal
          isOpen
          onClose={() => setItemModal(null)}
          item={itemModal.item}
          existingItems={items}
          settings={settings}
          onSave={(savedItem) => {
            const editing = itemModal.item;
            try {
              const changedIdentity =
                !editing || editing.sku !== savedItem.sku || labelCountFor(editing) !== labelCountFor(savedItem);
              if (editing && isOsUnit(editing)) throw Error("Rental OS unit identity is read-only.");
              if (editing && isQueued(editing) && !serialUnchanged(editing.serial_number, savedItem.serial_number)) {
                throw Error("Remove this equipment's queued labels before changing serial numbers.");
              }
              if (changedIdentity) {
                const problem = skuChangeError(
                  items,
                  { ...savedItem, id: editing?.id || savedItem.id },
                  savedItem.sku,
                  editing ? queue : []
                );
                if (problem) throw Error(problem);
              }
              const fields = editing
                ? unitFieldsForCount({ ...editing, serial_number: savedItem.serial_number }, labelCountFor(savedItem))
                : unitFieldsFor(savedItem, unitsOf(savedItem));
              const record = {
                ...savedItem,
                ...fields,
                ...(editing?.isPrinted && editing.sku !== savedItem.sku ? { needsReprint: true } : {}),
              };
              if (editing) {
                setItems((prev) => prev.map((i) => (keyOf(i) === keyOf(editing) ? record : i)));
                showToast("Item updated successfully");
              } else {
                setItems((prev) => [record, ...prev]);
                showToast("New item created successfully");
              }
              setItemModal(null);
            } catch (error) {
              showToast(error.message, "error");
            }
          }}
        />
      )}

      {unitEditKey && items.find((item) => keyOf(item) === unitEditKey) && (
        <UnitEditor
          item={items.find((item) => keyOf(item) === unitEditKey)}
          onClose={() => setUnitEditKey(null)}
          onSave={(fields) => {
            const current = items.find((item) => keyOf(item) === unitEditKey);
            if (!current || isOsUnit(current)) throw Error("This equipment identity is read-only.");
            if (isQueued(current)) {
              throw Error("Remove this equipment's queued labels before changing serial numbers.");
            }
            setItems((prev) =>
              prev.map((item) =>
                keyOf(item) === unitEditKey
                  ? { ...item, ...fields, ...(item.isPrinted ? { needsReprint: true } : {}) }
                  : item
              )
            );
            setUnitEditKey(null);
            showToast("Serial numbers saved.");
          }}
        />
      )}

      {confirm?.kind === "delete" && (
        <ConfirmDialog
          isOpen
          onClose={() => setConfirm(null)}
          onConfirm={confirmDelete}
          title={`Delete ${plural(confirm.count, "item", "items")}?`}
          message="This cannot be undone. Printed history is kept."
          cancelText="Keep items"
          confirmText={`Delete ${plural(confirm.count, "item", "items")}`}
          variant="danger"
        />
      )}

      {confirm?.kind === "queue" && (
        <ConfirmDialog
          isOpen
          onClose={() => setConfirm(null)}
          onConfirm={confirmQueueUnprinted}
          title="Add to Print Queue?"
          message={`Add ${plural(toPrintItems.length, "item", "items")} (about ${plural(toPrintLabels, "label", "labels")}) to the Print Queue? Scope: whole library.`}
          cancelText="Cancel"
          confirmText="Add to Print Queue"
          variant="primary"
        />
      )}
    </div>
  );
}

export default LibraryView;
