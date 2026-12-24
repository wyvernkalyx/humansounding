// No report files, annotations with query data, or public artifacts.
import {pathToFileURL} from "node:url";
import {google,periods} from "./search-performance.mjs";
const properties=["https://humansounding.com/","sc-domain:humansounding.com"];
async function request(token,url,body) {
  const res=await fetch(url,{headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    ...(body?{method:"POST",body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(20000)});
  if(!res.ok) throw Error("Google request failed");
  return res.json();
}
export function reportRows(property,result) {
  const {reports,inspection,requested}=result;
  const completed=inspection.filter(x=>x.verdict);
  const summary=[
    ["HumanSounding | Google Search Console",property],
    ["Web search · Pacific dates","Final data only. Missing days and hidden queries are not zeros."],
    ["Start","End","Days returned","Clicks","Impressions","CTR (%)","Mean position"],
    ...reports.map(r=>[r.startDate,r.endDate,r.daysReturned,...["clicks","impressions","ctrPercent","position"].map(k=>r.metrics?.[k]??"Unavailable")])
  ];
  const [a,b]=reports;
  if(reports.every(r=>r.daysReturned===7&&r.metrics)){
    summary.push(["Week over week","CTR in points","",...["clicks","impressions","ctrPercent","position"].map(k=>
      [a.metrics[k],b.metrics[k]].every(Number.isFinite)?+(a.metrics[k]-b.metrics[k]).toFixed(2):"Unavailable")]);
  }
  for(const r of reports){
    for(const [key,title] of [["topPages","Landing pages"],["topQueries","Top queries"]]) {
      summary.push([], [title,r.endDate,"Clicks","Impressions","CTR (%)","Mean position"]);
      for(const row of r[key]) summary.push([row.keys[0],"",row.clicks,row.impressions,+(row.ctr*100).toFixed(2),+row.position.toFixed(2)]);
    }
    summary.push([],["Review leads",r.endDate,"Clicks","Impressions","CTR (%)","Mean position","Suggested check"]);
    for(const q of r.queries) summary.push([q.query,"",q.clicks,q.impressions,q.ctrPercent??"",q.position??"",q.review]);
    if(!r.queries.length)summary.push(["No qualifying rows returned"]);
  }
  summary.push([],["Growth experiment","Launch December 24, 2026. Missing rows are not zeros."]);
  for(const g of result.growth||[]) {
    summary.push([g.label,g.startDate,g.endDate,"Days returned",g.returnedDays,"Expected",g.expectedDays],
      ["Landing page","","Clicks","Impressions","CTR (%)","Mean position","Coverage"]);
    const cells=m=>["clicks","impressions","ctrPercent","position"].map(k=>m?.[k]??"Unavailable");
    summary.push(["Property total","",...cells(g.metrics),g.returnedDays===g.expectedDays?"All dates returned":"Partial dates"]);
    for(const p of g.pages) summary.push(["https://humansounding.com/"+p.path,"",...cells(p.metrics),p.metrics?"Page row returned":"No page row returned"]);
  }
  if(!result.growth?.length) summary.push(["No completed baseline or post-launch date available yet"]);
  summary.push([],["URL inspection at run time","Sitemap URLs",requested,"Inspected",completed.length,"Pass",completed.filter(x=>x.verdict==="PASS").length],
    ["URL","Verdict","Coverage"]);
  for(const x of inspection)summary.push([x.inspectionUrl,x.verdict||"Unavailable",x.coverage||x.error||""]);
  return summary;
}
export async function weekly(env=process.env){
  let stage="configuration";
  try {
    const {GSC_ACCESS_TOKEN:token,GSC_SHEET_ID:id}=env;
    if(!token||!/^[a-zA-Z0-9_-]{20,160}$/.test(id||"")) throw Error();
    stage="Search Console property permissions";
    const {siteEntry=[]}=await request(token,"https://www.googleapis.com/webmasters/v3/sites");
    const property=properties.find(p=>(!env.GSC_PROPERTY||p===env.GSC_PROPERTY)&&
      siteEntry.some(x=>x.siteUrl===p&&["siteRestrictedUser","siteFullUser","siteOwner"].includes(x.permissionLevel)));
    if(!property) throw Error();
    stage="read-only Search Analytics";
    const result=await google(periods(),{GSC_ACCESS_TOKEN:token,GSC_PROPERTY:property});
    const rows=reportRows(property,result);
    stage="private Sheets destination";
    const url="https://sheets.googleapis.com/v4/spreadsheets/"+id;
    const title="GSC "+result.reports[0].endDate;
    const book=await request(token,url+"?fields=sheets(properties(sheetId,title))");
    const old=book.sheets.find(s=>s.properties.title===title);
    // One atomic update, including sheet creation. Use literal strings for
    // queries so a leading equals sign cannot turn into a spreadsheet formula.
    const sheetId=Number(title.slice(4).replaceAll("-",""));
    if(old && old.properties.sheetId!==sheetId) throw Error("Reserved tab name already used");
    const requests=old?[]:[{addSheet:{properties:{sheetId,title,gridProperties:{frozenRowCount:3}}}}];
    requests.push({updateCells:{range:{sheetId,startRowIndex:0,startColumnIndex:0,endColumnIndex:7},
      fields:"userEnteredValue",rows:rows.map(row=>({values:row.map(v=>({userEnteredValue:typeof v==="number"?{numberValue:v}:{stringValue:String(v)}}))}))}});
    for(const [startIndex,endIndex,pixelSize] of [[0,1,390],[1,2,175],[2,6,140],[6,7,440]])
      requests.push({updateDimensionProperties:{range:{sheetId,dimension:"COLUMNS",startIndex,endIndex},properties:{pixelSize},fields:"pixelSize"}});
    await request(token,url+":batchUpdate",{requests});
    return result.inspection.filter(x=>x.verdict).length===result.requested&&result.reports.every(r=>r.daysReturned===7);
  } catch {throw Error("Check "+stage+". No report data logged.");}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const complete=await weekly();
    console.log(complete?"Private Search Console report updated.":"::warning::Private report updated with incomplete coverage. See the sheet.");
  } catch(e) {console.error("::error::"+e.message);process.exitCode=1;}
}
