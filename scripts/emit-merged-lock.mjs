import fs from "node:fs";
const before=JSON.parse(fs.readFileSync("/tmp/babin-before-lock.json","utf8"));
const after=JSON.parse(fs.readFileSync("package-lock.json","utf8"));
const changed={},removed=[];
for(const [key,value] of Object.entries(after.packages)){
 if(JSON.stringify(value)!==JSON.stringify(before.packages[key]))changed[key]=value;
 if(value.resolved){const u=new URL(value.resolved);if(u.username||u.password||!["registry.npmjs.org","cdn.sheetjs.com"].includes(u.hostname)||!value.integrity)throw Error("Unexpected dependency source/integrity");}
}
for(const key of Object.keys(before.packages))if(!Object.hasOwn(after.packages,key))removed.push(key);
const top={...after};delete top.packages;
const raw=JSON.stringify({top,changed,removed});
const size=2500;for(let i=0;i<raw.length;i+=size)console.log("BABIN_MERGED_LOCK "+String(i/size).padStart(5,"0")+" "+raw.slice(i,i+size));
console.log("BABIN_MERGED_LOCK_END "+Math.ceil(raw.length/size));
