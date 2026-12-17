const L = require("./lib.cjs");
const fs = require("fs");
(async () => {
  const browser = await L.launch();
  const queue = [
    { item: { id: "a1", sku: "CAM-FX3-01", name: "Sony FX3 Body", category: "Camera" }, templateId: "t3", qty: 2, options: { theme: "light", codeType: "qr" } },
  ];
  const { page, consoleMsgs, context } = await L.openApp(browser, { queue });
  await page.screenshot({ path: L.OUT + "/r2-smoke-app.png" });
  console.log(JSON.stringify(await L.status(page), null, 1));
  const html = await L.capturePrint(page);
  console.log("html", html && html.length, JSON.stringify(await L.status(page)));
  console.log(consoleMsgs);
  if (html) {
    fs.writeFileSync(L.OUT + "/r2-smoke-print.html", html);
    const a = await L.analyzeDoc(browser, html, { name: "r2-smoke", saveShots: true });
    console.log(JSON.stringify(a, null, 1).slice(0, 6000));
  }
  console.log(await page.evaluate(() => Object.keys(localStorage)));
  await browser.close();
})();
