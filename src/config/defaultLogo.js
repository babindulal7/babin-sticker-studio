// Babin Rentals Default Logo (Embedded Valid SVG Data URI)
export const DEFAULT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 52" fill="none">
  <rect x="2" y="2" width="48" height="48" rx="10" fill="#D71920"/>
  <circle cx="26" cy="26" r="14" stroke="#FFFFFF" stroke-width="3" fill="none"/>
  <circle cx="26" cy="26" r="6" fill="#FFFFFF"/>
  <path d="M26 12v4M26 36v4M12 26h4M36 26h4" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
  <text x="58" y="27" fill="#FFFFFF" font-family="'JetBrains Mono', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="19" letter-spacing="1">BABIN</text>
  <text x="58.5" y="44" fill="#D71920" font-family="'JetBrains Mono', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="800" font-size="11" letter-spacing="3.5">RENTALS</text>
</svg>`;

// The same mark with its BABIN wordmark in the default text ink, for light paper (the Brand Kit "dark" variant).
// The red tile, its white symbol and the RENTALS wordmark keep their colours: the symbol already reads on the tile.
export const DEFAULT_LOGO_DARK_SVG = DEFAULT_LOGO_SVG.replace(/(<text[^>]*?)fill="#FFFFFF"/, '$1fill="#111827"');

export const DEFAULT_LOGO_WHITE = `data:image/svg+xml;utf8,${encodeURIComponent(DEFAULT_LOGO_SVG)}`;
export const DEFAULT_LOGO_DARK = `data:image/svg+xml;utf8,${encodeURIComponent(DEFAULT_LOGO_DARK_SVG)}`;
export default DEFAULT_LOGO_WHITE;
