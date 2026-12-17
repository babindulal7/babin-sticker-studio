// Failure cases for the desktop save file, on main f621d49, disposable profiles only.
const L = require('./lib.cjs'); const { fs } = L;
const say = (...a) => console.log(...a);
async function seed(root, extra = {}) {
  // one clean run so a real store, a .bak and localStorage exist
  const { app, page } = await L.launch(root);
  await page.evaluate(async (extra) => {
    const items = [{ id: 'a1', sku: 'AUD-001', name: 'Audit item one', category: 'Camera' }, { id: 'a2', sku: 'AUD-002', name: 'Audit item two', category: 'Lens' }];
    await window.storage.set('babin_sticker_items', JSON.stringify(items));
    localStorage.setItem('babin_sticker_items', JSON.stringify(items));
    for (const [k, v] of Object.entries(extra)) await window.storage.set(k, v);
    await window.storage.set('audit_marker', '"second-last"');
    await window.storage.set('audit_marker', '"last"');
  }, extra);
  await app.close();
}
async function reopen(root, label) {
  const { app, page, errors, logs } = await L.launch(root);
  const ui = await L.uiSummary(page);
  const got = await page.evaluate(async () => ({ items: await window.storage.get('babin_sticker_items'), marker: await window.storage.get('audit_marker') }));
  const libCount = await page.evaluate(() => document.body.innerText.includes('AUD-001'));
  say(label, 'files:', L.listStoreFiles(root).join(', '));
  say(label, 'ui:', JSON.stringify(ui));
  say(label, 'storage.get items:', JSON.stringify(got.items)?.slice(0, 160), '| marker:', JSON.stringify(got.marker), '| AUD-001 visible:', libCount);
  say(label, 'main log:', L.mainLogs(logs));
  say(label, 'renderer:', errors.filter((e) => !/Content-Security/.test(e)).join(' || ').slice(0, 400) || 'none (besides CSP warning)');
  return { app, page };
}
(async () => {
  // F1 truncated main, good .bak
  let root = L.rootFor('f1-truncated'); await seed(root);
  let raw = fs.readFileSync(L.store(root), 'utf8'); fs.writeFileSync(L.store(root), raw.slice(0, Math.floor(raw.length / 2)));
  say('\n[F1] truncated app-storage.json, .bak intact; before:', L.listStoreFiles(root).join(', '));
  let r = await reopen(root, '[F1]'); await r.app.close();

  // F2 both corrupt, localStorage copy still present
  root = L.rootFor('f2-both-corrupt'); await seed(root);
  fs.writeFileSync(L.store(root), '{"babin_sticker_items": "[{'); fs.writeFileSync(L.bak(root), '');
  say('\n[F2] main and .bak both corrupt (localStorage copy exists)');
  r = await reopen(root, '[F2]'); await r.app.close();
  say('[F2] after quit files:', L.listStoreFiles(root).join(', '));

  // F3 main missing, .bak present
  root = L.rootFor('f3-missing'); await seed(root); fs.unlinkSync(L.store(root));
  say('\n[F3] app-storage.json deleted, .bak present');
  r = await reopen(root, '[F3]'); await r.app.close();
  say('[F3] after quit files:', L.listStoreFiles(root).join(', '));

  // F3b valid JSON but wrong shape (array) and value types
  root = L.rootFor('f3b-shape'); await seed(root);
  fs.writeFileSync(L.store(root), JSON.stringify({ babin_sticker_items: '{"not":"an array"}', babin_sticker_settings: '"oops"', babin_sticker_queue: 'not json at all' }));
  fs.rmSync(L.bak(root), { force: true });
  say('\n[F3b] valid JSON store, but items is an object, settings a string, queue is not JSON');
  r = await reopen(root, '[F3b]'); await r.app.close();
  say('[F3b] store after quit:', fs.readFileSync(L.store(root), 'utf8').replace(/\s+/g, ' ').slice(0, 400));

  // F4 read-only file
  root = L.rootFor('f4-readonly'); await seed(root); fs.chmodSync(L.store(root), 0o444);
  say('\n[F4] app-storage.json set read-only');
  r = await reopen(root, '[F4]');
  const t0 = Date.now();
  const res = await r.page.evaluate(() => window.storage.set('audit_marker', '"after-readonly"'));
  say('[F4] storage.set result:', JSON.stringify(res), 'in', Date.now() - t0, 'ms');
  await r.page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click().catch((e) => say('[F4] theme click failed', e.message.split('\n')[0]));
  await r.page.waitForTimeout(1500);
  say('[F4] ui after a theme change:', JSON.stringify(await L.uiSummary(r.page)));
  await r.app.close(); fs.chmodSync(L.store(root), 0o666);
  say('[F4] files after:', L.listStoreFiles(root).join(', '), '| marker on disk:', JSON.parse(fs.readFileSync(L.store(root), 'utf8')).audit_marker);

  // F5 oversize value, bad keys/values
  root = L.rootFor('f5-limits');
  r = await L.launch(root);
  const lim = await r.page.evaluate(async () => {
    const out = {};
    out.over50MB = await window.storage.set('audit_big', 'a'.repeat(50 * 1024 * 1024 + 1));
    out.nonString = await window.storage.set('audit_obj', { a: 1 });
    out.emptyKey = await window.storage.set('', 'x');
    out.longKey = await window.storage.set('k'.repeat(201), 'x');
    out.protoKey = await window.storage.set('__proto__', '"p"');
    out.protoGet = await window.storage.get('__proto__');
    out.ctorGet = await window.storage.get('constructor');
    out.toStringGet = await window.storage.get('toString');
    const t = performance.now(); out.at49MB = await window.storage.set('audit_big', 'a'.repeat(49 * 1024 * 1024)); out.at49MBms = Math.round(performance.now() - t);
    return out;
  });
  say('\n[F5] limits:', JSON.stringify(lim));
  say('[F5] files:', L.listStoreFiles(root).join(', '));
  // F6 rapid parallel saves
  const rapid = await r.page.evaluate(async () => {
    const res = await Promise.all(Array.from({ length: 25 }, (_, i) => window.storage.set('audit_rapid_' + i, JSON.stringify(i))));
    const back = await Promise.all(Array.from({ length: 25 }, (_, i) => window.storage.get('audit_rapid_' + i)));
    return { allOk: res.every((x) => x.ok), allBack: back.every((x, i) => x && x.value === String(i)) };
  });
  await r.app.close();
  const disk = JSON.parse(fs.readFileSync(L.store(root), 'utf8'));
  say('[F6] 25 parallel saves:', JSON.stringify(rapid), '| keys on disk:', Object.keys(disk).filter((k) => k.startsWith('audit_rapid_')).length, '| leftover tmp files:', fs.readdirSync(L.path.join(root, 'userdata')).filter((n) => n.includes('.tmp-')).length);
})().catch((e) => { console.error('RUN FAILED', e); process.exit(1); });
