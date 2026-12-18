const { launch, MAIN } = require("./lib.cjs");
(async () => {
  const b = await launch();
  const p = await (await b.newContext()).newPage();
  const bad = [];
  p.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.url()); });
  await p.goto(MAIN, { waitUntil: "networkidle" });
  console.log(JSON.stringify({ bad, title: await p.title(), brandWord: await p.locator(".app-brand-word").innerText() }));
  await b.close();
})();
