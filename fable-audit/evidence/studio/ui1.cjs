const NM = 'C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules';
const { chromium } = require(NM + '/playwright');
const OUT = 'C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_DESIGN_STUDIO_PROOFS';
const port = process.argv[2] || '4400';
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe' });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1');
    localStorage.setItem('babin_sticker_items', JSON.stringify([
      { id: 'i1', name: 'Sony FX3 Body', sku: 'CAM-FX3-01', category: 'Camera', quantity: 1 },
      { id: 'i2', name: 'Aputure LS 600d Pro Daylight LED Light Kit with Fresnel F10', sku: 'LGT-APT-600D-PRO-KIT-2026-A01', category: 'Lighting', quantity: 3 },
      { id: 'i3', name: 'Sigma 24-70mm f2.8 Art', sku: 'LNS-SIG-2470', category: 'Lens', quantity: 1 }]));
    localStorage.setItem('babin_sticker_page', JSON.stringify('designer')); } });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/ui-${port}-00-first.png` });
  console.log(await page.evaluate(() => ({ keys: Object.keys(localStorage), txt: document.body.innerText.slice(0, 1500) })));
  await browser.close();
})();
