import React, { act } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { QrScanModal } from "../src/components/library/QrScanModal.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";

// The real Modal wires a focus trap and scroll lock through a full browser DOM. These tests exercise the
// camera path inside QrScanModal, so the dialog is reduced to a plain wrapper around its children and footer.
vi.mock("../src/components/common/Modal.jsx", async () => {
  const React = await import("react");
  return {
    Modal: ({ isOpen, children, footer }) => (isOpen ? React.createElement("div", null, children, footer) : null),
  };
});

const ITEMS = [
  {
    id: "fx3-1",
    sku: "CAM-FX3-01",
    name: "Sony FX3",
    category: "Camera",
    qrToken: "7Kp4mN9xQ2aB",
    entityType: "equipment_unit",
  },
];

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

// react-dom only needs a small set of DOM operations, plus a root container that receives click events.
// The repo has no DOM test environment, so this stand-in implements just those operations.
class FakeNode {
  constructor(nodeType, ownerDocument) {
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.childNodes = [];
    this.listeners = [];
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling() {
    const siblings = this.parentNode ? this.parentNode.childNodes : [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  get textContent() {
    return this.childNodes.map((child) => child.textContent).join("");
  }
  set textContent(value) {
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    if (value !== "" && value != null) this.appendChild(this.ownerDocument.createTextNode(String(value)));
  }
  appendChild(child) {
    return this.insertBefore(child, null);
  }
  insertBefore(child, before) {
    if (child.parentNode) child.parentNode.removeChild(child);
    const index = before ? this.childNodes.indexOf(before) : -1;
    if (index === -1) this.childNodes.push(child);
    else this.childNodes.splice(index, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child) {
    this.childNodes = this.childNodes.filter((node) => node !== child);
    child.parentNode = null;
    return child;
  }
  addEventListener(type, listener, options) {
    this.listeners.push({ type, listener, capture: options === true || Boolean(options?.capture) });
  }
  removeEventListener(type, listener) {
    this.listeners = this.listeners.filter((entry) => entry.type !== type || entry.listener !== listener);
  }
}

class FakeText extends FakeNode {
  constructor(text, ownerDocument) {
    super(TEXT_NODE, ownerDocument);
    this.nodeValue = text;
  }
  get textContent() {
    return this.nodeValue;
  }
  set textContent(value) {
    this.nodeValue = String(value);
  }
}

class FakeElement extends FakeNode {
  constructor(tagName, ownerDocument) {
    super(ELEMENT_NODE, ownerDocument);
    this.nodeName = tagName;
    this.tagName = tagName.toUpperCase();
    this.namespaceURI = "http://www.w3.org/1999/xhtml";
    this.attributes = new Map();
    this.style = {};
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  hasAttribute(name) {
    return this.attributes.has(name);
  }
  removeAttribute(name) {
    this.attributes.delete(name);
  }
  focus() {}
}

// play() outcome for the next video that plays. Tests replace it to simulate a blocked playback.
let playOutcome = () => Promise.resolve();

// A browser reports readyState 2 (HAVE_CURRENT_DATA) once a stream is attached, and 0 before that.
class FakeVideo extends FakeElement {
  constructor(ownerDocument) {
    super("video", ownerDocument);
    this.srcObject = null;
    this.playCount = 0;
  }
  get readyState() {
    return this.srcObject ? 2 : 0;
  }
  play() {
    this.playCount += 1;
    return playOutcome();
  }
}

function createFakeDocument() {
  const doc = {
    activeElement: null,
    createElement: (tagName) => (tagName === "video" ? new FakeVideo(doc) : new FakeElement(tagName, doc)),
    createElementNS: (_namespace, tagName) => doc.createElement(tagName),
    createTextNode: (text) => new FakeText(text, doc),
    addEventListener() {},
    removeEventListener() {},
  };
  return doc;
}

// Dispatches a click the way a browser does: capture listeners from the root down, then bubble listeners up.
function dispatchClick(target) {
  const path = [];
  for (let node = target; node; node = node.parentNode) path.unshift(node);
  const event = {
    type: "click",
    target,
    button: 0,
    bubbles: true,
    cancelable: true,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {},
    stopImmediatePropagation() {},
  };
  const run = (node, capture) => {
    for (const entry of [...node.listeners]) {
      if (entry.type === "click" && entry.capture === capture) {
        event.currentTarget = node;
        entry.listener(event);
      }
    }
  };
  path.forEach((node) => run(node, true));
  [...path].reverse().forEach((node) => run(node, false));
}

function findElements(root, predicate) {
  const hits = [];
  const visit = (node) => {
    if (node.nodeType === ELEMENT_NODE && predicate(node)) hits.push(node);
    node.childNodes.forEach((child) => visit(child));
  };
  visit(root);
  return hits;
}

// The scanner reads frames through this detector. Each detect() call records the element it was given.
let detectedFrames = [];
class FakeBarcodeDetector {
  constructor(options) {
    this.options = options;
  }
  async detect(video) {
    detectedFrames.push(video);
    return [{ rawValue: "CAM-FX3-01" }];
  }
}

const mediaDevices = { getUserMedia: null };
let fakeDocument;
let createRoot;
let container;
let root;
let stream;

function makeStream() {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  return { tracks, getTracks: () => tracks };
}

const stopCounts = () => stream.tracks.map((track) => track.stop.mock.calls.length);
const videoElement = () => findElements(container, (node) => node.nodeName === "video")[0] ?? null;
const buttonLabelled = (label) =>
  findElements(container, (node) => node.nodeName === "button" && node.textContent === label)[0] ?? null;
const textOfTestId = (id) => findElements(container, (node) => node.getAttribute("data-testid") === id)[0]?.textContent;

async function renderModal() {
  await act(async () => {
    root.render(
      <QrScanModal
        isOpen
        onClose={() => {}}
        items={ITEMS}
        settings={DEFAULT_SETTINGS}
        onViewEquipment={() => {}}
        showToast={() => {}}
      />
    );
  });
}

function clickLabelled(label) {
  const button = buttonLabelled(label);
  if (!button) throw new Error(`No button labelled "${label}"`);
  return act(async () => {
    dispatchClick(button);
  });
}

describe("QrScanModal camera scanner: the stream is attached once the video has mounted", () => {
  beforeAll(async () => {
    fakeDocument = createFakeDocument();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("document", fakeDocument);
    vi.stubGlobal("window", {
      document: fakeDocument,
      event: undefined,
      HTMLIFrameElement: class HTMLIFrameElement {},
      BarcodeDetector: FakeBarcodeDetector,
      addEventListener() {},
      removeEventListener() {},
    });
    vi.stubGlobal("navigator", { userAgent: "dom-test-stand-in", onLine: true, mediaDevices });
    ({ createRoot } = await import("react-dom/client"));
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    stream = makeStream();
    detectedFrames = [];
    playOutcome = () => Promise.resolve();
    mediaDevices.getUserMedia = vi.fn(async () => stream);
    container = fakeDocument.createElement("div");
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    vi.useRealTimers();
  });

  it("attaches the camera stream to the preview and plays it once the video mounts", async () => {
    await renderModal();
    await clickLabelled("Use camera scanner");

    expect(mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    const video = videoElement();
    expect(video).not.toBeNull();
    expect(video.srcObject).toBe(stream);
    expect(video.playCount).toBe(1);
  });

  it("passes the first code the detector reads from the live preview to the scan result", async () => {
    await renderModal();
    await clickLabelled("Use camera scanner");
    const video = videoElement();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(detectedFrames.length).toBeGreaterThan(0);
    expect(detectedFrames[0]).toBe(video);
    expect(textOfTestId("qr-scan-sku")).toBe("CAM-FX3-01");
    expect(textOfTestId("qr-scan-name")).toBe("Sony FX3");
    expect(stopCounts()).toEqual([1, 1]);
    expect(videoElement()).toBeNull();
  });

  it("Stop camera stops every track and removes the preview", async () => {
    await renderModal();
    await clickLabelled("Use camera scanner");
    await clickLabelled("Stop camera");

    expect(stopCounts()).toEqual([1, 1]);
    expect(videoElement()).toBeNull();
    expect(buttonLabelled("Use camera scanner")).not.toBeNull();
  });

  it("shows the camera error and stops every track when play() rejects", async () => {
    playOutcome = () => Promise.reject(new Error("Playback was blocked"));
    await renderModal();
    await clickLabelled("Use camera scanner");

    const alerts = findElements(
      container,
      (node) => node.getAttribute("role") === "status" && node.textContent.includes("Playback was blocked")
    );
    expect(alerts.length).toBeGreaterThan(0);
    expect(stopCounts()).toEqual([1, 1]);
    expect(videoElement()).toBeNull();
  });
});
