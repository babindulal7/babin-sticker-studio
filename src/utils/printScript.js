// The script a browser-printed document runs to start its own print. The app's Content-Security-Policy allows this
// exact text by hash (vite.config.js computes the hash from this module), and that policy also covers the print
// window, because a window opened from the app inherits it. The script reads its options from the document body
// (data-auto-close), so every document carries the same text and the hash never changes between documents.
export const AUTO_PRINT_SCRIPT = `(function() {
  var printed = false;
  async function runPrint() {
    if (printed) return;
    printed = true;
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      var imgs = Array.from(document.images);
      await Promise.all(imgs.map(function(img) {
        if (img.complete) return Promise.resolve();
        return new Promise(function(resolve) {
          img.onload = img.onerror = resolve;
        });
      }));
    } catch (e) {}

    // Allow two rendering frames for SVG and styles to settle
    requestAnimationFrame(function() {
      requestAnimationFrame(function() {
        window.focus();
        try {
          window.print();
        } catch (err) {
          console.error("Print failed:", err);
        }
      });
    });
  }

  window.addEventListener('load', runPrint);
  if (document.readyState === 'complete') {
    runPrint();
  }

  window.addEventListener('afterprint', function() {
    if (document.body.dataset.autoClose !== '1') return;
    setTimeout(function() { window.close(); }, 300);
  });
})();`;
