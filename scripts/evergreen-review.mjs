// Report leads for an editor. A shared subject is not proof of a contradiction.
import { readFileSync, appendFileSync } from "node:fs";

const topics = [
  ["em dashes", /\bem[- ]?dash|out[- ]?dash|dash.heavy/i],
  ["headings and formatting", /\b(?:headings?|headers?|markdown|bullet points?|boldface)\b/i],
  ["answer length", /\b(?:brevity|terse|shorter|verbosity|word count|answer length)\b/i],
  ["authorship checks", /\b(?:detectors?|false positives?|watermark\w*|detection)\b/i],
  ["word choice", /\b(?:delve|vocabulary|slop words?|word frequency|overused words?)\b/i],
  ["sentence structure", /\b(?:triplets?|triads?|rule of three|parallelism|contrastive|not just|rather than|sentence length)\b/i],
  ["agreement", /\b(?:sycophan\w*|flattery|absolutely right)\b/i],
];
const broad = /\b(?:only (?:one |the |claude|chatgpt|gemini|grok|model|major)|still (?:use\w*|do\w*|write\w*|overuse\w*|out[- ]?dash\w*)|every (?:model|chatbot|ai)|all models|latest|newest|highest|fewest|lowest|most common|holdout|no longer)\b|\b(?:Claude|ChatGPT|Gemini|Grok) (?:is|has|uses?|writes?|produces?|habit|fingerprint|detector|does|runs?|averages?)\b/i;
const plain = s => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const clip = s => plain(s).slice(0, 230).replace(/[`<>]/g, "'");

export function review(data, previous = {}, read = file => readFileSync(file, "utf8")) {
  const entry = data.log[0];
  const old = new Map((previous.trends || []).map(t => [t.tell, t]));
  const evidence = [...entry.paragraphs, ...entry.items, entry.deck, entry.title];
  for (const t of data.trends) {
    const prior = old.get(t.tell);
    if (!prior || ["evidence", "dir", "model"].some(k => prior[k] !== t[k]))
      evidence.push([t.tell, t.evidence, t.model].join(" "));
  }
  if (JSON.stringify(data.dashes) !== JSON.stringify(previous.dashes) && data.dashes?.length)
    evidence.push("Em dash chart changed. " + data.dashes.map(d => d.label + " " + d.v).join(", "));
  const active = topics.map(([name, re]) => ({name, re, source: evidence.find(e => e && re.test(plain(e)))})).filter(t => t.source);
  const files = new Set(["index.html", "blog.html", "trends.html", "skill/SKILL.md"]);
  for (const match of read("sitemap.xml").matchAll(/<loc>https:\/\/humansounding\.com\/((?:blog\/)?[a-z0-9-]+\.html)<\/loc>/g))
    if (!/^(?:blog\/\d{4}-\d{2}-\d{2}|changelog)\.html$/.test(match[1])) files.add(match[1]);
  for (const m of read("blog.html").matchAll(/data-kind="guide"[^>]*href="\/((?:blog\/)?[a-z0-9-]+\.html)"/g)) files.add(m[1]);

  const hits = [], missing = [], seen = new Set();
  for (const file of files) {
    let html;
    try { html = read(file); } catch { missing.push(file); continue; }
    const lines = html.split("\n");
    const note = /aria-label="Editorial note"/i.test(html);
    let skip = false;
    for (const [i, line] of lines.entries()) {
      if (/<!-- (?:FEATURED|ARCHIVE|TRENDING):START|<aside[^>]*Editorial note|<(?:nav|style)\b/.test(line)) skip = true;
      if (skip) {
        if (/<!-- (?:FEATURED|ARCHIVE|TRENDING):END|<\/(?:aside|nav|style)>/.test(line)) skip = false;
        continue;
      }
      const claim = plain(line.replace(/<meta [^>]*content="([^"]*)".*?>/gi, "$1"));
      if (/^\s*\/\//.test(line) || !broad.test(claim)) continue;
      for (const topic of active) {
        if (!topic.re.test(claim)) continue;
        const local = claim.split(/(?<=[.!?])\s+/).find(s => broad.test(s) && topic.re.test(s));
        if (claim.endsWith("?")) continue;
        if (!local && !/holdout|one chatbot|only one major|highest|lowest|fewest/i.test(claim)) continue;
        const key = JSON.stringify([file, topic.name, local || claim]);
        if (seen.has(key)) continue;
        seen.add(key);
        hits.push({file, line:i+1, topic:topic.name, claim:local || claim, note});
      }
    }
  }
  return {active, hits, missing, scanned: files.size - missing.length};
}

export function report(data, previous) {
  const {active, hits, missing, scanned} = review(data, previous);
  const out = ["### Evergreen claims to review", "",
    scanned + " files scanned. " + hits.length + " possible matches. Confirm the source, model, unit, and sample before editing. Check existing notes on dated studies.",
    "", "Research: blog/" + data.log[0].slug + ".html", ""];
  if (missing.length) out.push("Incomplete coverage: " + missing.join(", "));
  if (!active.length) out.push("No tracked topic matched. This does not rule out stale claims.");
  for (const {name, source} of active) {
    out.push("", "#### " + name, "", "Evidence: `" + clip(source) + "`", "");
    for (const h of hits.filter(x => x.topic === name))
      out.push("- `" + h.file + ":" + h.line + "` " + (h.note ? "(page has an editorial note) " : "") + "`" + clip(h.claim) + "`");
  }
  const summary = out.join("\n") + "\n";
  console.log("%s", summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (missing.length || hits.length) console.warn("::warning::Evergreen review has %d leads and %d unread files. See the job summary.", hits.length, missing.length);
}
