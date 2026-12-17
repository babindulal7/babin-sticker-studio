// Every documented store key: write a synthetic value through the bridge, quit, relaunch, compare; then truncate the file and compare again.
const L = require('./lib.cjs'); const { fs } = L;
const KEYS = ['babin_sticker_items','babin_sticker_queue','babin_sticker_page','babin_sticker_settings','babin_sticker_designer_template','babin_sticker_designer_item_ref','babin_product_designs_v1','babin_sticker_library_batch_preference_v1','babin_sticker_theme','babin_sticker_printer_calibration','babin_sticker_cutter_calibration','babin_sticker_media_profiles','babin_job_history','babin_placement_guides','babin_layout_drafts','babin_style_templates_v1','babin_manual_labels','babin_sticker_saved_sheets','babin_pre_restore_snapshot'];
(async () => {
  const root = L.rootFor('allkeys');
  fs.writeFileSync(L.store(root), JSON.stringify({ seed: '1' })); // app is not asked to load UI state from these synthetic markers
  let r = await L.launch(root);
  // write markers under audit-prefixed copies of each key so the running UI cannot overwrite them
  await r.page.evaluate(async (keys) => { for (const k of keys) await window.storage.set('audit__' + k, JSON.stringify({ marker: k, n: 1 })); for (const k of keys) await window.storage.set('audit__' + k, JSON.stringify({ marker: k, n: 2 })); }, KEYS);
  await r.app.close();
  r = await L.launch(root);
  let back = await r.page.evaluate(async (keys) => { const o = {}; for (const k of keys) o[k] = (await window.storage.get('audit__' + k))?.value; return o; }, KEYS);
  console.log('after restart: keys with last value (n=2):', KEYS.filter((k) => back[k] === JSON.stringify({ marker: k, n: 2 })).length, 'of', KEYS.length);
  await r.app.close();
  const raw = fs.readFileSync(L.store(root), 'utf8'); fs.writeFileSync(L.store(root), raw.slice(0, raw.length - 40));
  r = await L.launch(root);
  back = await r.page.evaluate(async (keys) => { const o = {}; for (const k of keys) o[k] = (await window.storage.get('audit__' + k))?.value; return o; }, KEYS);
  const n2 = KEYS.filter((k) => back[k] === JSON.stringify({ marker: k, n: 2 })), n1 = KEYS.filter((k) => back[k] === JSON.stringify({ marker: k, n: 1 })), none = KEYS.filter((k) => back[k] == null);
  console.log('after truncation + .bak recovery: last value kept:', n2.length, '| rolled back one save:', n1.length, n1.join(','), '| missing:', none.length);
  console.log('files:', L.listStoreFiles(root).join(', '));
  await r.app.close();
})().catch((e) => { console.error('RUN FAILED', e); process.exit(1); });
