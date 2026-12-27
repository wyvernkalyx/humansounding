// Build from the repository root, including after each new column.
import { researchFollow } from "./research-follow.mjs";
import {readFileSync, readdirSync, writeFileSync, appendFileSync} from "node:fs";
import {downloads} from "./research-downloads.mjs";
import {checked, trueStandard, freeburg, analysis, recap, claude, pairs, essays, answers, guidance} from "./model-evidence.mjs";

const read = path => readFileSync(path,"utf8");
const esc = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const fmt = n => {
  if (!Number.isFinite(n) || n < 0) throw Error("Invalid rate");
  return n.toFixed(2);
};
const num = n => n.toLocaleString("en-US");
const date = iso => new Date(iso+"T00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",month:"long",day:"numeric",year:"numeric"});
const pathFor = name => "model-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".html";
const link = name => `<a href="/${pathFor(name)}">${esc(name)}</a>`;
const labels = {
  Measured:"We counted matches in our own samples.",
  "Independently measured":"Another research team published the counts.",
  Calculated:"We estimated a rate from published averages.",
  Observed:"A reader or reviewer described a pattern without counting it.",
  Superseded:"New evidence narrowed an earlier claim. The original result stays on record."
};
const badge = label => `<a class="evidence" href="/models.html#evidence">${label}</a>`;
const outside = "Independently measured";
const profiles = new Map(), panels = [];
function add(name,summary,prompt,group,detail="") {
  if (profiles.has(name)) throw Error("Duplicate "+name);
  profiles.set(name,{summary,prompt,groups:[group],detail});
}
function group(id,title,method,source,rows,metric="Em dashes per 1,000 words",label=outside) {
  const max = Math.max(...rows.flatMap(r=>r.slice(1)));
  if (!max) throw Error(id);
  const paired = rows[0].length===3;
  const bars = rows.map(([name,...values])=>{
    const caption = profiles.has(name) ? link(name) : esc(name);
    const series = values.map((v,i)=>`<span class="track"><i style="width:${fmt(100*v/max)}%"></i></span><b>${fmt(v)}</b>`).join("");
    return `<div class="measure${name.startsWith("Human")?" human":""}"><span>${caption}</span><div class="values">${series}</div></div>`;
  }).join("\n");
  const panel = `<section class="plot" id="${id}">
${badge(label)}
<h2>${title}</h2>
<p>${method}</p>
<h3>${metric}</h3>
${paired?'<p class="legend">Upper bar · Standard prompt &nbsp; / &nbsp; Lower bar · Paragraphs only</p>':""}
${bars}
<p class="source">${source}</p>
</section>`;
  panels.push({id,title,panel,metric,method,source,label,rows});
  return panel;
}
const ts = `<a href="${trueStandard}">TrueStandard, November 20, 2026</a>. Each model wrote 105 drafts from 35 prompts across seven genres. The researchers requested about 300 words and left the style open. This study has no human sample.`;
const code = "Claude Code added its own instructions. The four models ran on the same day. The study did not test the Claude app or API.";
const api = "The researchers used the providers’ APIs at low reasoning effort. Models spent different amounts of time reasoning. Compare these two models only within this test.";
const claudeNotes = [
  "September’s separate test gave 9.55. Repeating the test in November changed the result even for the same version.",
  "All three runs came in below half a dash per thousand words. The researchers also counted 2.43 matches per thousand across their 23 writing checks.",
  "The first two runs had no em dashes. The third accounted for every one in the sample.",
  "The researchers counted zero in 32,831 words. A new draft can still contain one."
];
const prompts = [
  "Keep interruptions short. Move an aside to its own sentence if it breaks the flow.",
  "Read the draft for pace. Combine short sentences only when the second explains the first.",
  "Keep the punctuation in direct quotations. Use a separate sentence for a long explanation.",
  "Preserve the punctuation in my examples, including any em dashes. Edit only the surrounding prose."
];
claude.forEach(([name,v,ci,runs],i)=>add(name,
  `TrueStandard counted ${fmt(v)} em dashes per 1,000 words. ${claudeNotes[i]}`,prompts[i],"claude",
  `<p>Rates in the three runs were ${runs.map(fmt).join(", ")}. The study gives a 95% interval of ${ci.map(fmt).join(" to ")} per 1,000 words.</p>`));
group("claude","Claude through Claude Code",code,ts,claude.map(r=>r.slice(0,2)));
add("Claude Fable 5.1","Artificial Analysis counted 6.4 em dashes per answer. Its follow-up found about one dash per twenty answers from Fable 5.2. Answer length also changed.",
  "Keep the key detail in the main sentence. Put long explanations in their own paragraph.","fable");
profiles.get("Claude Fable 5.2").groups.push("fable");
group("fable","Fable 5.1 and Fable 5.2",
  "Artificial Analysis reported 43% shorter answers from Fable 5.2. It counted about one dash every twenty answers, or 0.05 per answer. Length affects the count. This chart uses answers as the denominator.",
  '<a href="https://www.linkedin.com/pulse/how-claude-fable-52s-personality-changed-from-51-blhuc/">Artificial Analysis, November 16, 2026</a> · <a href="https://artificialanalysis.ai/evaluations/aa-personalitybench">AA-PersonalityBench</a> uses 900 prompts. No human reference. Keep these results separate from the Claude Code drafts.',
  [["Claude Fable 5.1",6.4],["Claude Fable 5.2",1/20]],"Em dashes per answer");
pairs.forEach((pair,i)=>{
  for (const [name,v,total] of pair) {
    const extra = name==="Gemini 4 Neon" ? " The list-of-three check flagged 61.9% of drafts." : "";
    add(name,`In short first drafts, TrueStandard counted ${fmt(v)} em dashes per 1,000 words. Its full set of 23 checks returned ${fmt(total)} matches per 1,000 words. The checks use thresholds, so a single dash can pass unflagged.${extra}`,
      name.includes("Neon") ? "Check each three-part list. Cut the weakest item if it repeats a point." :
      v>4 ? "Circle every aside. Keep the ones that clarify the argument and cut the rest." : "Lead with the answer. Include a concrete example and spell out any important exception.",
      "pair"+i);
  }
  group("pair"+i,pair.map(r=>r[0]).join(" and "),api,ts,pair.map(r=>r.slice(0,2)));
});
for (const {name,words,dashes,headings} of answers) {
  const rates = words.map((w,i)=>1000*dashes[i]/w);
  const profile = profiles.get(name);
  const id = name.endsWith("Sol")?"sol":"astra";
  profile.groups.push(id);
  profile.detail = `<h2>How the answers changed</h2>
<p>${badge(outside)} Artificial Analysis counted ${headings[0]} headings per answer for the earlier release and ${headings[1]} for ${name}. The answers also got shorter.</p>
<p>The chart below uses questions. The writing test uses short drafts. Keep the results separate even though the units match.</p>`;
  group(id,name+" and its predecessor",
    `Average length fell from ${words[0]} to ${words[1]} words. Average em dashes per answer fell from ${fmt(dashes[0])} to ${fmt(dashes[1])}. We divided each dash average by the corresponding word average and multiplied by 1,000. Rounded inputs make these estimates approximate.`,
    `<a href="${analysis}">Artificial Analysis, November 19, 2026</a> · <a href="${recap}">Reported averages</a> · <a href="https://artificialanalysis.ai/evaluations/aa-personalitybench">AA-PersonalityBench</a> uses 900 questions. No matching human answers were available.`,
    [["Earlier release",rates[0]],[name,rates[1]]],"Estimated em dashes per 1,000 words","Calculated");
}
for (const [name,base,plain,md] of essays) {
  const note = name==="Gemini 2.5 Pro"?"Three topics":"Ten topics";
  add(name,`When Freeburg requested plain paragraphs, the em dash rate ${plain===base?"held at "+fmt(base):"went from "+fmt(base)+" to "+fmt(plain)} per 1,000 words. Freeburg counted ${fmt(md)} Markdown features per 1,000 words under the standard prompt. That count covers headings, lists and bold text.`,
    plain>=base?"Write in paragraphs. After drafting, review punctuation separately and split any sentence that is hard to follow.":"Write the essay in paragraphs. Leave out headings, lists and bold text. Keep the examples.",
    "essays",`<p>${note} per condition. The instruction limited formatting and allowed em dashes. The paper tested an explicit dash ban separately.</p>`);
}
group("essays","What changed when the prompt asked for paragraphs?",
  "Each model wrote essays of about 1,000 words on ten topics per condition. Gemini 2.5 Pro covered three. The second prompt ruled out Markdown formatting. The gold bar shows a separate human reference, eight published essays totaling 57,232 words.",
  `<a href="${freeburg}">E. M. Freeburg, Table 1, March 2026</a>. The human authors used between 0.33 and 17.12 dashes per thousand words. The weighted mean hides that spread.`,
  [...essays.map(r=>r.slice(0,3)),["Human essays",3.23]]);

const {corpora,rules,version} = JSON.parse(read("scripts/august-sample.json"));
if (version!=="2026-09-01") throw Error("Review the August snapshot before changing the model profiles");
const names = corpora.map(c=>c.name.split(",")[0]==="Human"?c.name.replace(",",""):c.name.split(",")[0]);
const metrics = ["em_dash","slop_words","negative_parallelism","contrastive_negation","rule_of_three"].map(id=>rules.find(r=>r.id===id));
const range = (rule,c) => rule.intervals[c.key].map(fmt).join(" to ");
for (const [i,c] of corpora.entries()) {
  if (c.human) continue;
  const [summary,prompt] = guidance[c.key];
  const rows = metrics.map(r=>`<tr><th scope="row"><a href="/ai-writing-tells.html#${r.id.replaceAll("_","-")}">${esc(r.label)}</a></th><td>${fmt(r.rates[c.key])}</td><td>${range(r,c)}</td></tr>`);
  add(names[i],summary,prompt,"aug-em_dash",
    `<p>We checked ${c.documents} drafts totaling ${num(c.words)} words.</p>
<table><caption>Matches per 1,000 words</caption><thead><tr><th>Pattern</th><th>Rate</th><th>95% interval</th></tr></thead><tbody>${rows.join("\n")}</tbody></table>
<p>We resampled whole documents 2,000 times to estimate the intervals. <a href="/models.html#aug-slop_words">Compare vocabulary and sentence structure with human writing</a>.</p>`);
}
for (const r of metrics) {
  group("aug-"+r.id,"August 2026 · "+esc(r.label),
    "We used the same rules for four AI samples and two human collections. The writing tasks covered eight genres. We gave the models no style instructions. Length and genre mix varied. The gold bars show 40 Medium articles and 25 newsletters.",
    `<a href="/blog/every-tell-belongs-to-one-model.html">HumanSounding study</a> · <a href="/scripts/august-sample.json">Published rates</a> · <a href="/ai-writing-tells.html#${r.id.replaceAll("_","-")}">Definition and intervals</a>. Each match is a reason to read the passage. It cannot establish authorship.`,
    corpora.map((c,i)=>[names[i],r.rates[c.key]]),"Matches per 1,000 words","Measured");
}
add("GPT-6.3 Astra","Dan Shipper reported that Astra sometimes gave a brief answer even when the task called for a longer explanation. His account gives no sample size or punctuation counts.",
  "Explain each step with a worked example. Include the assumptions and one case where your advice would change.",null,
  `<p><a href="https://x.com/danshipper/status/2131467108550905874">Shipper’s account</a> appears in our <a href="/blog/2026-12-14.html">December 14 column</a>. We have no matched human comparison or vocabulary counts for this release. The measurements for ${link("GPT-6.2 Astra")} apply to that earlier version.</p>`);

// Match explicit versions only. In particular, Sonnet 5.5 is not Sonnet 5.
// Product-only mentions cannot identify the August ChatGPT sample.
const editions = readdirSync("blog").filter(f=>/^\d{4}-\d\d-\d\d\.html$/.test(f)).sort().reverse().map(file=>{
  const html=read("blog/"+file);
  const body=[...html.matchAll(/<(?:h1|p class="body")>(.*?)<\/(?:h1|p)>/gs)].map(m=>m[1].replace(/<[^>]*>/g,"")).join(" ");
  return {file,iso:file.slice(0,10),body};
});
function mentions(name,body) {
  if (["ChatGPT","Gemini Flash"].includes(name)) return false;
  const token=name.replace(/^Claude /,"").replaceAll(".","\\.").replaceAll("-","[- ‑]");
  return new RegExp("\\b"+token+"\\b(?!\\.\\d|[- ](?:mini|nano|lite|pro|flash|preview)\\b)","i").test(body);
}
const recent = editions[0];
const paths = new Set();
function page(file,title,description,content,modified=checked) {
  if (paths.has(file)) throw Error("Duplicate URL "+file);
  paths.add(file);
  const url = "https://humansounding.com/"+file;
  const data = {"@context":"https://schema.org","@type":file==="models.html"?"CollectionPage":"WebPage",name:title,url,description,datePublished:checked,dateModified:modified,publisher:{"@type":"Organization",name:"HumanSounding",url:"https://humansounding.com/"}};
  writeFileSync(file,`<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | HumanSounding</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="https://humansounding.com/og.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(data)}</script>
<script>try{document.documentElement.dataset.theme=localStorage.getItem("hs_theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch{}</script>
<link rel="stylesheet" href="/assets/site.css?v=20261227-follow">
<link rel="stylesheet" href="/assets/models.css${file==="models.html"?"?v=4":""}">
</head><body>
<nav id="topnav" aria-label="Site"><div class="in"><a href="/">HumanSounding</a> <a href="/models.html">Models</a> <a href="/blog.html">Research</a> <a href="/checker.html">Check a draft</a></div></nav>
<main class="atlas">
${content}
</main>
${researchFollow}
<footer class="site"><div class="in"><a href="/about.html">About our research</a><a href="/archive.html">All columns</a><button id="themeBtn" aria-label="Toggle dark mode">◐ Theme</button></div></footer>
<script src="/assets/site.js?v=20261218"></script>
${file==="models.html"?'<script src="/assets/models.js?v=4"></script>':""}
</body></html>
`);
}
const entries = [...profiles].sort(([a],[b])=>a.localeCompare(b,"en",{numeric:true}));
for (const [name,p] of entries) {
  const studies = p.groups.filter(Boolean).map(id=>panels.find(x=>x.id===id));
  const hits = editions.filter(e=>mentions(name,e.body));
  const evidence = studies[0]?.id.startsWith("aug")?"Measured":studies.length?outside:"Observed";
  const related = hits.map(e=>`<a href="/blog/${e.file}">${date(e.iso)}</a>`).join(" · ");
  page(pathFor(name),name+" writing habits and evidence",name+" writing profile. "+p.summary.split(/(?<=\.) /)[0],
    `<a href="/models.html">← All model profiles</a>
<div class="columns">
<div><h1>${name}</h1>
${badge(evidence)}
<p class="lead">${p.summary}</p>
${p.detail}
${studies.length && evidence===outside?'<p>These figures give no separate rate for individual words. A word choice alone cannot identify a model.</p>':""}
<p class="source">Evidence checked ${date(checked)}</p></div>
<aside><span class="eyebrow">Prompt to try</span><blockquote>${p.prompt}</blockquote>
<p>An editing suggestion from HumanSounding. We haven’t tested its effect on these rates.</p><a href="/checker.html">Check your draft →</a></aside>
</div>
${studies.map(s=>s.panel).join("\n")}
${related?`<h2>Weekly columns mentioning ${name}</h2><p>${related}</p>`:""}
<p><a href="/models.html#${studies[0]?.id||"directory"}">Explore other models and studies →</a></p>`,
    [checked,hits[0]?.iso||""].sort().at(-1));
}
const family = name=>name.startsWith("GPT")||name==="ChatGPT"?"OpenAI":name.split(" ")[0];
const families = [...new Set(entries.map(([name])=>family(name)))];
downloads(panels);
const directory = families.map(f=>`<section><h3>${f}</h3>${entries.filter(([n])=>family(n)===f).map(([n])=>link(n)).join("\n")}</section>`).join("\n");
page("models.html","Compare AI writing habits by model and version",
  "Explore Claude, GPT, Gemini, Llama and DeepSeek writing samples. Compare punctuation, vocabulary and sentence patterns within the same study.",
  `<div class="eyebrow">Research library · ${entries.length} profiles</div>
<h1>How do AI models write?</h1>
<p class="lead">Sonnet 5 used an em dash about once every 87 words. Sonnet 5.5 wrote 32,831 words without one. Both answered the same prompts.</p>
<p><a href="#directory">Find a model ↓</a> &nbsp; <a href="#evidence">How to read the evidence</a> &nbsp; <a href="#downloads">Download data</a></p>
<div class="columns">
<div>
<label hidden id="chooser">Choose a comparison
<select>${panels.map(p=>`<option value="${p.id}">${p.title}</option>`).join("")}</select></label>
<div id="studies" aria-live="polite">${panels.map(p=>p.panel.replace("</section>",`<div class="share">
<a href="/models.html#${p.id}">Chart link</a>
<button type="button" hidden data-copy="${p.id}">Copy link</button>
<a href="/research/${p.id}.svg" download>Download chart (SVG)</a>
<span role="status"></span></div></section>`)).join("\n")}</div>
</div>
<aside><span class="eyebrow">Reading the chart</span>
<h2>Compare like with like</h2>
<p>Each chart uses one study and its own scale. A short answer, an essay and a first draft give a writer different reasons to use a dash.</p>
<p>Follow a model name to see sample sizes, limits and a prompt to try.</p>
<a href="/why-does-ai-use-em-dashes.html">Read the em dash guide →</a>
<hr>${badge("Superseded")}
<p>Our August description of frequent em dashes as a Claude habit was too broad. We tested Opus 5. The <a href="/blog/every-tell-belongs-to-one-model.html">original study and dated note</a> explain the correction.</p>
</aside></div>
<div class="dataset" id="downloads">
<div><h2>Download the comparison data</h2>
<p>Each row includes the unit, method, and source. Compare rows with the same comparison ID. Keep the prompt condition with each essay result. When citing a chart, link to the original research and the chart.</p></div>
<div><a download href="/research/comparisons.csv">Download CSV</a>
<a download href="/research/comparisons.json">Download JSON</a></div></div>
<p>Choosing a model? <a href="/chatgpt-vs-claude-vs-gemini-writing.html">Compare ChatGPT, Claude, and Gemini on an email you could send</a>.</p>
<h2 id="directory">Find a model</h2>
<div class="directory">${directory}</div>
<h2 id="evidence">How to read the evidence</h2>
<dl>${Object.entries(labels).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
<p>Evidence checked ${date(checked)}. Each week we link new columns to the versions they mention. We check sources before replacing any figures.</p>
<p>Latest column · <a href="/blog/${recent.file}">${date(recent.iso)}</a></p>`,[checked,recent.iso].sort().at(-1));
console.log("Built %d profiles and %d comparisons",profiles.size,panels.length);
export function reportModels(data,previous={}) {
  const old = new Map((previous.trends||[]).map(t=>[t.tell,t]));
  const changed = data.trends.filter(t=>["model","evidence","dir"].some(k=>t[k]!==old.get(t.tell)?.[k]));
  const input = [recent.body,...data.log[0].items,...changed.map(t=>[t.model,t.evidence].join(" "))].join(" ");
  const found = entries.filter(([n])=>mentions(n,input)).map(([n])=>n);
  const versions = new Set(input.match(/\b(?:GPT[- ]\d+(?:\.\d+)?[o]?(?: (?:Astra|Sol|Luna|Mini))?|(?:Sonnet|Fable|Opus|Haiku|Gemini|Llama|DeepSeek V) ?\d+(?:\.\d+)?(?: (?:Carbon|Neon|Hydrogen|Flash|Pro))?)\b/gi)||[]);
  const unmatched = [...versions].filter(v=>!found.some(n=>mentions(n,v)));
  const lines = ["### Model evidence review", "", "Review blog/"+recent.file+" and "+changed.length+" changed trends for new versions and methods.",
    "Unmatched version mentions: "+(unmatched.join(", ")||"None detected. Check for aliases."),
    "Existing profiles to check: "+(found.join(", ")||"No exact version matches. Check for new releases and aliases."),
    "Verify original sources, date, task, interface, units, sample, intervals and human reference. Record reviewed changes in scripts/model-evidence.mjs. Preserve earlier studies and label estimates separately."];
  console.log(lines.join("\n"));
  if(process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,"\n"+lines.join("\n")+"\n");
}
