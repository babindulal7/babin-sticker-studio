import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CalibrationPanel } from "../src/components/calibration/CalibrationPanel.jsx";
import { STORE_KEYS } from "../src/config/tokens.js";

// Printer wizard: a second Save, or a Reset, must not apply the measurements typed for the last save again.
// This repo has no DOM test library, so the wizard runs on a small hook runtime that stands in for React's
// useState, useEffect, useMemo and useId. The test presses the wizard's buttons through their props, re-renders
// after each change, and reads what the wizard wrote to the saved printer profiles.

const hooks = vi.hoisted(() => {
  const state = { cells: [], index: 0, effects: [], dirty: false };
  return {
    state,
    useState(init) {
      const i = state.index++;
      if (!(i in state.cells)) state.cells[i] = { value: typeof init === "function" ? init() : init };
      const cell = state.cells[i];
      const set = (next) => {
        const value = typeof next === "function" ? next(cell.value) : next;
        if (!Object.is(value, cell.value)) {
          cell.value = value;
          state.dirty = true;
        }
      };
      return [cell.value, set];
    },
    useEffect(effect, deps) {
      const i = state.index++;
      const prev = state.cells[i];
      if (prev && deps.every((d, k) => Object.is(d, prev.deps[k]))) return;
      state.cells[i] = { deps };
      state.effects.push(() => {
        prev?.cleanup?.();
        state.cells[i].cleanup = effect();
      });
    },
    useMemo(make, deps) {
      const i = state.index++;
      const prev = state.cells[i];
      if (prev && deps.every((d, k) => Object.is(d, prev.deps[k]))) return prev.value;
      const value = make();
      state.cells[i] = { deps, value };
      return value;
    },
    useId() {
      state.index++;
      return ":g1:";
    },
  };
});

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal()),
  useState: hooks.useState,
  useEffect: hooks.useEffect,
  useMemo: hooks.useMemo,
  useId: hooks.useId,
}));

const PROPS = { settings: {}, paperSize: "A4" };
let saved; // stands in for window.localStorage: key -> JSON text
let tree; // the element tree the wizard rendered last

function renderWizard() {
  hooks.state.dirty = false;
  hooks.state.index = 0;
  tree = CalibrationPanel(PROPS);
  for (const run of hooks.state.effects.splice(0)) run();
}

// Waits for the async saved-profile reads and writes, re-rendering whenever state changed.
async function settle() {
  for (let turn = 0; turn < 20; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (!hooks.state.dirty && hooks.state.effects.length === 0) return;
    renderWizard();
  }
  throw new Error("The wizard did not settle");
}

async function act(fn) {
  fn();
  await settle();
}

function findAll(match, node, hits = []) {
  if (Array.isArray(node)) {
    for (const child of node) findAll(match, child, hits);
  } else if (node && typeof node === "object" && node.props) {
    if (match(node.props)) hits.push(node.props);
    findAll(match, node.props.children, hits);
  }
  return hits;
}

function find(match) {
  const hits = findAll(match, tree);
  if (hits.length !== 1) throw new Error(`Expected one matching element, found ${hits.length}`);
  return hits[0];
}

async function mountWizard() {
  renderWizard();
  await settle();
}

async function goToStep(n) {
  const stepButtons = findAll((p) => p.className === "prod-cal-step", tree);
  await act(() => stepButtons[n].onClick());
}

async function type(id, value) {
  await act(() => find((p) => p.id === id).onChange(value));
}

// A disabled button does nothing, as in the browser.
async function press(label) {
  const button = find((p) => p.children === label);
  if (button.disabled) return;
  await act(() => button.onClick());
}

function savedA4() {
  const store = JSON.parse(saved.get(STORE_KEYS.printerCalibration));
  return store.profiles.find((p) => p.id === store.active.a4);
}

// Types a 101 mm across ruler and a 100 mm down ruler: the printer prints the page 1% too big across.
async function measureRulers() {
  await goToStep(2);
  await type("cal-rx", "101");
  await type("cal-ry", "100");
}

describe("printer wizard: the measurements are used once", () => {
  beforeEach(() => {
    saved = new Map();
    hooks.state.cells = [];
    hooks.state.effects = [];
    hooks.state.dirty = false;
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, value),
      },
      dispatchEvent: () => true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("a second Save does not apply the same measurements again", async () => {
    await mountWizard();
    await measureRulers();
    await goToStep(4);
    await press("Save correction");
    expect(savedA4().version).toBe(2);
    expect(savedA4().scaleX).toBe(0.9901);

    await press("Save correction"); // nothing new was measured since the save
    expect(savedA4().scaleX).toBe(0.9901);
    expect(savedA4().version).toBe(2);

    await goToStep(2);
    expect(find((p) => p.id === "cal-rx").value).toBe("");
    await goToStep(4);
    expect(find((p) => p.children === "Save correction").disabled).toBe(true);
  });

  it("Reset to no correction clears the measurements too", async () => {
    await mountWizard();
    await measureRulers();
    await goToStep(4);
    await press("Save correction");
    await goToStep(2);
    await type("cal-rx", "101");
    await goToStep(4);
    await press("Reset to no correction");
    const confirm = find((p) => p.title === "Reset to no correction?");
    expect(confirm.isOpen).toBe(true);
    await act(() => confirm.onConfirm());
    expect(savedA4()).toMatchObject({ version: 3, scaleX: 1 });
    await goToStep(2);
    expect(find((p) => p.id === "cal-rx").value).toBe("");
  });
});
