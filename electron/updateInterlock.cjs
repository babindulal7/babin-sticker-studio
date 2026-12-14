// Main-process-only interlock. Acquisition and release are synchronous, so no
// IPC operation can enter between the idle check and the install lock.
function createUpdateInterlock() {
  let active = 0;
  let installing = false;
  const failedKeys = new Set();

  function beginOperation() {
    if (installing) return null;
    active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active -= 1;
    };
  }

  function recordSaveResult(key, ok) {
    if (ok === true) failedKeys.delete(key);
    else failedKeys.add(key);
  }

  function beginInstall() {
    if (installing || active !== 0 || failedKeys.size !== 0) return null;
    installing = true;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      installing = false;
    };
  }

  return { beginOperation, beginInstall, recordSaveResult, isInstalling: () => installing };
}

module.exports = { createUpdateInterlock };
