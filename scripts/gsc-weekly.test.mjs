import test from "node:test";
import assert from "node:assert/strict";
import {weekly} from "./gsc-weekly.mjs";
import {periods} from "./search-performance.mjs";
const env={GSC_ACCESS_TOKEN:"fake-token",GSC_SHEET_ID:"unit-test-sheet-identifier"};
function mock(t,{missing=false,blocked=false,existing=false,fail=false}={}) {
  const writes=[];
  t.mock.method(globalThis,"fetch",async (url,opts)=>{
    assert.equal(opts.redirect,"error");
    assert.equal(opts.headers.Authorization,"Bearer fake-token");
    const body=opts.body&&JSON.parse(opts.body);
    const answer=data=>Response.json(data);
    if(url.endsWith("/sites")) return answer({siteEntry:[
      {siteUrl:"https://other.example/",permissionLevel:"siteOwner"},
      ...missing?[]:[{siteUrl:"sc-domain:humansounding.com",permissionLevel:"siteRestrictedUser"}]]});
    if(url.endsWith("/searchAnalytics/query")) {
      assert.ok(url.includes("sc-domain%3Ahumansounding.com"));
      assert.equal(body.dataState,"final");
      if(fail)throw Error("fake-token");
      const row={keys:["=private"],impressions:20,clicks:1,ctr:.05,position:5};
      return answer({rows:Array(body.dimensions[0]==="date"?7:1).fill(row)});
    }
    if(url.endsWith("index:inspect")){
      if(blocked) return new Response("",{status:403});
      assert.match(body.inspectionUrl,/^https:\/\/humansounding\.com\//);
      return answer({inspectionResult:{indexStatusResult:{verdict:"PASS",coverageState:"Indexed"}}});
    }
    assert.ok(url.startsWith("https://sheets.googleapis.com/"));
    if(url.endsWith(":batchUpdate")) {writes.push(body.requests);return answer({});}
    const date=periods()[0].endDate;
    return answer({sheets:existing?[{properties:{title:"GSC "+date,sheetId:Number(date.replaceAll("-",""))}}]:[]});
  });
  return writes;
}
test("weekly report writes literal query data and a single dated tab",async t=>{
  const writes=mock(t);
  assert.equal(await weekly(env),true);
  assert.equal(writes.length,1);
  assert.ok(writes[0][0].addSheet);
  const cells=JSON.stringify(writes[0][1]);
  assert.ok(cells.includes('"stringValue":"=private"'));
  assert.doesNotMatch(cells,/formulaValue|fake-token/);
  assert.match(cells,/Week over week/);
  assert.match(cells,/Growth experiment/);
});
test("rerun reuses tab and preserves analytics if inspection is unavailable",async t=>{
  const writes=mock(t,{existing:true,blocked:true});
  assert.equal(await weekly(env),false);
  assert.ok(writes[0][0].updateCells);
  assert.match(JSON.stringify(writes),/Inspection incomplete/);
});
test("unrelated properties never receive requests",async t=>{
  const writes=mock(t,{missing:true});
  await assert.rejects(weekly(env),/property permissions/);
  assert.equal(writes.length,0);
});
test("provider errors stay private and never overwrite a report",async t=>{
  const writes=mock(t,{fail:true});
  await assert.rejects(weekly(env),e=>!e.message.includes("fake-token")&&e.message.includes("Search Analytics"));
  assert.equal(writes.length,0);
});
