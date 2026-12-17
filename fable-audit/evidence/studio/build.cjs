const NM = 'C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules';
const esbuild = require(NM + '/esbuild');
const fs = require('fs'); const path = require('path');
const WT = 'C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt';
esbuild.build({
  entryPoints: [path.join(__dirname, 'harness.entry.jsx')], bundle: true, outfile: path.join(__dirname, 'harness.bundle.js'),
  format: 'iife', nodePaths: [NM], define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.js': 'jsx' }, logLevel: 'warning', alias: { react: NM + '/react', 'react-dom': NM + '/react-dom' },
  plugins: [{ name: 'wt', setup(b) {
    b.onResolve({ filter: /^WT\// }, a => ({ path: path.join(WT, a.path.slice(3)) }));
    b.onResolve({ filter: /^\.\.?\/.*\.js$/ }, a => { const p = path.resolve(a.resolveDir, a.path); if (!fs.existsSync(p) && fs.existsSync(p.replace(/\.js$/, '.ts'))) return { path: p.replace(/\.js$/, '.ts') }; return null; });
  } }],
}).then(() => { fs.writeFileSync(path.join(__dirname, 'harness.html'), '<!doctype html><meta charset=utf-8><div id=root></div><script src="harness.bundle.js"></script>'); console.log('built', fs.statSync(path.join(__dirname, 'harness.bundle.js')).size); }).catch(e => { console.error(e.message); process.exit(1); });
