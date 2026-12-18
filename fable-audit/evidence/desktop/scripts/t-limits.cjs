const L = require('./lib.cjs'); const { fs, path } = L;
const say = (...a) => console.log(...a);
(async () => {
  let root = L.rootFor('f5-limits');
  let r = await L.launch(root);
  const lim = await r.page.evaluate(async () => {
    const out = {}; const tryIt = async (f) => { try { return await f(); } catch (e) { return 'THREW: ' + String(e.message).slice(0, 120); } };
    out.over50MB = await tryIt(() => window.storage.set('audit_big', 'a'.repeat(50 * 1024 * 1024 + 1)));
    out.nonString = await tryIt(() => window.storage.set('audit_obj', { a: 1 }));
    out.emptyKey = await tryIt(() => window.storage.set('', 'x'));
    out.longKey = await tryIt(() => window.storage.set('k'.repeat(201), 'x'));
    out.protoGet = await tryIt(() => window.storage.get('__proto__'));
    out.ctorGet = await tryIt(() => window.storage.get('constructor'));
    out.toStringGet = await tryIt(() => window.storage.get('toString'));
    out.protoSet = await tryIt(() => window.storage.set('__proto__', '"p"'));
    return out;
  });
  say('[F5] limits:', JSON.stringify(lim));
  const rapid = await r.page.evaluate(async () => {
    const res = await Promise.all(Array.from({ length: 25 }, (_, i) => window.storage.set('audit_rapid_' + i, JSON.stringify(i))));
    const back = await Promise.all(Array.from({ length: 25 }, (_, i) => window.storage.get('audit_rapid_' + i)));
    return { allOk: res.every((x) => x.ok), allBack: back.every((x, i) => x && x.value === String(i)) };
  });
  await r.app.close();
  let disk = JSON.parse(fs.readFileSync(L.store(root), 'utf8'));
  say('[F6] 25 parallel saves:', JSON.stringify(rapid), '| keys on disk:', Object.keys(disk).filter((k) => k.startsWith('audit_rapid_')).length, '| leftover tmp:', fs.readdirSync(path.join(root, 'userdata')).filter((n) => n.includes('.tmp-')).length, '| own __proto__ key on disk:', Object.hasOwn(disk, '__proto__'));

  // PERF: 5,000 items + 2 MB logo, then time single-key saves
  root = L.rootFor('perf-5000');
  r = await L.launch(root);
  const perf = await r.page.evaluate(async () => {
    const items = Array.from({ length: 5000 }, (_, i) => ({ id: 'p' + i, sku: 'PERF-' + String(i).padStart(5, '0'), name: 'Synthetic audit item number ' + i + ' with a realistic long name', category: ['Camera', 'Lens', 'Lighting', 'Grip'][i % 4], qr_url: 'https://babinrentals.com/items/PERF-' + i, isPrinted: i % 2 === 0 }));
    const logo = 'data:image/png;base64,' + 'A'.repeat(Math.ceil((2 * 1024 * 1024 * 4) / 3));
    const settings = { brand: 'Babin Rentals', customLogo: logo };
    const out = {};
    let t = performance.now(); out.itemsSet = await window.storage.set('babin_sticker_items', JSON.stringify(items)); out.itemsMs = Math.round(performance.now() - t);
    t = performance.now(); out.settingsSet = await window.storage.set('babin_sticker_settings', JSON.stringify(settings)); out.settingsMs = Math.round(performance.now() - t);
    out.itemsChars = JSON.stringify(items).length; out.settingsChars = JSON.stringify(settings).length;
    const times = [];
    for (let i = 0; i < 10; i++) { t = performance.now(); await window.storage.set('babin_sticker_theme', JSON.stringify(i % 2 ? 'dark' : 'light')); times.push(Math.round(performance.now() - t)); }
    out.tinySaveMs = times;
    let ls = 'ok'; try { localStorage.setItem('babin_sticker_settings', JSON.stringify(settings)); } catch (e) { ls = e.name; } out.localStorageLogo = ls;
    return out;
  });
  say('\n[PERF] seeded via IPC:', JSON.stringify(perf));
  say('[PERF] files:', L.listStoreFiles(root).join(', '));
  await r.app.close();
  // relaunch with the big store through the real UI: startup + one UI change
  let t0 = Date.now();
  r = await L.launch(root, L.MAIN_WT, { waitMs: 0 });
  await r.page.waitForSelector('[data-testid="save-status"], nav', { timeout: 60000 }).catch(() => {});
  await r.page.waitForFunction(() => document.body.innerText.includes('PERF-00000') || document.body.innerText.includes('5000'), null, { timeout: 60000 }).catch((e) => say('[PERF] library never showed', e.message.split('\n')[0]));
  say('[PERF] launch-to-library-visible ms:', Date.now() - t0, '| ui:', JSON.stringify(await L.uiSummary(r.page)).slice(0, 330));
  const m0 = fs.statSync(L.store(root)).mtimeMs;
  t0 = Date.now();
  await r.page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click();
  let waited = 0; while (fs.statSync(L.store(root)).mtimeMs === m0 && waited < 15000) { await new Promise((x) => setTimeout(x, 20)); waited += 20; }
  say('[PERF] theme click -> save file replaced after ms:', Date.now() - t0);
  // QUIT RACE: change then close the window at once
  const before = JSON.parse(JSON.parse(fs.readFileSync(L.store(root), 'utf8')).babin_sticker_theme);
  await r.page.waitForTimeout(1500);
  await r.page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => /Switch to (dark|light) mode/.test(b.getAttribute('aria-label') || b.title || b.innerText))?.click(); setTimeout(() => window.close(), 0); });
  await new Promise((x) => setTimeout(x, 4000));
  try { await r.app.close(); } catch {}
  let after; try { after = JSON.parse(JSON.parse(fs.readFileSync(L.store(root), 'utf8')).babin_sticker_theme); } catch (e) { after = 'UNREADABLE: ' + e.message; }
  say('[QUIT-RACE big store] theme before:', before, '-> on disk after change+immediate window.close():', after, '| files:', L.listStoreFiles(root).join(', '), '| tmp left:', fs.readdirSync(path.join(root, 'userdata')).filter((n) => n.includes('.tmp-')).join(',') || 'none');

  // QUIT RACE small store
  root = L.rootFor('quit-small');
  r = await L.launch(root);
  await r.page.getByRole('button', { name: /Switch to dark mode/ }).click(); await r.page.waitForTimeout(1200);
  await r.page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => /Switch to light mode/.test(b.getAttribute('aria-label') || b.title || b.innerText))?.click(); setTimeout(() => window.close(), 0); });
  await new Promise((x) => setTimeout(x, 3000)); try { await r.app.close(); } catch {}
  say('[QUIT-RACE small store] expected "light"; on disk:', JSON.parse(fs.readFileSync(L.store(root), 'utf8')).babin_sticker_theme);

  // SECOND INSTANCE
  root = L.rootFor('second-instance');
  r = await L.launch(root);
  const { spawn } = require('node:child_process');
  const child = spawn('C:/Users/use/Documents/GitHub/babin-sticker-studio/node_modules/electron/dist/electron.exe', [path.join(L.SCRATCH, 'esave', 'entry.cjs')], { env: { ...process.env, STICKER_TEST_ROOT: root, STICKER_APP_MAIN: path.join(L.MAIN_WT, 'electron', 'main.cjs'), ELECTRON_START_URL: '' } });
  const code = await new Promise((res) => { const t = setTimeout(() => { child.kill(); res('STILL RUNNING after 10 s (killed)'); }, 10000); child.on('exit', (c) => { clearTimeout(t); res('exited with code ' + c); }); });
  const wins = await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  say('\n[SECOND INSTANCE] second process:', code, '| windows in first instance:', wins);
  await r.app.close();
})().catch((e) => { console.error('RUN FAILED', e); process.exit(1); });
