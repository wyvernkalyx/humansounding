// Private companion to the public site audit. Never log a query or API key in Actions.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const site="https://humansounding.com/";
const shift=(iso,n)=>new Date(Date.parse(iso)+n*86400000).toISOString().slice(0,10);
export function periods(today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Los_Angeles"}).format(new Date())) {
  // Allow three complete days for processing. Never fill a missing day with zeros.
  return [4,11].map(n=>({startDate:shift(today,-n-6),endDate:shift(today,-n)}));
}
// Fixed launch cohort; the release day is excluded. A partial post-launch
// period is shown as such, never compared as though it were a full 28 days.
export const growthCohort = [
  "why-does-chatgpt-say-not-just.html", "why-does-ai-use-rule-of-three.html",
  "for-teachers-and-editors.html", "words-ai-overuses.html",
  "why-does-ai-writing-sound-like-ai.html", "make-ai-writing-sound-human.html",
  "edit-ai-written-email.html", "why-does-ai-use-em-dashes.html"
];
export function growthPeriods(lastFinalDate) {
  const baseline={label:"Baseline (28 days)",startDate:"2026-11-26",endDate:"2026-12-23"};
  const post={label:"After launch (28 days)",startDate:"2026-12-25",endDate:"2027-01-21"};
  const windows=[];
  if(lastFinalDate>=baseline.endDate) windows.push(baseline);
  if(lastFinalDate>=post.startDate) windows.push(lastFinalDate>=post.endDate?post:
    {...post,label:"After launch (partial)",endDate:lastFinalDate});
  return windows;
}
export function cohortRows(window,dayRows,pageRows) {
  const expectedDays=Math.round((Date.parse(window.endDate)-Date.parse(window.startDate))/86400000)+1;
  const returnedDays=new Set((dayRows||[]).map(r=>r.keys?.[0]).filter(d=>d>=window.startDate&&d<=window.endDate)).size;
  return {...window,expectedDays,returnedDays,metrics:summarize(dayRows),pages:growthCohort.map(path=>{
    const matches=(pageRows||[]).filter(r=>r.keys?.[0]===site+path);
    return {path,metrics:summarize(matches)};
  })};
}
export function summarize(rows) {
  if(!rows?.length) return null;
  let clicks=0,impressions=0,weighted=0;
  for(const r of rows) {
    if(![r.clicks,r.impressions].every(n=>Number.isFinite(n)&&n>=0)) throw Error("Invalid data");
    clicks+=r.clicks;
    impressions+=r.impressions;
    weighted+=r.position*r.impressions;
  }
  return {clicks,impressions,ctrPercent:impressions?+(100*clicks/impressions).toFixed(2):null,
    position:impressions&&Number.isFinite(weighted)?+(weighted/impressions).toFixed(2):null};
}
export function opportunities(rows) {
  const grouped=new Map();
  for(const r of rows||[]) {
    const key=r.keys[0];
    if(!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(r);
  }
  return [...grouped].map(([query,data])=>({query,...summarize(data)}))
    .filter(x=>x.impressions>=10 && (x.clicks===0 || (x.position>=4&&x.position<=15)))
    .sort((a,b)=>b.impressions-a.impressions).slice(0,5).map(r=>({...r,
      review:r.clicks===0?"Check whether the search result answers the query.":"Check the landing page for missing examples and internal links."}));
}
async function json(url,options={}) {
  const r=await fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!r.ok) throw Error("Provider unavailable");
  return r.json();
}
export async function google(windows,env) {
  if(!env.GSC_ACCESS_TOKEN) return {status:"No Google access token"};
  const siteUrl=env.GSC_PROPERTY||site;
  if(![site,"sc-domain:humansounding.com"].includes(siteUrl)) throw Error("Wrong property");
  const post=(url,body)=>json(url,{method:"POST",headers:{Authorization:"Bearer "+env.GSC_ACCESS_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const query=(period,dimensions)=>post("https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(siteUrl)+"/searchAnalytics/query",{...period,type:"web",dataState:"final",dimensions,rowLimit:2500});
  const reports=await Promise.all(windows.map(async period=>{
    const [days,queries,urls]=await Promise.all([query(period,["date"]),query(period,["query"]),query(period,["page"])]);
    return {...period,daysReturned:days.rows?.length||0,metrics:summarize(days.rows),queries:opportunities(queries.rows),topQueries:queries.rows?.slice(0,10)||[],topPages:urls.rows?.slice(0,10)||[]};
  }));
  // Read the fixed campaign windows only in the existing private report.
  // Analytics may omit rows: absent page data or days are not invented zeros.
  const growth=await Promise.all(growthPeriods(windows[0].endDate).map(async period=>{
    const {label,...dates}=period;
    const [days,pages]=await Promise.all([query(dates,["date"]),query(dates,["page"])]);
    return cohortRows(period,days.rows,pages.rows);
  }));
  const inspection=[];
  const urls=[...readFileSync("sitemap.xml","utf8").matchAll(/<loc>(https:\/\/humansounding\.com\/[^<]*)<\/loc>/g)].map(m=>m[1]);
  for(const inspectionUrl of urls.slice(0,150)){
    try {
      const result=await post("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",{inspectionUrl,siteUrl});
      const status=result.inspectionResult.indexStatusResult;
      inspection.push({inspectionUrl,verdict:status.verdict,coverage:status.coverageState});
    } catch { inspection.push({inspectionUrl,error:"Inspection incomplete"}); break; }
  }
  return {scope:"Google web, final data, Pacific dates",reports,growth,inspection,requested:urls.length};
}
export function bingDate(s) {
  const match=/^\/Date\((\d+)([+-]\d{2})?(\d{2})?\)\/$/.exec(s);
  if(!match) throw Error("Unexpected Bing date");
  const mins=Number(match[2]||0)*60+(match[2]?.startsWith("-")?-1:1)*Number(match[3]||0);
  return new Date(Number(match[1])+mins*60000).toISOString().slice(0,10);
}
async function bing(windows,env) {
  if(!env.BING_WEBMASTER_KEY) return {status:"No Bing Webmaster access key"};
  const get=async method=>{
    const url=new URL("https://ssl.bing.com/webmaster/api.svc/json/"+method);
    url.search=new URLSearchParams({siteUrl:site,apikey:env.BING_WEBMASTER_KEY});
    const data=(await json(url)).d;
    if(!Array.isArray(data)) throw Error("Incomplete provider data");
    return data.map(r=>({date:bingDate(r.Date),clicks:r.Clicks,impressions:r.Impressions,keys:[r.Query],position:r.AvgImpressionPosition}));
  };
  const [days,queries]=await Promise.all([get("GetRankAndTrafficStats"),get("GetQueryStats")]);
  return {scope:"Bing reported traffic across verticals. Query rows are top results only.",reports:windows.map(period=>{
    const within=r=>r.date>=period.startDate&&r.date<=period.endDate;
    const found=days.filter(within);
    return {...period,daysReturned:new Set(found.map(r=>r.date)).size,metrics:summarize(found),queries:opportunities(queries.filter(within))};
  })};
}
export async function performanceReport(env=process.env) {
  if(env.GITHUB_ACTIONS) throw Error("Run only in a private environment");
  const windows=periods();
  const [Google,Bing]=await Promise.all([google,bing].map(provider=>provider(windows,env).catch(()=>({status:"Incomplete. Check authorization and provider response."}))));
  return {windows,Google,Bing};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await performanceReport(),null,2));
