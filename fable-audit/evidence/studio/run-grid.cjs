const NM = 'C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules';
const { chromium } = require(NM + '/playwright');
const fs = require('fs'); const path = require('path');
const OUT = 'C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/FABLE_DESIGN_STUDIO_PROOFS';
const S = 6;
const NAMES = { n10: 'Sony FX3 A', n30: 'Sony FX6 Full-Frame Cinema Cam', n60: 'Aputure LS 600d Pro Daylight LED Light Kit with Fresnel F10 XL', n90: 'Blackmagic Design URSA Mini Pro 12K OLPF Cinema Camera Body Kit With Shoulder Mount And EVF2' };
const SKUS = { s10: 'CAM-FX3-01', h20: 'CAM-SONY-FX3-KIT-A01', h30: 'CAM-SONY-FX3-BODY-KIT-2026-A01', h40: 'CAM-SONY-FX3-BODY-KIT-2026-KTM-WH01-A001', p20: 'CAMSONYFX3KIT0000A01', p30: 'CAMSONYFX3BODYKIT2026000000A01', p40: 'CAMSONYFX3BODYKIT2026KTMWH0100000000A001' };
for (const [k, v] of Object.entries(NAMES)) if (v.length !== +k.slice(1)) NAMES[k] = v.padEnd(+k.slice(1), ' Kit').slice(0, +k.slice(1)).trimEnd().padEnd(+k.slice(1),'X');
for (const [k, v] of Object.entries(SKUS)) if (v.length !== +k.slice(1)) throw Error(k + ' ' + v.length);
const TPL = ['t1','t1l','t2','t2x','t2l','tc','t2m','t3','t4','tp','tq','tsq','tcr','tov'];
const item = (name, sku, extra = {}) => ({ id: 'x' + sku, name, sku, category: 'Camera', ...extra });
const SETS = {};
const base = { codeOnSmallLabels: false };
// A: every built-in x {short,long name} x {short,long SKU}; default settings and small-code on
SETS['01-builtin-default'] = TPL.flatMap(t => [['n10','s10'],['n60','s10'],['n10','h30'],['n60','h30']].map(([n, s]) => ({ id: `A|${t}|${n}|${s}`, templateId: t, item: item(NAMES[n], SKUS[s]), caption: `${t} ${n} ${s} default` })));
SETS['02-builtin-smallcode-on'] = ['t1','t1l','t2','tc'].flatMap(t => [['n10','s10'],['n60','s10'],['n10','h30'],['n60','h30']].map(([n, s]) => ({ id: `B|${t}|${n}|${s}`, templateId: t, item: item(NAMES[n], SKUS[s]), settings: { codeOnSmallLabels: true }, caption: `${t} ${n} ${s} codeOnSmallLabels` })));
SETS['03-sku-lengths'] = TPL.flatMap(t => Object.keys(SKUS).map(s => ({ id: `C|${t}|n30|${s}`, templateId: t, item: item(NAMES.n30, SKUS[s]), caption: `${t} sku ${s}` })));
SETS['04-name-lengths'] = TPL.flatMap(t => Object.keys(NAMES).map(n => ({ id: `D|${t}|${n}|s10`, templateId: t, item: item(NAMES[n], SKUS.s10), caption: `${t} name ${n}` })));
const CATS = ['Camera','Lens','Lighting','Light','Audio','Battery / Power','Battery','Monitor','Grip','Tripod','Cable','Cables & Connectivity','Media','Storage','Accessories','Case','Gimbal','Wireless','Other','', 'Unknown Thing'];
SETS['05-categories'] = ['t3','t4','t2x'].flatMap(t => ['qr','none'].flatMap(code => CATS.map(c => ({ id: `E|${t}|${code}|${c}`, templateId: t, codeType: code, item: { id: 'c', name: 'Unit ZZ9', sku: 'ZZ-0001', category: c }, caption: `${t} code=${code} cat="${c}"` }))));
SETS['06-logo-placement'] = TPL.flatMap(t => ['left','header','hidden'].flatMap(lp => ['qr','none'].map(code => ({ id: `F|${t}|${lp}|${code}`, templateId: t, logoPlacement: lp, codeType: code, item: item(NAMES.n30, SKUS.s10), caption: `${t} logo=${lp} code=${code}` }))));
SETS['07-themes'] = TPL.flatMap(t => ['light','dark','warning'].map(th => ({ id: `G|${t}|${th}`, templateId: t, theme: th, settings: { codeOnSmallLabels: true }, item: item(NAMES.n30, SKUS.s10), caption: `${t} theme=${th}` })));
SETS['08-barcode-fontscale'] = TPL.flatMap(t => [['barcode','standard'],['qr','large'],['qr','compact']].map(([c, f]) => ({ id: `H|${t}|${c}|${f}`, templateId: t, codeType: c, fontScale: f, settings: { codeOnSmallLabels: true }, item: item(NAMES.n60, SKUS.h20), caption: `${t} code=${c} font=${f} n60 h20` })));
const CUSTOM = [['rect',50,25],['rect',50,30],['rect',75,50],['rect',100,60],['rect',100,40],['circle',50,50],['rect',45,100],['rect',60,100],['rect',70,100],['rect',45,45],['oval',60,30],['rounded',80,40,2],['rect',120,100],['oval',45,100]];
SETS['09-custom-sizes'] = CUSTOM.flatMap(([sh, w, h, r = 0]) => { const id = `custom-${sh}-${w * 10}-${h * 10}-${r * 10}`; return [['n10','s10','Camera'],['n60','h30','Battery / Power'],['n90','p40','Lighting']].map(([n, s, c]) => ({ id: `I|${id}|${n}|${s}`, templateId: id, item: item(NAMES[n], SKUS[s], { category: c }), caption: `${sh} ${w}x${h} ${n} ${s} ${c}` })); });
SETS['10-editable-artwork'] = TPL.map(t => ({ id: `J|${t}`, kind: 'artwork', templateId: t, item: { id: 'a', name: NAMES.n30, sku: SKUS.s10, category: 'Camera' }, caption: `layoutArtwork ${t} n30 s10 Camera` })).concat(TPL.map(t => ({ id: `J2|${t}`, kind: 'artwork', templateId: t, item: { id: 'a', name: NAMES.n60, sku: SKUS.h30, category: 'Camera' }, caption: `layoutArtwork ${t} n60 h30` })));
SETS['11-logo-failures'] = ['t3','t4','t1','tcr','t2'].flatMap(t => [['none', null], ['broken', 'data:image/png;base64,AAAA'], ['wide', 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="100"><rect width="2000" height="100" fill="red"/></svg>')], ['tall', 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="2000"><rect width="100" height="2000" fill="blue"/></svg>')]].map(([k, logo]) => ({ id: `K|${t}|${k}`, templateId: t, settings: { customLogo: logo, codeOnSmallLabels: true }, item: item(NAMES.n30, SKUS.s10), caption: `${t} customLogo=${k}` })));
const extra = { serial_number: 'SN-4410082231', contents: '2x V-mount battery\nCharger\nD-Tap cable\nRain cover\nManual' };
SETS['12-extras'] = [
  ...['t2m','t3','t4'].map(t => ({ id: `L|${t}|serial`, templateId: t, item: item(NAMES.n60, SKUS.h20, { serial_number: extra.serial_number }), caption: `${t} serial n60 h20` })),
  { id: 'L|t4|contents', templateId: 't4', item: item(NAMES.n60, SKUS.h20, { contents: extra.contents, category: 'Case' }), caption: 't4 contents n60 h20' },
  { id: 'L|tc|cable', templateId: 'tc', settings: { codeOnSmallLabels: true }, item: { id: 'k', name: 'HDMI 2.1 Cable Ultra High Speed', sku: 'CBL-HDMI-21-3M-014', category: 'Cable', cableLength: '3 m' }, caption: 'tc cable length' },
  ...['qr','barcode','none'].map(c => ({ id: `L|t4|code-${c}`, templateId: 't4', codeType: c, item: item(NAMES.n60, SKUS.h30), caption: `t4 code=${c} n60 h30` })),
];
SETS['14-worst-cases'] = [
 { id:'W|custom-rect-450-1000-0|a', templateId:'custom-rect-450-1000-0', item:item(NAMES.n10,SKUS.s10), caption:'DS-05 custom 45x100: CAMERA word + footer cut by frame' },
 { id:'W|custom-rect-600-1000-0|a', templateId:'custom-rect-600-1000-0', item:item(NAMES.n10,SKUS.s10), caption:'DS-05 custom 60x100' },
 { id:'W|tcr|sku30', templateId:'tcr', item:item(NAMES.n30,SKUS.h30), caption:'DS-02 Round 30: 30-char SKU' },
 { id:'W|t2l|p40', templateId:'t2l', item:item(NAMES.n30,SKUS.p40), caption:'DS-02 45x25: 40-char SKU no hyphen' },
 { id:'W|tov|p30', templateId:'tov', item:item(NAMES.n30,SKUS.p30), caption:'DS-02 Oval: 30-char SKU no hyphen' },
 { id:'W|t3|p40', templateId:'t3', item:item(NAMES.n30,SKUS.p40), caption:'DS-02 70x30: 40-char SKU' },
 { id:'W|t1|short', templateId:'t1', settings:{codeOnSmallLabels:true}, item:item(NAMES.n10,SKUS.s10), caption:'DS-08 Micro 32x10: 10-char SKU split in two lines' },
 { id:'W|t3|cam', templateId:'t3', item:item('Sony FX3 Body','CAM-FX3-01'), caption:'DS-01 70x30 Camera: no category icon/word' },
 { id:'W|t4|cam', templateId:'t4', item:item('Sony FX3 Body','CAM-FX3-01'), caption:'DS-01 100x45 Camera: icon present; PROPERTY OF BABI… cut' },
 { id:'W|t3|hidden', templateId:'t3', logoPlacement:'hidden', item:item('Sony FX3 Body','CAM-FX3-01'), caption:'DS-04 70x30 logo=hidden: logo still drawn' },
 { id:'W|t4|hidden', templateId:'t4', logoPlacement:'hidden', codeType:'none', item:item('Sony FX3 Body','CAM-FX3-01'), caption:'DS-03 100x45 logo=hidden code=none: no logo (brand only in property line)' },
 { id:'W|t2m|hiddenbar', templateId:'t2m', logoPlacement:'hidden', codeType:'barcode', item:item('Sony FX3 Body','CAM-FX3-01'), caption:'DS-03 62x29 logo=hidden barcode: NO branding at all?' },
 { id:'W|t3|wide', templateId:'t3', settings:{customLogo:'data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="100"><rect width="2000" height="100" fill="red"/></svg>')}, item:item('Sony FX3 Body','CAM-FX3-01'), caption:'DS-09 wide custom logo shrinks to sliver' },
];
const only = process.argv[2];
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe' });
  const page = await browser.newPage({ viewport: { width: 1900, height: 1000 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.goto('file:///' + path.join(__dirname, 'harness.html').replace(/\\/g, '/'));
  const all = {};
  // manual presets set built in page
  const groups = await page.evaluate(() => JSON.parse(JSON.stringify(window.H.MANUAL_STICKER_GROUPS)));
  SETS['13-manual-presets'] = Object.entries(groups).flatMap(([g, list]) => list.map(p => ({ id: `M|${g}|${p.id}`, templateId: p.templateId, item: { __manual: { title: p.exampleTitle, code: p.exampleCode, badge: p.badge } }, caption: `${g}/${p.id} "${p.label}" ${p.templateId} badge=${p.badge}` })));
  for (const [name, cells] of Object.entries(SETS)) {
    if (only && !name.startsWith(only)) continue;
    const scaleBy = {};
    for (const c of cells) { c.scale = S; c.settings = { ...{ brand: 'Babin Rentals', phone: '9712052571', website: 'babinrentals.com', propertyText: 'PROPERTY OF BABIN RENTALS', customLogo: null, defaultTheme: 'light', defaultCodeType: 'qr', logoPlacement: 'left', codeOnSmallLabels: false, fontScale: 'standard', showPhone: true, showCategoryBadge: true, showIfFound: true, paperSize: 'A4' }, ...(c.settings || {}) }; scaleBy[c.id] = S; }
    await page.evaluate(({ cells, name }) => { for (const c of cells) if (c.item.__manual) c.item = window.H.manualLabelItem(c.item.__manual); window.H.render(cells, name); }, { cells, name });
    await page.evaluate(() => window.H.settle());
    await page.waitForTimeout(400);
    const m = await page.evaluate((s) => window.H.measure(s), scaleBy);
    all[name] = m;
    // annotate captions with verdicts
    await page.evaluate((m) => { for (const r of m) { const cell = document.querySelector(`[data-cell="${CSS.escape(r.id)}"]`); if (!cell || r.empty) { if (cell) { cell.querySelector('.cap').textContent += '\nNOT RENDERED'; cell.querySelector('.cap').classList.add('bad'); } continue; }
      const probs = []; const min = Math.min(...r.texts.map(t => t.mm));
      for (const t of r.texts) { if (t.ell) probs.push('ELLIPSIS:' + t.text.slice(0, 14)); if (t.clamp) probs.push('CLAMPED:' + t.text.slice(0, 14)); if (Math.max(t.cutRmm, t.cutLmm) > 0.15) probs.push('CUT-X ' + Math.max(t.cutRmm, t.cutLmm) + 'mm:' + t.text.slice(0, 12)); if (Math.max(t.cutBmm,t.cutTmm) > 0.4) probs.push('CUT-Y ' + Math.max(t.cutBmm,t.cutTmm) + 'mm:' + t.text.slice(0, 12)); if (t.outsideCurve > 1.02) probs.push('OUTSIDE-CURVE:' + t.text.slice(0, 12)); }
      const cap = cell.querySelector('.cap'); cap.textContent += `\nmin text ${min}mm · icon:${r.badge ? 'YES' : 'no'} · logo:${r.imgs.length ? (r.imgs.every(i=>i.ok)?'yes':'BROKEN') : 'NONE'} · app-warn:${r.short.length}` + (probs.length ? '\n' + probs.join(' | ') : ''); if (probs.length || min < 1.8) cap.classList.add('bad'); } }, m);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    // split tall pages
    const maxH = 3600; let part = 0;
    for (let y = 0; y < h; y += maxH) { part++; await page.screenshot({ path: path.join(OUT, `${name}${h > maxH ? '-p' + part : ''}.png`), clip: { x: 0, y, width: 1900, height: Math.min(maxH, h - y) }, fullPage: true }); }
    console.log(name, cells.length, 'cells', 'h', h);
  }
  const prev = fs.existsSync(path.join(__dirname, 'measure.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'measure.json'))) : {};
  fs.writeFileSync(path.join(__dirname, 'measure.json'), JSON.stringify({ ...prev, ...all }));
  await browser.close();
})();
