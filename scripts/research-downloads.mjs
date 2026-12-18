import {mkdirSync,writeFileSync} from "node:fs";
import {checked} from "./model-evidence.mjs";

const text = html => html.replace(/<[^>]+>/g,"").replaceAll("&amp;","&").trim();
const xml = v => v.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const csv = v => '"'+String(v).replaceAll('"','""')+'"';

export function downloads(panels) {
  mkdirSync("research",{recursive:true});
  const records = [];
  for (const {id,title,metric,method,source,label,rows} of panels) {
    const url="https://humansounding.com/models.html#"+id;
    const sources=[...source.matchAll(/href="([^"]+)"/g)].map(m=>new URL(m[1],url).href);
    const max=Math.max(...rows.flatMap(r=>r.slice(1)));
    const bars=[];
    for (const [name,...values] of rows) {
      values.forEach((v,i)=>{
        const condition=values.length===2 ? (i?"Paragraphs only":"Standard prompt") : "";
        const human=name.startsWith("Human");
        const y=185+bars.length*42;
        const color=human?"#a46704":i?"#34638e":"#176048";
        bars.push(`<text x="36" y="${y}">${xml(name)}</text><text x="282" y="${y}" font-size="16">${condition}</text><rect x="446" y="${y-15}" width="${(460*v/max).toFixed(2)}" height="16" fill="${color}"/><text x="982" y="${y}" text-anchor="end">${v.toFixed(2)}</text>`);
        records.push({comparison:id,study:text(title),sample:name,condition,value:Number(v.toFixed(2)),unit:metric,evidence:label,method:text(method),source:text(source),references:sources.join(" | "),chart:url,verified:checked});
      });
    }
    const h=280+42*bars.length;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 ${h}" width="1024" height="${h}" role="img" aria-labelledby="title desc">
<title id="title">${xml(text(title))}</title><desc id="desc">${xml(metric+". "+text(method)+" "+text(source))}</desc>
<rect width="100%" height="100%" fill="#faf9f4"/>
<g fill="#18382d" font-family="Arial,sans-serif" font-size="20">
<text x="36" y="44" font-size="18" font-weight="bold">HumanSounding   /   ${label}   /   ${checked}</text>
<text x="36" y="92" font-size="29" font-weight="bold">${xml(text(title))}</text>
<text x="36" y="132">${xml(metric)}</text>
${bars.join("\n")}
<text x="36" y="${h-70}" font-size="17">${xml(text(source).split(" · ")[0].split(". ")[0].slice(0,88))}</text>
<text x="36" y="${h-32}" font-size="17">Method and sources at ${url}</text></g></svg>\n`;
    writeFileSync("research/"+id+".svg",svg);
  }
  const fields=Object.keys(records[0]);
  writeFileSync("research/comparisons.csv",[fields.join(","),...records.map(r=>fields.map(k=>csv(r[k])).join(","))].join("\n")+"\n");
  writeFileSync("research/comparisons.json",JSON.stringify(records,null,2)+"\n");
}
