import React from "react";

// Monochrome gear icons on a 24-unit grid. Solid shapes print crisply.
// Every icon draws in currentColor, so the badge decides the colour: paper on ink.
// Holes are cut with evenodd. Shapes inside one path never overlap, so the holes stay holes.
const ICONS = {
  Camera: () => (
    <>
      <path
        fillRule="evenodd"
        d="M4.5 7H19.5A2.5 2.5 0 0 1 22 9.5V17.5A2.5 2.5 0 0 1 19.5 20H4.5A2.5 2.5 0 0 1 2 17.5V9.5A2.5 2.5 0 0 1 4.5 7Z M7.8 13.5A4.2 4.2 0 1 0 16.2 13.5A4.2 4.2 0 1 0 7.8 13.5Z M10.2 13.5A1.8 1.8 0 1 0 13.8 13.5A1.8 1.8 0 1 0 10.2 13.5Z"
      />
      <path d="M8 7V5.5A1 1 0 0 1 9 4.5H15A1 1 0 0 1 16 5.5V7Z" />
    </>
  ),
  Lens: () => (
    <path
      fillRule="evenodd"
      d="M2.5 12A9.5 9.5 0 1 0 21.5 12A9.5 9.5 0 1 0 2.5 12Z M5 12A7 7 0 1 0 19 12A7 7 0 1 0 5 12Z M8.4 12A3.6 3.6 0 1 0 15.6 12A3.6 3.6 0 1 0 8.4 12Z"
    />
  ),
  Lighting: () => (
    <>
      <path d="M12 2.5A7 7 0 0 0 8 15.2V17A1.5 1.5 0 0 0 9.5 18.5H14.5A1.5 1.5 0 0 0 16 17V15.2A7 7 0 0 0 12 2.5Z" />
      <rect x="9.5" y="20" width="5" height="1.8" rx="0.9" />
    </>
  ),
  Grip: () => (
    <>
      <circle cx="12" cy="6.2" r="2.6" />
      <path
        d="M12 8.6L5.5 21M12 8.6L18.5 21M12 8.6V22"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  ),
  Audio: () => (
    <>
      <rect x="8.75" y="2.5" width="6.5" height="11.5" rx="3.25" />
      <path
        d="M5.5 10.5A6.5 6.5 0 0 0 18.5 10.5M12 17V21M8.5 21H15.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  ),
  Wireless: () => (
    <>
      <circle cx="12" cy="16" r="2.2" />
      <path
        d="M8.46 12.46A5 5 0 0 1 15.54 12.46M5.64 9.64A9 9 0 0 1 18.36 9.64M2.81 6.81A13 13 0 0 1 21.19 6.81"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  ),
  "Battery / Power": () => (
    <>
      <path
        fillRule="evenodd"
        d="M4.5 7H17.5A2 2 0 0 1 19.5 9V15A2 2 0 0 1 17.5 17H4.5A2 2 0 0 1 2.5 15V9A2 2 0 0 1 4.5 7Z M12.6 8.6L8.4 12.6H11.4L10.6 15.4L14.8 11.4H11.8Z"
      />
      <rect x="19.5" y="10" width="2.5" height="4" rx="0.8" />
    </>
  ),
  Monitor: () => (
    <>
      <path
        fillRule="evenodd"
        d="M4 4H20A2 2 0 0 1 22 6V14A2 2 0 0 1 20 16H4A2 2 0 0 1 2 14V6A2 2 0 0 1 4 4Z M4.8 6.8H19.2V13.2H4.8Z"
      />
      <path d="M10.5 16H13.5V18.5H10.5Z" />
      <path d="M7 18.5H17V21H7Z" />
    </>
  ),
  Accessories: () => (
    <>
      <rect x="8.5" y="2.5" width="2" height="6.5" rx="0.6" />
      <rect x="13.5" y="2.5" width="2" height="6.5" rx="0.6" />
      <rect x="5" y="9" width="14" height="8" rx="2.5" />
      <path
        d="M12 17V19.5Q12 21.5 14 21.5H17"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  ),
  Other: () => (
    <>
      <rect x="2" y="4" width="20" height="4.2" rx="1" />
      <path
        fillRule="evenodd"
        d="M3.5 9.2H20.5V20.5A1 1 0 0 1 19.5 21.5H4.5A1 1 0 0 1 3.5 20.5Z M10 12.8H14V14.6H10Z"
      />
    </>
  ),
  Cable: () => (
    <>
      <path
        fillRule="evenodd"
        d="M12 3.5A3 3 0 1 0 12 9.5A3 3 0 1 0 12 3.5Z M12 5.5A1.5 1.5 0 1 0 12 7.5A1.5 1.5 0 1 0 12 5.5Z"
      />
      <path d="M12 9.5V20M8 16H16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  "Cables & Connectivity": () => ICONS.Cable(),
  Cables: () => ICONS.Cable(),
  Adapter: () => ICONS.Accessories(),
  Case: () => ICONS.Grip(),
  Gimbal: () => ICONS.Camera(),
  Light: () => ICONS.Lighting(),
  Tripod: () => ICONS.Grip(),
  "Wireless Video": () => ICONS.Wireless(),
  Battery: () => ICONS["Battery / Power"](),
  "V-Mount Battery": () => ICONS["Battery / Power"](),
};

export const TYPE_ICON_KEYS = Object.keys(ICONS);

// A knocked-out badge: a solid square in the sticker's ink with the icon cut out in its paper colour.
export function TypeBadge({ type, size, ink, paper }) {
  const Icon = ICONS[type] || ICONS.Other;
  const glyph = size * 0.66;
  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        background: ink,
        color: paper,
        borderRadius: size * 0.22,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg
        viewBox="0 0 24 24"
        width={glyph}
        height={glyph}
        fill="currentColor"
        focusable="false"
        style={{ display: "block" }}
      >
        <Icon />
      </svg>
    </div>
  );
}
