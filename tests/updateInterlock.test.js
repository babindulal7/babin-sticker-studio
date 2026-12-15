import { describe, it, expect } from "vitest";
import "./helpers/nodeRequire.js";
import { createUpdateInterlock } from "../electron/updateInterlock.cjs";

describe("main-process update interlock", () => {
  it("blocks installation while any native operation or queued save is active", () => {
    const gate = createUpdateInterlock();
    const print = gate.beginOperation();
    const save = gate.beginOperation();
    expect(gate.beginInstall()).toBeNull();
    print();
    print();
    expect(gate.beginInstall()).toBeNull();
    save();
    expect(gate.beginInstall()).toBeTypeOf("function");
  });

  it("blocks new operations and duplicate installs throughout backup and restart", () => {
    const gate = createUpdateInterlock();
    const unlock = gate.beginInstall();
    expect(gate.isInstalling()).toBe(true);
    expect(gate.beginOperation()).toBeNull();
    expect(gate.beginInstall()).toBeNull();
    unlock();
    expect(gate.isInstalling()).toBe(false);
    expect(gate.beginOperation()).toBeTypeOf("function");
  });

  it("does not unlock a later installation through a stale release callback", () => {
    const gate = createUpdateInterlock();
    const first = gate.beginInstall();
    first();
    const second = gate.beginInstall();
    first();
    expect(gate.isInstalling()).toBe(true);
    second();
    expect(gate.isInstalling()).toBe(false);
  });

  it("requires successful retries of every failed save before installing", () => {
    const gate = createUpdateInterlock();
    gate.recordSaveResult("inventory", false);
    gate.recordSaveResult("settings", false);
    gate.recordSaveResult("queue", true);
    expect(gate.beginInstall()).toBeNull();
    gate.recordSaveResult("settings", true);
    expect(gate.beginInstall()).toBeNull();
    gate.recordSaveResult("inventory", true);
    expect(gate.beginInstall()).toBeTypeOf("function");
  });
});
