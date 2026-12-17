// What each reset button in App Settings changes. Business details, the uploaded logo, the QR link and the saved
// calibration are in neither list, so no reset can touch them.
import { DEFAULT_SETTINGS } from "../config/tokens.js";

export const STICKER_DEFAULT_KEYS = Object.freeze([
  "defaultTheme",
  "defaultCodeType",
  "logoPlacement",
  "fontScale",
  "showPhone",
  "showCategoryBadge",
  "showIfFound",
  "codeOnSmallLabels",
]);

export const PRINT_DEFAULT_KEYS = Object.freeze(["paperSize", "cutterBleedMm", "cutterGapMm", "showCutMarks"]);

/** A copy of the settings with only the listed keys back at the app's defaults. */
export function resetSettings(settings, keys) {
  return { ...settings, ...Object.fromEntries(keys.map((key) => [key, DEFAULT_SETTINGS[key]])) };
}
