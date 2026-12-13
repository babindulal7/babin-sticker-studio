// Layout bands. These are the only two widths the app uses (the OS bands, 768 and 1280).
// CSS uses the same literals: (max-width:767px) phone, (min-width:768px) and (max-width:1279px) tablet.
export const BP_PHONE = 768; // below: phone
export const BP_DESKTOP = 1280; // at or above: desktop

/** Navigation mode for a viewport width: "bar" (phone), "rail" (tablet, or a collapsed desktop), "full". */
export function navModeFor(width, collapsed = false) {
  if (width < BP_PHONE) return "bar";
  if (width < BP_DESKTOP || collapsed) return "rail";
  return "full";
}

export const isPhoneWidth = (w) => w < BP_PHONE;
export const isCompactWidth = (w) => w < BP_DESKTOP; // replaces the old isMobile (<=900)
