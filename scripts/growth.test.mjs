import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {audit} from "./seo-audit.mjs";
import {bingDate,periods,summarize,opportunities,performanceReport,growthPeriods,growthCohort,cohortRows} from "./search-performance.mjs";
const read=p=>readFileSync(p,"utf8");

test("public guides have unique titles, indexable URLs, inbound links and structured metadata",()=>{
  const {issues,count}=audit();
  assert.ok(count>=75);
  assert.deepEqual(issues.filter(x=>!x.includes("Missing destination")),[]);
  const blog=read("blog.html");
  const guides=[...blog.matchAll(/data-kind="guide" href="\/([^"]+)"/g)].map(m=>m[1]).filter(f=>read(f).includes('class="guide reading"'));
  assert.ok(guides.length>=5);
  for(const file of guides) {
    const page=read(file);
    assert.ok(!issues.some(x=>x.startsWith(file+" · ")),file);
    assert.ok(read("sitemap.xml").includes("/"+file+"</loc>"));
    const data=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(data.mainEntityOfPage,"https://humansounding.com/"+file);
    assert.ok(page.includes("<h1>"+data.headline+"</h1>"));
    assert.doesNotMatch(page,/—/);
    // The contrast guide intentionally teaches this exact quoted construction.
    if(file!=="why-does-chatgpt-say-not-just.html") assert.doesNotMatch(page,/not just\b/i);
  }
});

test("each export matches one chart, method and unit",()=>{
  const hub=read("models.html");
  const records=JSON.parse(read("research/comparisons.json"));
  const ids=[...new Set(records.map(r=>r.comparison))];
  assert.equal(ids.length,(hub.match(/class="plot"/g)||[]).length);
  assert.equal(records.length,read("research/comparisons.csv").trim().split("\n").length-1);
  for(const id of ids){
    const rows=records.filter(r=>r.comparison===id);
    const svg=read("research/"+id+".svg");
    const panel=hub.split('class="plot" id="'+id+'">')[1].split("</section>")[0];
    assert.deepEqual(rows.map(r=>r.value),[...panel.matchAll(/<b>([\d.]+)<\/b>/g)].map(m=>Number(m[1])));
    assert.equal(new Set(rows.map(r=>r.unit)).size,1);
    assert.ok(panel.includes('data-copy="'+id+'"'));
    for(const r of rows){
      assert.ok(svg.includes(">"+r.value.toFixed(2)+"</text>"));
      assert.ok(r.references.startsWith("https://") && r.method && svg.includes(r.unit));
    }
  }
});

test("weekly performance uses closed windows, weighted positions and unknowns for missing data",async()=>{
  assert.deepEqual(periods("2026-12-21"),[{startDate:"2026-12-11",endDate:"2026-12-17"},{startDate:"2026-12-04",endDate:"2026-12-10"}]);
  assert.equal(bingDate("/Date(1316156400000-0700)/"),"2011-09-16");
  assert.equal(summarize([]),null);
  const rows=[{keys:["example"],clicks:2,impressions:20,position:5},{keys:["example"],clicks:0,impressions:80,position:10}];
  assert.deepEqual(summarize(rows),{clicks:2,impressions:100,ctrPercent:2,position:9});
  assert.equal(opportunities(rows)[0].query,"example");
  assert.equal(summarize([{clicks:1,impressions:5}]).position,null);
  assert.match((await performanceReport({})).Bing.status,/No Bing/);
  await assert.rejects(performanceReport({GITHUB_ACTIONS:"true"}));
});

test("growth measurement fixes the launch dates and keeps missing pages unknown",()=>{
  assert.deepEqual(growthPeriods("2026-12-22"),[]);
  assert.deepEqual(growthPeriods("2026-12-23"),[{label:"Baseline (28 days)",startDate:"2026-11-26",endDate:"2026-12-23"}]);
  const windows=growthPeriods("2027-01-04");
  assert.deepEqual(windows[1],{label:"After launch (partial)",startDate:"2026-12-25",endDate:"2027-01-04"});
  const post=growthPeriods("2027-02-01")[1];
  assert.equal(post.endDate,"2027-01-21");
  const result=cohortRows(post,[{keys:["2026-12-25"],clicks:1,impressions:12,position:4}],
    [{keys:["https://humansounding.com/"+growthCohort[0]],clicks:1,impressions:12,position:4}]);
  assert.equal(result.expectedDays,28);
  assert.equal(result.returnedDays,1);
  assert.equal(result.pages[0].metrics.impressions,12);
  assert.equal(result.pages[1].metrics,null);
  for(const path of growthCohort) assert.ok(read("sitemap.xml").includes("/"+path+"</loc>"));
});
