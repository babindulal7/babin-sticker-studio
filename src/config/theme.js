import { FONT_FACE_CSS, FONT_FAMILY } from "./fonts.js";

// Colours for the app screens. Printed stickers use their own fixed colours.
const LIGHT = {
  bg: "#F6F6F4", "bg-subtle": "#FFFFFF", card: "#FFFFFF", surface: "#FFFFFF", surface2: "#FFFFFF",
  control: "#EFEFEC", control2: "#E4E4E0", canvas: "#EAEAE6", dot: "#CFCFC9",
  border: "#DEDED9", "border-hover": "#C4C4BE", text: "#161618", muted: "#5F5F66", disabled: "#A8A8AE",
  wash: "rgba(0,0,0,0.05)", red: "#C8141B", "red-dim": "#8B0F13", accent: "#C81E30", orange: "#B45F06",
  yellow: "#8A6100", gray: "#5C636E", green: "#137A41", cyan: "#0B7285", blue: "#1C62C4", purple: "#6D3FD1",
  "tint-green": "#E6F4EB", "tint-blue": "#E7F0FC", "tint-red": "#FCEAEB", "tint-amber": "#FDF3DC",
};
const DARK = {
  bg: "#0F0F0F", "bg-subtle": "#141414", card: "#111111", surface: "#141414", surface2: "#181818",
  control: "#202020", control2: "#2A2A2A", canvas: "#080808", dot: "#1E1E1E",
  border: "#262626", "border-hover": "#383838", text: "#F4F4F2", muted: "#9A9AA1", disabled: "#555555",
  wash: "rgba(255,255,255,0.07)", red: "#D71920", "red-dim": "#8B0F13", accent: "#E23142", orange: "#F28C28",
  yellow: "#F5C542", gray: "#8A8F98", green: "#32D074", cyan: "#24C7DB", blue: "#4C94F5", purple: "#9D75F8",
  "tint-green": "#16261B", "tint-blue": "#17222F", "tint-red": "#2B1618", "tint-amber": "#2A1D0B",
};

const vars = (set) => Object.entries(set).map(([k, v]) => `--${k}:${v};`).join("");

export const APP_CSS = `${FONT_FACE_CSS}
:root{color-scheme:light;${vars(LIGHT)}}
:root[data-theme="dark"]{color-scheme:dark;${vars(DARK)}}
html,body,#root{margin:0;height:100%}
body{background:var(--bg);color:var(--text);font-family:${FONT_FAMILY};-webkit-font-smoothing:antialiased}
button,input,select,textarea,kbd{font-family:inherit}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--blue);outline-offset:1px}
`;

/** Saved choice wins, otherwise follow the computer's setting. */
export function initialAppTheme(saved) {
  if (saved === "light" || saved === "dark") return saved;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
