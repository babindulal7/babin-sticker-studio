import { TEMPLATES, suggestTemplate, labelCountFor } from "../config/tokens.js";
import { isOsUnit, validateOsQueue } from "./osUnitImport.js";
import { appendMultiSizeQueue, validateSizeVariants } from "./multiSizeQueue.js";
import { expandQueue } from "./jobPlanner.js";
import { checkJobIdentities } from "./assetIdentity.js";
export function preferredSizes(item){
 const ids=Array.isArray(item?.preferredStickerSizes)?[...new Set(item.preferredStickerSizes.filter(id=>Object.hasOwn(TEMPLATES,id)))]:[];
 return ids.length?ids:[suggestTemplate(item?.category,item?.name)];
}
// An atomic local batch: never partially queue or change an existing line on error.
export function appendLibraryBatch(queue,requests,options={},items=[]){
 if(!Array.isArray(requests)||!requests.length)throw Error("Select equipment first.");
 let next=[...queue],added=0;
 const seen=new Set();
 for(const {item,sizes,mode="copies",quantities={}} of requests){
  if(isOsUnit(item))throw Error("Use Rental OS unit-label import for authoritative unit tags.");
  if(!item?.sku?.trim()||!item.id||seen.has(item.id))throw Error("Missing or repeated equipment identity.");
  seen.add(item.id);
  if(!Array.isArray(sizes)||!sizes.length||new Set(sizes).size!==sizes.length||sizes.some(id=>!Object.hasOwn(TEMPLATES,id)))throw Error("Choose valid sticker sizes.");
  if(mode!=="copies"&&mode!=="inventory")throw Error("Choose a quantity mode.");
  if(mode==="inventory"&&sizes.length!==1)throw Error("Numbered inventory units require one size. For multiple sizes use same-asset copies.");
  if(sizes.length>1){
   const r=appendMultiSizeQueue(next,{item,templateIds:sizes,qtyBySize:quantities,options});next=r.queue;added+=r.added;continue;
  }
  const templateId=sizes[0],qty=mode==="inventory"?labelCountFor(item):quantities[templateId];
  if(!Number.isInteger(qty)||qty<1||qty>500)throw Error("Each selected size needs 1–500 labels.");
  const seq={enabled:mode==="inventory"&&qty>1};
  const matches=next.filter(e=>String(e.item?.sku).trim().toUpperCase()===item.sku.trim().toUpperCase());
  if(matches.length){
   const q=matches[0];
   if(matches.length!==1||q.item?.id!==item.id||q.item?.sku!==item.sku||q.sizeVariant||q.templateId!==templateId||Number(q.qty)!==qty||Boolean(q.sequenceConfig?.enabled)!==seq.enabled||JSON.stringify(q.options??{})!==JSON.stringify(options))throw Error(item.sku+" already has different queued settings. Review that line before adding.");
   continue;
  }
  next.push({item:{...item},templateId,qty,sequenceConfig:seq,options:{...options},...(!seq.enabled&&qty>1?{copies:true}:{})});added+=qty;
 }
 const total=next.reduce((n,e)=>n+(Number(e.qty)||1),0);
 if(total>10000)throw Error("This batch would exceed 10,000 queued labels. Print the existing batch first.");
 validateSizeVariants(next);validateOsQueue(next);
 const expanded=expandQueue(next,{maxLabels:Math.max(1,total)});
 validateOsQueue(next,expanded);
 const identity=checkJobIdentities(expanded,items);
 if(identity.errors.length)throw Error(identity.errors[0]);
 return {queue:next,added};
}
