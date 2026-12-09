import { describe, it, expect } from "vitest";
import { previewOsFile, appendOsLabels, validateOsQueue, MAX_FILE_BYTES } from "../src/utils/osUnitImport.js";
const row=(n,patch={})=>({unit_id:"u"+n,product_id:"p1",asset_code:"EQ000001",asset_tag:"EQ000001-"+n,name:"Synthetic camera",category:"Camera",status:"In Stock",...patch});
const preview=units=>{const text=JSON.stringify({schema:"babin.unit-labels.v1",units});return previewOsFile(text,new TextEncoder().encode(text).length)};
const append=(queue,rows)=>appendOsLabels(queue,preview(rows).labels,()=>"t3");
describe("Rental OS physical unit handoff",()=>{
  it("preserves nonconsecutive tags and disables sequencing",()=>{const q=append([],[row("01"),row("09")]).queue;expect(q.map(x=>x.item.sku)).toEqual(["EQ000001-01","EQ000001-09"]);expect(q.every(x=>x.qty===1&&!x.sequenceConfig.enabled)).toBe(true)});
  it("skips retired rows",()=>expect(preview([row("01",{status:"Retired"}),row("02")]).labels.map(x=>x.osUnitId)).toEqual(["u02"]));
  it("rejects duplicate case insensitive tags",()=>expect(()=>preview([row("01"),row("02",{asset_tag:"eq000001-01"})])).toThrow());
  it("rejects a product code masquerading as unit",()=>expect(()=>preview([row("01",{asset_tag:"EQ000001"})])).toThrow());
  it("rejects product-only export",()=>expect(()=>previewOsFile('{"schema":"babin.unit-labels.v1","products":[]}',50)).toThrow());
  it("rejects oversized file",()=>expect(()=>previewOsFile("{}",MAX_FILE_BYTES+1)).toThrow());
  it("does not add duplicate copies on reimport",()=>{const q=append([],[row("01")]).queue;const r=append(q,[row("01")]);expect(r.added).toBe(0);expect(r.alreadyQueued).toBe(1);expect(r.queue).toEqual(q)});
  it("rejects legacy tag collision atomically",()=>{const q=[{item:{sku:"EQ000001-09"},qty:1}];expect(()=>append(q,[row("01"),row("09")])).toThrow();expect(q).toHaveLength(1)});
  it("rejects a changed identity",()=>{const q=append([],[row("01")]).queue;expect(()=>append(q,[row("01",{asset_tag:"OTHER"})])).toThrow()});
  it("rejects changed quantity or sequence",()=>{const [q]=append([],[row("01")]).queue;expect(()=>validateOsQueue([{...q,qty:2}])).toThrow();expect(()=>validateOsQueue([{...q,sequenceConfig:{enabled:true}}])).toThrow()});
  it("detects collision with expanded legacy sequence",()=>{const q=append([],[row("01")]).queue;expect(()=>validateOsQueue(q,[...q,{item:{sku:"EQ000001-01"}}])).toThrow()});
  it("rejects altered printed tag",()=>{const [q]=append([],[row("01")]).queue;expect(()=>validateOsQueue([{...q,item:{...q.item,sku:"WRONG"}}])).toThrow()});
});
