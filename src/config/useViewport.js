import { useEffect, useState } from "react";
import { isCompactWidth, isPhoneWidth, navModeFor } from "./breakpoints.js";

// Width used when there is no window (server rendering in tests): the desktop band.
const SSR_WIDTH = 1280;

/**
 * The current viewport width and the layout flags derived from it.
 * Safe to render on the server: `window` is only read inside the lazy initial state and an effect.
 * @param {boolean} [collapsed] a collapsed desktop sidebar uses the rail
 */
export function useViewport(collapsed = false) {
  const [width, setWidth] = useState(() => (typeof window !== "undefined" ? window.innerWidth : SSR_WIDTH));
  useEffect(() => {
    const handleResize = () => setWidth(window.innerWidth);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  return {
    width,
    isPhone: isPhoneWidth(width),
    isCompact: isCompactWidth(width),
    navMode: navModeFor(width, collapsed),
  };
}

export default useViewport;
