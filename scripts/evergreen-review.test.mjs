import test from "node:test";
import assert from "node:assert/strict";
import { review } from "./evergreen-review.mjs";

const data = { log: [{ paragraphs: ["Sonnet 5 and 5.5 differed in em dashes per 1,000 words."], items: [] }], trends: [] };
const pages = {
  "sitemap.xml": "<loc>https://humansounding.com/guide.html</loc><loc>https://humansounding.com/blog/2026-12-14.html</loc>",
  "blog.html": '<a data-kind="guide" href="/blog/study.html">The only model still using em dashes</a>',
  "guide.html": '<meta name="description" content="Only Claude still overuses em dashes">\n<p>Claude Opus 5 measured 11.05 em dashes in August.</p>',
  "blog/study.html": '<aside aria-label="Editorial note">Only this em dash study</aside>\n<h3>Em dashes are a Claude habit</h3>',
  "skill/SKILL.md": "Only Claude still uses headings.",
  "index.html": "", "trends.html": ""
};
function read(file) {
  if (!(file in pages)) throw Error(file);
  return pages[file];
}
test("version evidence surfaces broad statements, marks notes and skips weekly posts and scoped statistics", () => {
  const r = review(data, {}, read);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.hits.map(h => [h.file, h.line, h.note]), [["blog.html",1,false],["guide.html",1,false],["blog/study.html",2,true]]);
});
test("changed trend evidence works without column coverage and unchanged trends stay quiet", () => {
  const d = { log: [{ paragraphs: [], items: [] }], trends: [{tell:"headings", evidence:"New study"}] };
  assert.equal(review(d, {}, read).hits[0].file, "skill/SKILL.md");
  assert.equal(review(d, d, read).hits.length, 0);
});
test("missing guides are visible", () => {
  assert.deepEqual(review(data, {}, f => f==="guide.html" ? read("missing") : read(f)).missing, ["guide.html"]);
});
test("finds rankings across sentence boundaries and ignores neutral questions", () => {
  const r = review(data, {}, f => f === "trends.html" ?
    "<li>Em dashes. Highest measured rate of the big models.</li>\n<h2>How often does Claude use em dashes?</h2>" : read(f));
  assert.deepEqual(r.hits.filter(h => h.file === "trends.html").map(h => h.line), [1]);
});
