// A minimal stand-in for an SVG DOM node, enough for JsBarcode's SVG renderer, serialised to markup.
export function fakeSvgDocument() {
  const make = (tag) => {
    const node = {
      nodeName: tag,
      tagName: tag,
      attributes: {},
      childNodes: [],
      style: {},
      get firstChild() {
        return node.childNodes[0] || null;
      },
      setAttribute(k, v) {
        node.attributes[k] = String(v);
      },
      getAttribute(k) {
        return k in node.attributes ? node.attributes[k] : null;
      },
      hasAttribute(k) {
        return k in node.attributes;
      },
      appendChild(child) {
        node.childNodes.push(child);
        return child;
      },
      removeChild(child) {
        node.childNodes = node.childNodes.filter((c) => c !== child);
        return child;
      },
    };
    return node;
  };
  const doc = {
    createElementNS: (_ns, tag) => make(tag),
    createElement: (tag) => make(tag),
    createTextNode: (text) => ({ nodeName: "#text", text }),
  };
  const serialize = (n) =>
    n.nodeName === "#text"
      ? n.text
      : `<${n.nodeName}${Object.entries(n.attributes)
          .map(([k, v]) => ` ${k}="${v}"`)
          .join("")}>${n.childNodes.map(serialize).join("")}</${n.nodeName}>`;
  return { doc, svg: make("svg"), serialize };
}
