import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const {measure, render} = vm.runInNewContext(readFileSync("assets/draft-structure.js","utf8") + "\nDraftStructure");

test("blank lines separate prose; wrapped lines and punctuation-only dividers do not", () => {
  const m = measure("One two. Three four.\r\nWrapped text.\r\n  \r\nFive six.\r\n\r\n***\r\n\r\nSeven eight.");
  assert.equal(m.words, 10);
  assert.equal(m.paragraphs, 3);
  assert.equal(m.sentences, 5);
  assert.equal(m.single, 2);
  assert.equal(m.medianParagraph, 2);
  assert.equal(m.medianSentence, 2);
  assert.equal(m.meanSentence, 2);
  assert.equal(m.sentenceCV, 0);
  assert.equal(m.paragraphsPer1000, 300);
  assert.equal(m.singleShare, 2/3*100);
});

test("sentence estimates preserve titles, decimals and quoted speech attribution", () => {
  const text = 'Dr. Lee paid 3.5 dollars. "Ready?" she asked.\n\nYes.';
  for (const forceFallback of [false,true]) {
    const m = measure(text,{forceFallback});
    assert.equal(m.sentences,3);
    assert.equal(m.single,1);
    assert.equal(m.quoteFreeParagraphs,1);
  }
});

test("Unicode words and literal punctuation counts", () => {
  const m = measure("Café naïve co-operate non‑breaking l’été; 42: yes.");
  assert.equal(m.words,7);
  assert.equal(m.semicolons,1);
  assert.equal(m.colons,1);
  assert.equal(m.semicolonRate,1000/7);
  assert.equal(m.colonRate,1000/7);
});

test("short samples are descriptive and missing values are never invented", () => {
  const m=measure("  \n\n***");
  assert.equal(m.words,0);
  assert.equal(m.sentences,0);
  assert.equal(m.medianParagraph,null);
  assert.equal(m.sentenceCV,null);
  assert.equal(m.semicolonRate,null);
  assert.match(render(""), /No words to measure/);
  const html = render("Hello.");
  assert.match(html,/small sample/);
  assert.match(html,/Not enough text/);
  assert.match(html,/Rate needs 150 words/);
  assert.doesNotMatch(html,/NaN|Infinity|undefined/);
});

test("format cues, truncation and fallback are disclosed without exposing the text", () => {
  const text = '# Private title\n\n- item\n\n> quoted reply\n\n<img src=x onerror=alert(1)>';
  assert.equal(measure(text).formatted,true);
  assert.equal(measure("Subject: An email\n\nHello.").formatted,true);
  assert.equal(measure("This is ordinary prose.").formatted,false);
  const html=render(text,{forceFallback:true,capped:true});
  assert.match(html,/Lists, headings, code or quoted replies/);
  assert.match(html,/Only the portion checked/);
  assert.match(html,/punctuation-based fallback/);
  assert.doesNotMatch(html,/Private title|<img|onerror/);
});

test("density appears with sufficient text; no rule or score is returned", () => {
  const text = Array(10).fill("One two three four five six seven eight nine ten; eleven twelve thirteen fourteen fifteen. Another short sentence.").join("\n\n");
  const m=measure(text);
  assert.equal(m.words,180);
  assert.equal(m.paragraphs,10);
  assert.equal(m.sentences,20);
  assert.equal(m.semicolons,10);
  assert.equal(m.single,0);
  assert.equal(m.medianSentence,9);
  assert.equal(m.meanSentence,9);
  assert.match(render(text), /55.56 per 1,000 words/);
  assert.equal("score" in m,false);
});
