import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { normalizeTemporaryPayload, normalizeTemporaryApprovalInput, canonicalTemporaryPayload } from "../src/lib/ewaybill-temporary-payload.ts";
const sample = {docNo:"TEST",docDate:"05/12/2026",fromGstin:"TEST",toGstin:"URP",fromPincode:302013,toPincode:313001,transMode:"1",transDistance:"0",vehicleNo:"RJ14TEST",totalValue:100,totInvValue:118,itemList:[{productName:"Test",hsnCode:3506,quantity:2,taxableAmount:100,qtyUnit:"pkt"}]};
test("normalization validates branch, date, PIN, vehicle and item list",()=>{
  const p = normalizeTemporaryPayload(sample,"TEST");
  assert.equal((p.itemList as Array<{qtyUnit:string}>)[0].qtyUnit,"PAC");
  assert.equal(p.transDistance,"0");
  assert.throws(()=>normalizeTemporaryPayload(sample,"OTHER"),/GSTIN/);
  assert.throws(()=>normalizeTemporaryPayload({...sample,docDate:"31/02/2026"}),/docDate/);
  assert.throws(()=>normalizeTemporaryPayload({...sample,fromPincode:123}),/PIN/);
  assert.throws(()=>normalizeTemporaryPayload({...sample,vehicleNo:""}),/vehicleNo/);
  assert.throws(()=>normalizeTemporaryPayload({...sample,itemList:[]}),/itemList/);
});
test("canonical JSON is order independent but content bound",()=>{
  assert.equal(canonicalTemporaryPayload({b:1,a:{y:2,x:3}}),canonicalTemporaryPayload({a:{x:3,y:2},b:1}));
  assert.notEqual(canonicalTemporaryPayload({a:1}),canonicalTemporaryPayload({a:2}));
});
test("MCP submission uses atomic one-time approval",()=>{
  const s=readFileSync("src/lib/ewaybill-temporary.server.ts","utf8");
  assert.match(s,/\.eq\("actor_id",actorId\)\.eq\("branch_id",branchId\)/);
  assert.match(s,/\.eq\("payload_hash",hash\(canonicalTemporaryPayload\(payload\)\)\)/);
  assert.match(s,/\.gt\("expires_at",now\)\.is\("consumed_at",null\)/);
  assert.ok(s.indexOf(".update({ consumed_at:now })") < s.lastIndexOf("requestTemporaryEwayBill(branchId,payload)"));
});

test("batch review validates every document and rejects duplicates",()=>{
  const second = {...sample,docNo:"TEST2"};
  const batch = normalizeTemporaryApprovalInput([sample,second],"TEST");
  assert.ok(Array.isArray(batch));
  assert.equal(batch.length,2);
  assert.throws(()=>normalizeTemporaryApprovalInput([sample,{...sample,docNo:" test "}],"TEST"),/Duplicate/);
  assert.throws(()=>normalizeTemporaryApprovalInput([sample,{...second,fromPincode:123}],"TEST"),/PIN/);
  assert.throws(()=>normalizeTemporaryApprovalInput([],"TEST"),/Batch/);
  assert.throws(()=>normalizeTemporaryApprovalInput(Array.from({length:26},(_,i)=>({...sample,docNo:"D"+i})),"TEST"),/Batch/);
});
test("batch codes are bound to each exact document with independent claims",()=>{
  const s=readFileSync("src/lib/ewaybill-temporary.server.ts","utf8");
  assert.ok(s.includes('hash(code + ":" + payloadHash)'));
  assert.ok(s.includes('.insert(approvals)'));
  assert.ok(s.includes('hash(code + ":" + hash(canonicalTemporaryPayload(payload)))'));
});
