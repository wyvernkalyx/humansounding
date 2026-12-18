// Local, dependency-free audit of public output. No credentials or visitor data.
import {existsSync,readFileSync,readdirSync,appendFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const base="https://humansounding.com/";
const read=p=>readFileSync(p,"utf8");
const page=u=>u.pathname.slice(1)||"index.html";
export function audit() {
  const warnings=new Set(), seen=new Map(), pages=new Map(), incoming=new Set(), external=new Set();
  const warn=(p,msg)=>warnings.add(p+" · "+msg);
  const sitemap=[...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  const listed=new Set(sitemap);
  if(listed.size!==sitemap.length) warn("sitemap.xml","Remove repeated URLs");
  if(!/^Sitemap:\s*https:\/\/humansounding\.com\/sitemap\.xml\s*$/mi.test(read("robots.txt"))) warn("robots.txt","Restore the sitemap reference");
  for(const dir of ["","blog/"]) for(const name of readdirSync(dir||".").sort()){
    if(!/^[\w-]+\.html$/.test(name)) continue;
    const file=dir+name;
    const html=read(file).replace(/<!--[\s\S]*?-->/g,"");
    const url=base+(file==="index.html"?"":file);
    const skip=file==="human-or-ai.html"||/<meta name="robots"[^>]*noindex/i.test(html);
    pages.set(file,{html,url,skip});
    if(skip) {
      if(listed.has(url)) warn(file,"Remove excluded page from sitemap");
      continue;
    }
    if(!listed.has(url)) warn(file,"Add canonical URL to sitemap");
    if(!html.includes('<link rel="canonical" href="'+url+'"')) warn(file,"Check canonical URL");
    if((html.match(/<h1\b/gi)||[]).length!==1) warn(file,"Check main heading");
    for(const [type,re] of [["title",/<title>(.*?)<\/title>/gi],["description",/<meta name="description" content="([^"]+)"/gi]]) {
      const values=[...html.matchAll(re)];
      const value=values[0]?.[1].trim();
      if(!value||values.length!==1) warn(file,"Provide one "+type);
      else if(seen.has(type+value)) warn(file,"Duplicate "+type+" with "+seen.get(type+value));
      else seen.set(type+value,file);
    }
    for(const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { JSON.parse(m[1]); } catch {warn(file,"Repair JSON-LD");}
    }
  }
  for(const url of listed) if(!url.startsWith(base)||!pages.has(page(new URL(url)))) warn("sitemap.xml","Check missing or off-site URL "+url);
  let links=0;
  for(const [file,{html,url,skip}] of pages) {
    if(skip) continue;
    const staticHtml=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,m=>m.split(">")[0]+">");
    for(const m of staticHtml.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) {
      let target;
      try { target=new URL(m[1],url); } catch {warn(file,"Malformed address");continue;}
      if(!/^https?:$/.test(target.protocol)) continue;
      if(target.origin!==new URL(base).origin) {external.add(target.href);continue;}
      links++;
      const path=page(target);
      if(!existsSync(path)) {warn(file,"Missing destination "+path);continue;}
      if(path!==file) incoming.add(path);
      const id=target.hash.slice(1);
      if(!id||!pages.has(path)) continue;
      const dest=pages.get(path).html;
      if(!dest.includes('id="'+id+'"')&&!dest.includes('data-hash="'+id+'"')&&!dest.includes('data-filter="'+id+'"'))
        warn(file,"Check fragment "+path+"#"+id);
    }
  }
  for(const [path,p] of pages) if(!p.skip&&path!=="index.html"&&!incoming.has(path)) warn(path,"Add a static internal link");
  return {count:listed.size,links,external:external.size,issues:[...warnings]};
}
export function reportSeo(){
  const {count,links,external,issues}=audit();
  const summary=["### Weekly search health","",count+" sitemap URLs, "+links+" internal links and asset references checked. "+external+" unique external links inventoried only.",
    "Search performance and index status require the private webmaster review. Sitemap inclusion alone says nothing about indexing.",
    "",issues.length?issues.length+" items to review":"No local issues detected.",
    ...issues.slice(0,60).map(x=>"- "+x.replace(/[^\w .#·/-]/g,"").slice(0,180))].join("\n")+"\n";
  console.log(summary);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,"\n"+summary);
  if(issues.length)console.warn("::warning::Review search health findings in the weekly summary");
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) reportSeo();
