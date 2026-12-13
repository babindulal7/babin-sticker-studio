import {
  AlertTriangle,
  Aperture,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Barcode,
  BadgeCheck,
  BatteryCharging,
  Boxes,
  CheckCircle2,
  Circle,
  CircleX,
  Camera,
  Clock,
  Copy,
  FileSpreadsheet,
  FileText,
  Grid2x2,
  History,
  Info,
  Layers,
  LayoutDashboard,
  Lightbulb,
  ListPlus,
  Mic,
  Monitor,
  Moon,
  Package,
  Palette,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  Ruler,
  RotateCcw,
  ScanLine,
  Scissors,
  Search,
  Settings,
  Sun,
  Tag,
  Trash2,
  UploadCloud,
  Wrench,
  X,
} from "lucide-react";

// One icon system for the whole app. Every line icon takes its size and stroke from here,
// so an icon always reads at the same weight as the text beside it.

// Sizes follow the text they sit beside: xs with 12px text, sm with 13px (the default), md in toolbars,
// lg for empty states and headings, nav for the navigation (sidebar, rail, bottom bar), xl for hero art.
export const ICON_SIZE = { xs: 12, sm: 14, md: 16, lg: 20, nav: 20, xl: 32 };

// One stroke weight for every UI icon (lucide's own default). Navigation icons pass 1.5 explicitly.
export const ICON_STROKE = 2;

/**
 * A line icon, hidden from assistive technology by default: the control or the text beside it
 * already names the action. Pass `label` only when the icon is the sole content of something
 * that needs a name of its own.
 */
export function Icon({ as: Glyph, size = "sm", label, strokeWidth = ICON_STROKE, style, ...rest }) {
  const px = typeof size === "number" ? size : (ICON_SIZE[size] ?? ICON_SIZE.sm);
  return (
    <Glyph
      size={px}
      strokeWidth={strokeWidth}
      aria-hidden={label ? undefined : "true"}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      focusable="false"
      style={{ flexShrink: 0, ...style }}
      {...rest}
    />
  );
}

// One icon per concept. The same action or status uses the same icon on every screen,
// so a user learns each one once.
export const CONCEPT_ICONS = {
  // Screens
  library: Boxes,
  designer: Palette,
  printQueue: Printer,
  import: UploadCloud,
  production: LayoutDashboard,
  verify: BadgeCheck,
  // Global tools
  quickScan: ScanLine,
  search: Search,
  settings: Settings,
  switchToLight: Sun,
  switchToDark: Moon,
  // Actions
  add: Plus,
  close: X,
  edit: Pencil,
  remove: Trash2,
  queue: ListPlus,
  design: Palette,
  duplicate: Copy,
  reprint: RotateCcw,
  refresh: RefreshCw,
  history: History,
  back: ArrowLeft,
  sortAsc: ArrowUp,
  sortDesc: ArrowDown,
  exportExcel: FileSpreadsheet,
  exportCsv: FileText,
  // Equipment and production
  calibrate: Ruler,
  stock: Layers,
  label: Tag,
  barcode: Barcode,
  qrCode: QrCode,
  cutter: Scissors,
  layout: Grid2x2,
  // Status
  printed: CheckCircle2,
  notPrinted: Clock,
  success: CheckCircle2,
  error: CircleX,
  warning: AlertTriangle,
  info: Info,
  pending: Circle,
};

// The icon for each equipment type on screen. The printed sticker uses its own monochrome glyphs
// (src/components/sticker/TypeBadge.jsx), which are not changed here.
export const TYPE_ICONS = {
  Camera,
  Lens: Aperture,
  Lighting: Lightbulb,
  Grip: Wrench,
  Audio: Mic,
  Wireless: Radio,
  "Battery / Power": BatteryCharging,
  Monitor,
  Accessories: Package,
  Other: Package,
};
