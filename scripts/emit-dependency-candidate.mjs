// Temporary proposal emitter: only emits public dependency metadata, no secrets or app data.
import fs from "node:fs";
const before=JSON.parse(fs.readFileSync("/tmp/babin-before-lock.json","utf8"));
const after=JSON.parse(fs.readFileSync("package-lock.json","utf8"));
const pkg=JSON.parse(fs.readFileSync("package.json","utf8"));
const changed={},removed=[];
for(const [key,value] of Object.entries(after.packages)){
 if(JSON.stringify(value)!==JSON.stringify(before.packages[key]))changed[key]=value;
 if(value.resolved){const u=new URL(value.resolved);if(u.username||u.password||!["registry.npmjs.org","cdn.sheetjs.com"].includes(u.hostname))throw Error("Unexpected package source; stop");}
}
for(const key of Object.keys(before.packages))if(!Object.hasOwn(after.packages,key))removed.push(key);
const top={...after};delete top.packages;
const raw=JSON.stringify({pkg,top,changed,removed});
const chunkSize=2500;
for(let i=0;i<raw.length;i+=chunkSize)console.log("BABIN_DEP_PROPOSAL "+String(i/chunkSize).padStart(5,"0")+" "+raw.slice(i,i+chunkSize));
console.log("BABIN_DEP_PROPOSAL_END "+Math.ceil(raw.length/chunkSize));
