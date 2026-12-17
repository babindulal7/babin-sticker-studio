// Random ids for new records (styles, layout drafts). crypto.randomUUID exists only in a secure context,
// which is https or localhost. A page opened over plain http on a LAN address, such as an iPhone on the
// Wi-Fi, has crypto.getRandomValues but no randomUUID. This keeps the same v4 format and never throws.

export function randomUuid() {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  if (typeof c?.getRandomValues === "function") {
    const b = c.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; // version 4
    b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  // No Web Crypto at all. Ids only need to be unique on this device, not secret.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
