import { Aperture, BatteryCharging, Camera, Lightbulb, Mic, Monitor, Package, Radio, Wrench } from "lucide-react";

// One icon system for the whole app. Every line icon takes its size and stroke from here,
// so an icon always reads at the same weight as the text beside it.

// Sizes follow the text they sit beside: xs with 12px text, sm with 13px (the default), md in toolbars,
// lg for empty states and headings, nav for the navigation (sidebar, rail, bottom bar), xl for hero art.
export const ICON_SIZE = { xs: 12, sm: 14, md: 16, lg: 20, nav: 20, xl: 32 };

// One stroke weight for every UI icon (lucide's own default). Navigation icons pass 1.5 explicitly.
export const ICON_STROKE = 2;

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
