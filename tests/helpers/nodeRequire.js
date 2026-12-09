// The electron/*.cjs files use require("node:..."). When the tests are bundled into one ES module
// (the local test runner does this), require() does not exist, so provide Node's own here.
// Import this file before any electron/*.cjs file. Under vitest it changes nothing.
import { createRequire } from "node:module";

if (typeof globalThis.require === "undefined") {
  globalThis.require = createRequire(import.meta.url);
}
