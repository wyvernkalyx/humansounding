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
  vm.runInNewContext(engine + "\n" + script, {
    document: {getElementById:element, querySelector:element, querySelectorAll:()=>[]}, ping() {}
  });
  element("draft").value = sample;
  element("checkBtn").click();
  assert.equal(element("fixBtn").hidden,true);
  assert.ok(element("checkMarked").innerHTML.includes('href="#note-fragment_triplet"'));
  assert.ok(element("checkList").innerHTML.includes('id="note-fragment_triplet"'));
  element("editDraft").click();
  assert.equal(element("draft").value,sample);
  assert.equal(element("checkOut").hidden,true);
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
    for (const path of ["scripts", "blog", "skill", ...readdirSync(".").filter(f=>f.endsWith(".html"))])
      cpSync(path,join(cwd,path),{recursive:true});
    const iso = "2099-01-05";
    const entry = {slug:iso, iso, week:"January 5, 2099", title:"Test & verify", deck:"An offline test edition.", items:[], paragraphs:["Test paragraph."]};
    writeFileSync(join(cwd,"data.json"), JSON.stringify({log:[entry], trends:[], updated:entry.week}));
    execFileSync(process.execPath,["scripts/refresh.mjs"],{cwd,env:{...process.env, LOCAL_TEST:"1"}});
    const sitemap = read(join(cwd,"sitemap.xml"));
    const all = readdirSync(cwd).filter(p=>/^archive(-\d+)?\.html$/.test(p)).map(p=>read(join(cwd,p))).join("");
    for (const file of readdirSync(join(cwd,"blog")).filter(f=>/^\d{4}-\d{2}-\d{2}\.html$/.test(f))) {
      assert.equal(all.split('href="/blog/'+file+'"').length,2,file);
      assert.equal(sitemap.split('/blog/'+file+'</loc>').length,2,file);
    }
    assert.ok(all.includes("Test &amp; verify"));
    const home = read(join(cwd,"index.html"));
    assert.ok(home.includes('href="/blog/'+iso+'.html"'));
    assert.ok(home.includes("Test &amp; verify"));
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
