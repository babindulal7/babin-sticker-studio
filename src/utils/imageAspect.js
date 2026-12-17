// Width / height of an image given as a data URL, read from its header without loading it. Loading would make the
// first print render depend on timing; the header is enough to size the logo's room. PNG, JPEG and SVG are read;
// anything else returns null, and the caller falls back to the built-in logo's proportions.

function bytesOf(dataUrl) {
  // data:[<mime>][;<param>]*[;base64],<payload>. Parameters such as ;utf8 or ;charset=utf-8 may sit before the comma.
  const s = String(dataUrl ?? "");
  if (!s.startsWith("data:")) return null;
  const comma = s.indexOf(",");
  if (comma < 0) return null;
  const [mime, ...params] = s.slice(5, comma).split(";");
  const payload = s.slice(comma + 1);
  if (params.includes("base64")) {
    const binary = atob(payload);
    return { mime, bytes: Uint8Array.from(binary, (c) => c.charCodeAt(0)), text: null };
  }
  let text;
  try {
    text = decodeURIComponent(payload);
  } catch {
    text = payload;
  }
  return { mime, bytes: null, text };
}

function pngSize(bytes) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || !signature.every((b, i) => bytes[i] === b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function jpegSize(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    // Markers with no length field: fill, start of image, end of image, and restart markers.
    if (marker === 0xd8 || marker === 0x01 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = view.getUint16(i + 2);
    const isStartOfFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) return { height: view.getUint16(i + 5), width: view.getUint16(i + 7) };
    i += 2 + length;
  }
  return null;
}

function svgSize(text) {
  if (!text) return null;
  const viewBox = /viewBox\s*=\s*["']\s*([-\d.eE+]+)[\s,]+([-\d.eE+]+)[\s,]+([\d.eE+]+)[\s,]+([\d.eE+]+)/.exec(text);
  if (viewBox) return { width: Number(viewBox[3]), height: Number(viewBox[4]) };
  const width = /<svg[^>]*\swidth\s*=\s*["']\s*([\d.]+)/.exec(text);
  const height = /<svg[^>]*\sheight\s*=\s*["']\s*([\d.]+)/.exec(text);
  if (width && height) return { width: Number(width[1]), height: Number(height[1]) };
  return null;
}

/** The width / height of the image a data URL holds, or null when its size cannot be read from the header. */
export function dataUrlImageAspect(dataUrl) {
  // A malformed payload (bad base64, a truncated header) means the size cannot be read: null, never a throw in render.
  try {
    return readImageAspect(dataUrl);
  } catch {
    return null;
  }
}

function readImageAspect(dataUrl) {
  const parsed = bytesOf(dataUrl);
  if (!parsed) return null;
  let size = null;
  if (parsed.mime === "image/png" && parsed.bytes) size = pngSize(parsed.bytes);
  else if (parsed.mime === "image/jpeg" && parsed.bytes) size = jpegSize(parsed.bytes);
  else if (parsed.mime === "image/svg+xml") size = svgSize(parsed.text ?? new TextDecoder().decode(parsed.bytes));
  if (!size) return null;
  const aspect = size.width / size.height;
  return Number.isFinite(aspect) && aspect > 0 ? aspect : null;
}
