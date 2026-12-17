const fs=require('fs');const m=JSON.parse(fs.readFileSync('measure.json'));
const rows=[];const lines=['set,cell,w_mm,h_mm,min_text_mm,sku_mm,sku_lines,sku_cut,name_mm,name_truncated,other_truncated,cut_by_frame_mm,outside_curve,icon,logo,qr,app_warnings,unwarned_cut,verdict'];
for(const [set,cells] of Object.entries(m)) for(const r of cells){ if(r.empty){lines.push(`${set},"${r.id}",,,,,,,,,,,,,,,,,NOT_RENDERED`);rows.push({set,id:r.id,empty:true});continue;}
 const p=r.id.split('|');
 const skuT=r.texts.filter(t=>t.text!=='CAMERA'&&(t.layer==='sku'|| /^(CAM|ZZ-|CBL|LOC|CASE|KIT|OPS|WARN|PROP|ASSET)/.test(t.text.replace(/\n/g,'')) && !/ /.test(t.text.trim())));
 const sku=skuT[0];const nameT=r.texts.find(t=>t.layer==='name'||t.weight==='700'&&/^(Sony|Aputure|Blackmagic|Unit|HDMI)/.test(t.text));
 const trunc=r.texts.filter(t=>t.ell||t.clamp);const cutX=Math.max(0,...r.texts.map(t=>Math.max(t.cutRmm,t.cutLmm)));
 const oc=Math.max(0,...r.texts.map(t=>t.outsideCurve));
 const min=Math.min(...r.texts.map(t=>t.mm));
 const skuCut=sku?(sku.ell||Math.max(sku.cutRmm,sku.cutLmm)>0.15||sku.outsideCurve>1.02):false;
 const nameTr=nameT?(nameT.ell||nameT.clamp):false;
 const other=trunc.filter(t=>t!==nameT&&t!==sku).map(t=>t.text.slice(0,18)).join('/');
 const real=trunc.length+(cutX>0.15&&!trunc.length?1:0);
 const unwarned=real>0&&r.short.length===0;
 const v=[skuCut&&'SKU_CUT',sku&&sku.mm<1.8&&'SKU<1.8',nameTr&&'NAME_TRUNC',other&&'TEXT_TRUNC',min<1.8&&'TEXT<1.8',oc>1.02&&'OUTSIDE_CURVE',unwarned&&'NO_WARNING',!r.imgs.length&&'NO_LOGO'].filter(Boolean).join(' ')||'PASS';
 rows.push({set,id:r.id,min,sku:sku?.mm,skuLines:sku?sku.text.split('\n').length:0,skuCut,nameMm:nameT?.mm,nameTr,other,cutX,oc,icon:r.badge,logo:r.imgs.length,qr:r.qrs.length,warn:r.short.length,unwarned,v,tpl:p[1]});
 lines.push([set,`"${r.id}"`,r.w,r.h,min,sku?.mm??'',sku?sku.text.split('\n').length:'',skuCut,nameT?.mm??'',nameTr,`"${other}"`,cutX,oc,r.badge?'yes':'no',r.imgs.length?(r.imgs.every(i=>i.ok)?'yes':'broken'):'none',r.qrs.length,r.short.length,unwarned,v].join(','));}
fs.writeFileSync('coverage-matrix.csv',lines.join('\n'));
fs.writeFileSync('rows.json',JSON.stringify(rows));
const q=process.argv[2];
if(q==='sku'){ // min sku per template across sets 01-04,08
 const by={};for(const r of rows){if(r.empty||!/^0[12348]/.test(r.set)||r.sku==null)continue;(by[r.tpl]??=[]).push(r);}
 for(const [t,l] of Object.entries(by)){const mn=l.reduce((a,b)=>a.sku<b.sku?a:b);console.log(t,'minSKU',mn.sku,'@',mn.set,mn.id,'cuts:',l.filter(x=>x.skuCut).map(x=>x.id).join(' ; ')||'none');}}
if(q==='fail'){for(const r of rows)if(!r.empty&&r.v!=='PASS'&&(!process.argv[3]||r.set.startsWith(process.argv[3])))console.log(r.set.slice(0,2),r.id,'| min',r.min,'sku',r.sku,'name',r.nameMm,'|',r.v,'| warn',r.warn,r.other);}
if(q==='icon'){for(const r of rows)if(r.set.startsWith('05'))console.log(r.id,'icon',r.icon);}
console.log('rows',rows.length,'fail',rows.filter(r=>r.v!=='PASS').length);
