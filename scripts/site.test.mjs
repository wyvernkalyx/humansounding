import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, cpSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import vm from "node:vm";

const read = p => readFileSync(p, "utf8");
const engine = read("assets/checker.js");
const sample = "Meet the new Flow. Fast. Concise. Action-oriented. It gets to the point and does the work.";

test("the homepage and checker share the published rules", () => {
  for (const path of ["index.html","checker.html"])
    assert.ok(read(path).includes('src="/assets/checker.js"'));
  const {analyzeDraft, RULES} = vm.runInNewContext(engine + "\n({analyzeDraft, RULES})");
  const published = JSON.parse(read("rules.json")).rules;
  for (const rule of RULES) {
    const saved = published.find(x => x.id === rule.id);
    assert.equal(saved.pattern, String(rule.re));
    assert.equal(saved.guidance, rule.fix);
  }
  for (let i=0; i<2; i++) {
    const {words, kept} = analyzeDraft(sample);
    assert.equal(words,16);
    assert.equal(kept.length,1);
    assert.equal(kept[0].rule.id,"fragment_triplet");
  }
  assert.equal(analyzeDraft("One -- dash.").kept.length,0);
  assert.equal(analyzeDraft("Two -- separate -- marks.").kept.length,2);
});

test("structural flags offer no automatic edit, word swaps remain available", () => {
  const html = read("checker.html");
  const script = html.split("<script>").at(-1).split("</script>")[0];
  const nodes = new Map();
  function element(id) {
    if (!nodes.has(id)) nodes.set(id, {
      hidden: true, focus() {}, addEventListener(name, fn) { this[name] = fn; }
    });
    return nodes.get(id);
  }
  const pings = [];
  vm.runInNewContext(engine + "\n" + read("assets/draft-structure.js") + "\n" + script, {
    document: {getElementById:element, querySelector:element, querySelectorAll:()=>[]}, ping(value) { pings.push(value); }
  });
  element("draft").value = sample;
  element("checkBtn").click();
  assert.equal(element("fixBtn").hidden,true);
  assert.equal(element("draftStructure").hidden,false);
  assert.match(element("structureResults").innerHTML,/Typical paragraph length/);
  assert.doesNotMatch(element("structureResults").innerHTML,/Meet the new Flow/);
  assert.deepEqual(Object.keys(pings[0]).sort(),["event","tells"]);
  assert.ok(element("checkMarked").innerHTML.includes('href="#note-fragment_triplet"'));
  assert.ok(element("checkList").innerHTML.includes('id="note-fragment_triplet"'));
  element("editDraft").click();
  assert.equal(element("draft").value,sample);
  assert.equal(element("checkOut").hidden,true);
  assert.equal(element("draftStructure").hidden,true);
  assert.equal(element("structureResults").innerHTML,"");
  element("draft").value = "We leverage a tool.";
  element("checkBtn").click();
  assert.equal(element("fixBtn").hidden,false);
  element("fixBtn").click();
  assert.equal(element("fixedText").textContent,"We use a tool.");
  element("draft").value = "We use a tool.";
  element("checkBtn").click();
  assert.equal(element("fixBtn").hidden,true);
  assert.equal(element("fixedOut").hidden,true);
});

test("a refresh keeps every earlier edition, even outside the recent log", () => {
  const cwd = mkdtempSync(join(tmpdir(), "hs-refresh-"));
  try {
    for (const path of ["scripts", "blog", "skill", "rules.json", "robots.txt", "assets", ...readdirSync(".").filter(f=>f.endsWith(".html"))])
      cpSync(path,join(cwd,path),{recursive:true});
    const iso = "2099-01-05";
    const entry = {slug:iso, iso, week:"January 5, 2099", title:"Test & verify", deck:"An offline test edition.", items:[], paragraphs:["Claude Sonnet 5.5 received a new test."]};
    writeFileSync(join(cwd,"data.json"), JSON.stringify({log:[entry], trends:[], updated:entry.week}));
    const log = execFileSync(process.execPath,["scripts/refresh.mjs"],{cwd,encoding:"utf8",env:{...process.env, LOCAL_TEST:"1", GITHUB_STEP_SUMMARY:join(cwd,"report.md")}});
    assert.match(log,/Weekly search health/);
    assert.match(read(join(cwd,"report.md")),/Weekly search health/);
    assert.ok(read(join(cwd,"blog.html")).includes('href="/edit-ai-written-email.html"'));
    assert.equal(read(join(cwd,"research/comparisons.json")),read("research/comparisons.json"));
    const sitemap = read(join(cwd,"sitemap.xml"));
    const updated = read(join(cwd,"model-claude-sonnet-5-5.html"));
    assert.ok(updated.includes("/blog/"+iso+".html"));
    assert.ok(updated.includes("Evidence checked December 18, 2026"));
    assert.equal(read(join(cwd,"model-claude-sonnet-5.html")),read("model-claude-sonnet-5.html"));
    assert.ok(sitemap.includes("/model-claude-sonnet-5-5.html</loc>"));
    const all = readdirSync(cwd).filter(p=>/^archive(-\d+)?\.html$/.test(p)).map(p=>read(join(cwd,p))).join("");
    for (const file of readdirSync(join(cwd,"blog")).filter(f=>/^\d{4}-\d{2}-\d{2}\.html$/.test(f))) {
      assert.equal(all.split('href="/blog/'+file+'"').length,2,file);
      assert.equal(sitemap.split('/blog/'+file+'</loc>').length,2,file);
    }
    assert.ok(all.includes("Test &amp; verify"));
    const home = read(join(cwd,"index.html"));
    assert.ok(home.includes('href="/blog/'+iso+'.html"'));
    assert.ok(home.includes("Test &amp; verify"));
    for (const file of ["index.html","blog.html","feed.xml","sitemap.xml"]) {
      assert.ok(read(join(cwd,file)).includes("/blog/gpt-6-3-astra-writing-structure.html"), file);
    }
    assert.ok(read(join(cwd,"blog.html")).includes('href="/archive.html"'));
  } finally { rmSync(cwd, {recursive:true,force:true}); }
});

test("homepage chart reproduces all six samples from the published study", () => {
  const home = read("index.html");
  const table = home.match(/const comparisons = (\{[\s\S]+?\n\});/)[1];
  const rows = vm.runInNewContext("(" + table + ")");
  const study = JSON.parse(read("rules.json"));
  for (const [id, values] of Object.entries(rows)) {
    const rule = study.rules.find(r => r.id === id);
    assert.deepEqual(Array.from(values), study.corpora.map(c => rule.rates[c.key]));
    assert.ok(read("ai-writing-tells.html").includes('id="' + id.replaceAll("_","-") + '"'));
  }
  assert.ok(study.corpora.slice(0,4).every(c => c.name.endsWith("Aug 2026")));
});

test("model directory links every profile, with separate protocols and units", () => {
  const hub = read("models.html");
  const files = readdirSync(".").filter(f=>/^model-.*\.html$/.test(f));
  assert.ok(files.length>=28);
  const sitemap = read("sitemap.xml");
  for(const file of [...files,"models.html"]) {
    const html = read(file);
    const url = "https://humansounding.com/"+file;
    assert.ok(hub.includes('href="/'+file+'"') || file==="models.html");
    assert.ok(sitemap.includes("<loc>"+url+"</loc>"));
    assert.equal(JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]).url,url);
    assert.ok(!/NaN|undefined/.test(html));
  }
  const panel = id => hub.split('class="plot" id="'+id+'">')[1].split('</section>')[0];
  assert.deepEqual([...panel("claude").matchAll(/<b>([\d.]+)<\/b>/g)].map(m=>m[1]),["11.46","0.30","0.12","0.00"]);
  assert.doesNotMatch(panel("claude"),/GPT|Gemini|Fable 5\.1/);
  assert.match(panel("fable"),/Em dashes per answer/);
  assert.match(panel("astra"),/Calculated/);
  for(const [id,nums] of [["astra",[[3.19,352],[.70,210]]],["sol",[[3.01,337],[.51,223]]]]) {
    for(const [marks,words] of nums) assert.ok(panel(id).includes("<b>"+(marks*1000/words).toFixed(2)+"</b>"));
  }
  assert.doesNotMatch(read("model-gpt-6-3-astra.html"),/class="plot"/);
  for(const rule of JSON.parse(read("rules.json")).rules) {
    if(!hub.includes('id="aug-'+rule.id+'"')) continue;
    assert.deepEqual([...panel("aug-"+rule.id).matchAll(/<b>([\d.]+)<\/b>/g)].map(m=>+m[1]),Object.values(rule.rates));
  }
});
