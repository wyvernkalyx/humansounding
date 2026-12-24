import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {FALLBACK_TAKEAWAY, normalizeTakeaway, renderTakeaway} from "./reader-takeaway.mjs";
const read = p => readFileSync(p,"utf8");
const sample = "Read the draft aloud and check whether each paragraph has a clear purpose. Keep intentional short passages, and remember that a writing habit cannot establish authorship.";

test("every research article and writing guide has one accessible static takeaway", () => {
  const guides = [...read("blog.html").matchAll(/data-kind="guide"[^>]*href="\/([^"]+)"/g)].map(m=>m[1]);
  const articles = [...new Set([...guides,...readdirSync("blog").filter(f=>f.endsWith(".html")).map(f=>"blog/"+f)])];
  assert.ok(articles.length >= 38);
  for (const file of articles) {
    const html=read(file);
    const match=[...html.matchAll(/<section class="writing-takeaway" aria-labelledby="writing-takeaway-title">([\s\S]*?)<\/section>/g)];
    assert.equal(match.length,1,file);
    assert.match(match[0][1],/<h2 id="writing-takeaway-title">What this means for your writing<\/h2>/,file);
    assert.equal((html.match(/id="writing-takeaway-title"/g)||[]).length,1,file);
    assert.ok(match[0].index > html.indexOf("</h1>"),file);
    assert.ok(match[0].index < html.indexOf("</h1>")+1800,file);
    const prose=match[0][1].match(/<p class="takeaway-text">([\s\S]*?)<\/p>/)?.[1].replaceAll("&amp;","&");
    assert.ok(normalizeTakeaway(prose),file);
    assert.doesNotMatch(match[0][1],/<script|<iframe|\bhidden\b/i,file);
    const disclosure=html.indexOf("How this was written:");
    if(disclosure!==-1)assert.ok(disclosure<match[0].index,file);
    const editorial=html.indexOf('aria-label="Editorial note"');
    if(editorial!==-1&&editorial<html.indexOf("</h1>")+1800)assert.ok(editorial<match[0].index,file);
  }
});

test("weekly summaries are bounded, plain text, and fail soft without new claims", () => {
  assert.equal(normalizeTakeaway("  "+sample+"\n"),sample);
  const escaped = sample.replace("Keep intentional","Keep intentional words &");
  assert.match(renderTakeaway(escaped),/words &amp;/);
  assert.match(renderTakeaway(sample),/Read the draft aloud/);
  for (const bad of [undefined,null,"Short tip.", "word ".repeat(90), sample+" — extra", "<img src=x onerror=alert(1)>"+sample]) {
    assert.equal(normalizeTakeaway(bad),null);
    assert.ok(renderTakeaway(bad).includes(FALLBACK_TAKEAWAY));
    assert.doesNotMatch(renderTakeaway(bad),/<img|onerror/);
  }
});

test("reader takeaway is not a contents entry", () => {
  assert.match(read("assets/site.js"),/filter\(h => !h\.closest\("\.writing-takeaway"\)\)/);
});
