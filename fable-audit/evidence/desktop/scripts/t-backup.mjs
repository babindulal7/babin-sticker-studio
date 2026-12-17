// Backup logic on main f621d49, run in plain Node against in-memory stores (no app profile involved).
const WT = 'file:///C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt/src/';
const { validateBackupPayload, mergeBackupData } = await import(WT + 'utils/backupUtils.js');
const PB = await import(WT + 'utils/profileBackup.js');
const { STORE_KEYS } = await import(WT + 'config/tokens.js');
const say = (...a) => console.log(...a);
const items = [{ id: 'a', sku: 'AUD-001', name: 'One' }];
const v = (label, data, size = 100) => { let r; try { r = validateBackupPayload(data, size); } catch (e) { r = { THREW: e.message }; } say(label.padEnd(46), '=>', JSON.stringify({ isValid: r.isValid, errors: r.errors?.slice(0, 2), version: r.summary?.version, THREW: r.THREW })); };
say('--- validateBackupPayload ---');
v('current shape v1.0', { version: '1.0', items, queue: [], settings: {} });
v('unknown future version 9.0', { version: '9.0', items, queue: [], settings: {}, somethingNew: { a: 1 } });
v('version missing (older shape)', { items });
v('older shape: bare array', items);
v('empty object', {});
v('items not array', { items: {} });
v('item without sku', { items: [{ name: 'x' }] });
v('item with wrong-typed extra fields', { items: [{ sku: 'A', name: 'x', qr_url: { evil: 1 }, units: 'nope', category: 42, isPrinted: 'yes' }] });
v('queue entry without item', { queue: [{}] });
v('settings as array', { settings: [] });
v('settings with wrong-typed values', { settings: { brand: 42, customLogo: { a: 1 }, qrBaseUrl: 'javascript:alert(1)', showCutMarks: 'no' } });
v('26 MB file', { items }, 26 * 1024 * 1024);
v('jobHistory from a newer version', { items, jobHistory: { version: 999, events: [] } });
v('manualLabels wrong version', { items, manualLabels: { version: 999, labels: [] } });
v('__proto__ pollution attempt', JSON.parse('{"items":[],"__proto__":{"polluted":true},"settings":{"__proto__":{"polluted":true}}}'));
say('Object.prototype polluted after validate:', ({}).polluted === true);
const merged = mergeBackupData({ currentItems: items, currentQueue: [], currentSettings: { brand: 'Local' }, backupData: JSON.parse('{"items":[{"sku":"aud-001","name":"Changed","__proto__":{"polluted":true}}],"settings":{"__proto__":{"polluted":true}}}') });
say('merge by SKU keeps id:', JSON.stringify(merged.items), '| polluted:', ({}).polluted === true);

say('\n--- round trip of profile sections through in-memory stores ---');
const mk = () => { const m = new Map(); return { m, load: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), loadChecked: async (k) => ({ ok: true, value: m.has(k) ? JSON.parse(m.get(k)) : null }), save: async (k, d) => { m.set(k, JSON.stringify(d)); return { ok: true }; } }; };
const A = mk();
const { DEFAULT_MEDIA_PROFILES } = await import(WT + 'utils/mediaProfiles.js').catch(() => ({}));
await A.save(STORE_KEYS.mediaProfiles, { profiles: [{ id: 'mp-audit', name: 'Audit stock', kind: 'sheet', paperSize: 'A4', version: 1 }], active: {} });
await A.save(STORE_KEYS.jobHistory, { version: (await import(WT + 'utils/jobHistory.js')).JOB_HISTORY_VERSION, events: [] });
let exported;
try { exported = { version: '1.0', items, queue: [], settings: { brand: 'B' }, ...(await PB.collectProfileBackup(A.load, A.loadChecked)), ...(await PB.collectJobHistoryBackup(A.loadChecked)), ...(await PB.collectPlacementBackup(A.loadChecked)) }; say('export keys:', Object.keys(exported).join(', ')); } catch (e) { say('export THREW:', e.message); }
if (exported) {
  say('validate own export:', JSON.stringify(validateBackupPayload(JSON.parse(JSON.stringify(exported)), 1000).errors));
  const B = mk();
  const res = await PB.applyProfileBackup(JSON.parse(JSON.stringify(exported)), 'replace', B);
  say('apply into fresh store:', JSON.stringify(res));
  const B2 = { version: '1.0', items, queue: [], settings: { brand: 'B' }, ...(await PB.collectProfileBackup(B.load, B.loadChecked)), ...(await PB.collectJobHistoryBackup(B.loadChecked)), ...(await PB.collectPlacementBackup(B.loadChecked)) };
  say('re-export from the restored store equals the first export:', JSON.stringify(B2) === JSON.stringify(exported));
  if (JSON.stringify(B2) !== JSON.stringify(exported)) for (const k of new Set([...Object.keys(exported), ...Object.keys(B2)])) if (JSON.stringify(exported[k]) !== JSON.stringify(B2[k])) say('  differs:', k, JSON.stringify(exported[k])?.slice(0, 200), '=>', JSON.stringify(B2[k])?.slice(0, 200));
  // a save that fails during restore
  const C = mk(); C.save = async () => ({ ok: false, error: 'disk full (synthetic)' });
  say('apply when every save FAILS reports:', JSON.stringify(await PB.applyProfileBackup(JSON.parse(JSON.stringify(exported)), 'replace', C)));
}
