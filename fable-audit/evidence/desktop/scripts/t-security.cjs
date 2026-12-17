// Security probes on main f621d49 in isolated Electron. shell.openExternal is replaced by a recorder, so no real browser or network is touched.
const L = require('./lib.cjs'); const { fs, path } = L;
const say = (...a) => console.log(...a);
const XSS1 = '<img src=x onerror="window.__xss=(window.__xss||0)+1;console.log(\'XSS-FIRED-IMG\')">';
const XSS2 = '</style><script>window.__xss=(window.__xss||0)+1;console.log("XSS-FIRED-SCRIPT")</script>';
(async () => {
  const root = L.rootFor('security');
  const secret = path.join(root, 'synthetic-secret.txt'); fs.writeFileSync(secret, 'SYNTHETIC-SECRET-12345');
  // seed a store with hostile strings everywhere a string goes
  const items = [
    { id: 'x1', sku: 'XSS-001', name: 'Cam ' + XSS1, category: 'Camera', qr_url: 'javascript:alert(1)' },
    { id: 'x2', sku: 'XSS-"><svg onload=console.log("XSS-FIRED-SKU")>', name: XSS2, category: XSS1, qr_url: 'file:///C:/Windows/win.ini' },
  ];
  const queue = items.map((item) => ({ id: 'q-' + item.id, item, qty: 1, templateId: 't3', options: { theme: 'dark', codeType: 'qr' } }));
  const settings = { brand: 'Brand ' + XSS1, phone: XSS2, website: 'javascript:alert(1)', customLogo: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="console.log(\'XSS-FIRED-SVGLOGO\')"><script>console.log("XSS-FIRED-SVGLOGO-SCRIPT")</script><rect width="10" height="10"/></svg>') };
  fs.writeFileSync(L.store(root), JSON.stringify({ babin_sticker_items: JSON.stringify(items), babin_sticker_queue: JSON.stringify(queue), babin_sticker_settings: JSON.stringify(settings) }));
  const { app, page, errors, logs } = await L.launch(root);
  await app.evaluate(({ app, shell, BrowserWindow }) => {
    global.__ext = []; global.__msgs = []; global.__wins = [];
    shell.openExternal = async (u) => { global.__ext.push(String(u)); };
    const hook = (wc) => wc.on('console-message', (...a) => { const m = a[0] && a[0].message !== undefined ? a[0].message : a[2]; global.__msgs.push(String(m).slice(0, 300)); });
    for (const w of BrowserWindow.getAllWindows()) hook(w.webContents);
    app.on('web-contents-created', (_e, wc) => { global.__wins.push('created'); hook(wc); });
  });
  const visit = async (name) => { await page.locator('nav').getByRole('button', { name }).first().click().catch(() => {}); await page.waitForTimeout(1500); };
  for (const n of [/^Library/, /^Designer/, /Print Queue/, /Job history/, /^Production/]) await visit(n);
  await visit(/Print Queue/);
  const dom = await page.evaluate(() => ({ xss: window.__xss || 0, rawImg: document.querySelectorAll('img[src="x"]').length, injectedScripts: [...document.scripts].filter((s) => /XSS-FIRED/.test(s.textContent)).length, hostileTextShown: document.body.innerText.includes('<img src=x onerror='), jsHrefs: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => /^(javascript|file|data):/i.test(h)) }));
  say('[XSS in app pages] ', JSON.stringify(dom));
  // the print content the app would send: take the largest hidden print container
  const printHtml = await page.evaluate(() => { const c = [...document.querySelectorAll('.page-sheet, .roll-label')]; const host = c[0]?.parentElement; return host ? host.innerHTML : ''; });
  say('[print content] chars:', printHtml.length, '| contains raw "<img src=x":', /<img src=x/i.test(printHtml), '| contains raw "<script":', /<script/i.test(printHtml), '| contains escaped "&lt;img src=x":', printHtml.includes('&lt;img src=x'), '| contains "</style><script>" raw:', printHtml.includes('</style><script>'));
  if (printHtml) {
    const pdf = await page.evaluate(async (html) => { const r = await window.desktopPrint.printPdf({ html: '<!doctype html><html><head><title>t</title><style>body{margin:0}</style></head><body>' + html + '</body></html>', title: 'audit' }); return { ok: r.ok, error: r.error, bytes: r.bytes ? r.bytes.length : 0 }; }, printHtml);
    say('[print:pdf with the app\'s own print content] ', JSON.stringify(pdf));
  }
  await page.waitForTimeout(800);
  say('[console messages from every window so far containing XSS-FIRED]:', JSON.stringify((await app.evaluate(() => global.__msgs)).filter((m) => /XSS-FIRED/.test(m))));

  // blast radius: what a script can do IF it ever lands in a print document
  const hostile = `<!doctype html><html><head><title>t</title></head><body><p>x</p><script>
    console.log('PRINTWIN script ran; location=' + location.protocol + ' storage=' + typeof window.storage + ' desktopPrint=' + typeof window.desktopPrint + ' opener=' + (window.opener ? 'yes' : 'no') + ' require=' + typeof require);
    fetch(${JSON.stringify('file:///' + secret.replace(/\\/g, '/'))}).then(r => r.text()).then(t => console.log('PRINTWIN fetch file:// => ' + t)).catch(e => console.log('PRINTWIN fetch file:// blocked: ' + e.message));
    var x = new XMLHttpRequest(); x.open('GET', ${JSON.stringify('file:///' + secret.replace(/\\/g, '/'))}); x.onload = function(){ console.log('PRINTWIN xhr file:// => ' + x.responseText) }; x.onerror = function(){ console.log('PRINTWIN xhr file:// blocked') }; x.send();
    var f = document.createElement('iframe'); f.src = ${JSON.stringify('file:///' + secret.replace(/\\/g, '/'))}; f.onload = function(){ try { console.log('PRINTWIN iframe file:// body => ' + f.contentDocument.body.innerText) } catch (e) { console.log('PRINTWIN iframe file:// loaded, cross-origin read blocked') } }; document.body.appendChild(f);
  </script></body></html>`;
  const res = await page.evaluate(async (html) => { const r = await window.desktopPrint.printPdf({ html, title: 'audit' }); return { ok: r.ok, error: r.error }; }, hostile);
  await page.waitForTimeout(1500);
  say('[print window with a script] result:', JSON.stringify(res));
  say('[print window console]:', JSON.stringify((await app.evaluate(() => global.__msgs)).filter((m) => /PRINTWIN/.test(m)), null, 1));
  say('[temp dir after print:pdf] leftover babin-print files:', fs.readdirSync(path.join(root, 'temp')).filter((n) => n.startsWith('babin-print-')).length);

  // window.open and navigation
  const opens = await page.evaluate(async (secretUrl) => {
    const out = {}; const t = (k, f) => { try { out[k] = f(); } catch (e) { out[k] = 'threw ' + e.message; } };
    for (const u of ['https://example.com/a?b=1', 'HTTP://example.com', 'https://user:pw@example.com/', 'javascript:alert(1)', secretUrl, 'data:text/html,<script>1</script>', 'mailto:a@example.com', 'ms-settings:privacy', 'file://attacker.example/share/x', '\\\\attacker.example\\share\\x', 'about:blank#x', 'blob:null/abc']) t(u, () => (window.open(u, '_blank') ? 'window returned' : 'null'));
    const w = window.open('', '_blank');
    out.blankChild = w ? { sameOriginDoc: (() => { try { return !!w.document; } catch { return false; } })(), childStorage: (() => { try { return typeof w.storage; } catch (e) { return 'err'; } })(), childDesktopPrint: (() => { try { return typeof w.desktopPrint; } catch { return 'err'; } })(), childOpenerStorage: (() => { try { return typeof w.opener?.storage; } catch { return 'err'; } })() } : 'null';
    if (w) { try { w.document.write('<script>console.log("CHILD script ran; opener.storage=" + typeof (window.opener && window.opener.storage) + " own storage=" + typeof window.storage); if (window.opener && window.opener.storage) window.opener.storage.set("audit_from_child", "\\"written by about:blank child\\"").then(function(r){ console.log("CHILD wrote via opener bridge: " + JSON.stringify(r)) }); if (window.storage) window.storage.set("audit_child_own", "\\"x\\"").then(function(r){ console.log("CHILD own bridge set: " + JSON.stringify(r)) });</scr' + 'ipt>'); w.document.close(); } catch (e) { out.childWrite = 'threw ' + e.message; } }
    return out;
  }, 'file:///' + secret.replace(/\\/g, '/'));
  await page.waitForTimeout(1500);
  say('[window.open results]', JSON.stringify(opens, null, 1));
  say('[shell.openExternal calls recorded]', JSON.stringify(await app.evaluate(() => global.__ext)));
  say('[child console]', JSON.stringify((await app.evaluate(() => global.__msgs)).filter((m) => /CHILD/.test(m))));
  say('[windows open now]', await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL())));
  say('[audit_from_child in store]', JSON.stringify(await page.evaluate(() => window.storage.get('audit_from_child'))));
  // navigation attempts in the main window
  for (const u of ['https://example.com/nav', 'file:///' + secret.replace(/\\/g, '/'), 'javascript:void(document.title="JSNAV")']) {
    await page.evaluate((u) => { try { location.href = u; } catch (e) {} }, u).catch(() => {}); await page.waitForTimeout(700);
    say('[navigate main window to ' + u.slice(0, 40) + '] url now:', page.url().slice(-40), '| title:', await page.title().catch(() => '?'));
  }
  say('[shell.openExternal calls recorded, final]', JSON.stringify(await app.evaluate(() => global.__ext)));
  const wp = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => { const p = w.webContents.getLastWebPreferences(); return { url: w.webContents.getURL().slice(-30), contextIsolation: p.contextIsolation, nodeIntegration: p.nodeIntegration, sandbox: p.sandbox, webSecurity: p.webSecurity, preload: p.preload ? path_basename(p.preload) : null, devTools: p.devTools, webviewTag: p.webviewTag }; function path_basename(s) { return s.split(/[\\/]/).pop(); } }));
  say('[effective webPreferences per window]', JSON.stringify(wp, null, 1));
  say('[CSP] meta tag in page:', await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || 'NONE'), '| eval allowed:', await page.evaluate(() => { try { return eval('1+1') === 2; } catch (e) { return 'blocked'; } }));
  say('[renderer warnings]', errors.filter((e) => !/storage/.test(e)).map((e) => e.slice(0, 150)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 5).join(' || '));
  await app.close();
})().catch((e) => { console.error('RUN FAILED', e); process.exit(1); });
