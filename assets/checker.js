// Shared by the homepage, draft checker, glossary, and corpus measurements.
// An em dash, or a double hyphen standing in for one. Deliberately does NOT
// match a run of three or more hyphens, because that is a markdown horizontal
// rule and not punctuation. Counting "---" dividers as em dashes inflated the
// rate by 20% on the corpus study, and "apply fixes" was rewriting dividers
// into commas.
const EM_DASH = /—|(?<!-)--(?!-)/g;

// Word, Google Docs, Medium and most CMSs emit curly quotes. Every rule here is
// written with straight ones, so before this existed a single curly apostrophe
// silently defeated the biggest tell on the list: "It isn't just a tool, it's a
// mindset" flagged, and the identical sentence with a curly apostrophe flagged
// nothing at all. Substitutions are strictly one character for one, so match
// offsets still line up against the original text and the highlighting shows
// the reader exactly what they typed.
function straighten(t) {
  return t.replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D\u201F]/g, '"');
}

const RULES = [
  { id: "negative_parallelism", label: "Negative parallelism", sev: 1, re: /\b(?:it|this|that|she|he|[A-Z][a-z]+)?(?:'s|\s+is|\s+was)?\s*n[o']t\s+(?:just|only|merely|simply|about)\s+[^.!?;]{2,60}?[,;—-]+\s*(?:it'?s?|this is|but|that'?s?)\b|\bisn'?t\s+(?:just|only|about)\b/gi,
    fix: "State what it is; cut the contrast with what it isn't. Widely cited from 2023-24 ChatGPT transcripts (~6% of sampled messages). In August 2026, ChatGPT had the highest rate in our sample, but its confidence interval overlapped human writing." },
  { id: "stock_openers", label: "Stock opener", sev: 3, re: /\bin today'?s\s+(?:fast-paced|digital|ever-(?:changing|evolving)|modern|competitive)[^.!?,]{0,40}\b|\bin the ever-evolving\b|\blet'?s\s+(?:dive|delve|unpack)\b|\bhere'?s the kicker\b/gi,
    fix: "Open with your actual point or a specific fact. 'Today's fast-paced world' is 107× more common in AI text." },
  { id: "slop_words", label: "AI-favorite word", sev: 1, re: /\b(?:delve[sd]?|delving|tapestry|multifaceted|meticulous(?:ly)?|underscor(?:e|es|ing)|showcas(?:e|es|ing)|intricate|intricacies|pivotal|holistic|myriad|plethora|seamless(?:ly)?|transformative|groundbreaking|game-chang(?:er|ing)|paradigm shift|unprecedented|cutting-edge|ever-evolving|synerg(?:y|ies|istic)|leverag(?:e|es|ing)|harness(?:es|ing)?|foster(?:s|ing)?|facilitat(?:e|es|ing)|streamlin(?:e|es|ing)|bolster(?:s|ing)?|elevat(?:e|es|ing)|empower(?:s|ing)?|boasts)\b/gi,
    fix: "Swap for the plain word: use, help, improve, show, key. In our August 2026 study, Gemini Flash used these words 1.01 times per 1,000 words. Medium writers averaged 0.33. Keep any word that fits your meaning." },
  { id: "testament", label: "Inflated symbolism", sev: 2, re: /\b(?:stands?|serves?|is)\s+as\s+a\s+testament\b|\ba testament to\b|\bwatershed moment\b|\b(?:enduring|lasting)\s+legacy\b|\brich cultural heritage\b|\bplays?\s+a\s+(?:crucial|vital|pivotal|significant)\s+role\s+in(?:\s+shaping)?\b/gi,
    fix: "Say what it did, with a specific. 'Plays a significant role in shaping' appears 182× more often in AI text." },
  { id: "editorializing", label: "Editorializing aside", sev: 2, re: /\bit(?:'s|\s+is)\s+(?:important|worth|essential|crucial)\s+(?:to\s+(?:note|remember|understand|consider)|noting)\b|\bneedless to say\b|\bno discussion .{0,30}complete without\b/gi,
    fix: "If it matters, just say it. If it doesn't, cut the sentence." },
  { id: "vague_attribution", label: "Vague attribution", sev: 2, re: /\b(?:experts?|studies|research(?:ers)?|industry reports?|observers|critics|many)\s+(?:say|says|show|shows|suggest|suggests|argue|agree|have noted|believe)\b/gi,
    fix: "Name the source or own the claim yourself." },
  { id: "trailing_participle", label: "Trailing '-ing' analysis", sev: 2, re: /,\s+(?:highlighting|underscoring|emphasizing|reflecting|showcasing|demonstrating|signaling|ensuring|reinforcing|solidifying|cementing)\s+[^.!?]{3,60}[.!?]/gi,
    fix: "End the sentence at the fact. If the implication matters, give it its own sentence." },
  { id: "summary_ending", label: "Summary phrase", sev: 2, re: /\b(?:in\s+conclusion|in\s+summary|to\s+summariz(?:e|se)|all\s+in\s+all|at\s+the\s+end\s+of\s+the\s+day)\b|(?:^|\.\s+)(?:overall|ultimately),/gi,
    fix: "End on your last new point instead of restating." },
  { id: "chatbot_artifact", label: "Chatbot artifact", sev: 3, re: /\bgreat question\b|\byou'?re absolutely right\b|\b(?:i\s+)?hope this (?:helps|message finds you well)\b|\blet me know if you (?:need|have|want)\b|\bcertainly!\b|\b(?:would you like me to|want me to|shall i)\b[^.!?]{0,70}\?/gi,
    fix: "Copy-paste residue from a chat window. Delete it." },
  // Retired 2026-08-19. Measured at 0.89 hits per 1,000 words in human Medium
  // articles against 0.41 in current model drafts: it fires twice as often on
  // human writing, and its hits are ordinary prose like "from fourteen
  // questions to five". A rule that points the wrong way is not a tell.
  // { id: "false_range", label: "Possible false range", sev: 1, re: /\bfrom\s+[a-z][^.,;:]{3,35}\s+to\s+[a-z][^.,;:]{3,35}\b/gi,
  //   fix: "If the range doesn't inform (just gestures at breadth), name the actual things instead. Ignore if it's a real range (dates, numbers, places)." },
  { id: "hedged_balance", label: "Hedged balance", sev: 1, re: /\bwhile\s+(?:challenges|there are|it'?s true)[^.!?]{3,60},|\bboth\s+sides\b|\bstrike[s]?\s+a\s+balance\b|\bwhether you'?re a\b/gi,
    fix: "Commit to a position, or state exactly what's uncertain, once." },
  { id: "rule_of_three", label: "Possible rule-of-three", sev: 1, re: /\b\w+(?:ive|ing|able|ant|ent|ful|ous|al|ed)\s*,\s*\w+(?:ive|ing|able|ant|ent|ful|ous|al|ed)\s*,?\s+and\s+\w+(?:ive|ing|able|ant|ent|ful|ous|al|ed)\b/gi,
    fix: "Three near-synonyms for rhythm is an AI reflex. Keep the one precise word. Ignore if all three carry distinct meaning." },
  { id: "bot_scaffolding", label: "Fake-drama scaffolding", sev: 3, re: /\bhere'?s (?:the part|the thing|what) (?:nobody|no one)\b|\bthe uncomfortable truth\b|\blet that sink in\b|\bplot twist\b|\bwhat (?:nobody|no one) tells you\b|\bhere'?s where it gets\b/gi,
    fix: "Canned suspense wrapped around an ordinary point. Delete the wrapper and state the point." },
  { id: "contrastive_negation", label: "Contrastive negation", sev: 3, re: /(?:^|[.!?]\s+)Not\s+[a-z][^.!?]{2,55}[.]|(?:^|[.!?]\s+)Not\s+[a-z][^.!?]{2,80}?,?\s+but\s+[^.!?]{2,110}[.]|,\s+not\s+[a-z][a-z'-]{1,18}(?:\s+[a-z][a-z'-]{1,18}){0,2}\s*[.!?]|\b(?:it|that|this|the\s+\w+|[A-Z][a-z]+)\b[^.!?]{0,40}?\b(?:isn'?t|is not|doesn'?t|does not|wasn'?t|aren'?t)\b[^.!?]{0,55}[.]\s+(?:It|That|This|They)'?s?\b[^.!?]{0,65}[.]/g,
    fix: "Defining a thing by what it isn't. This is the 'not just X, it's Y' move with the intensifier removed, which is why it survives tuning. One is fine English; a run of them is a fingerprint. State what the thing is. Measured on our August 2026 corpus at 0.92 hits per 1,000 words in model drafts against 0.15 in published human articles, the widest proportional gap of any rule here." },
  { id: "fragment_triplet", label: "Possible fragment triplet", sev: 1, re: /(?:^|[.!?]\s+)[A-Z][A-Za-z'-]*(?:\s+[a-z][A-Za-z'-]*)?\.\s+[A-Z][A-Za-z'-]*(?:\s+[a-z][A-Za-z'-]*)?\.\s+[A-Z][A-Za-z'-]*(?:\s+[a-z][A-Za-z'-]*)?\./g,
    fix: "Three clipped fragments in a row borrow rhythm without adding meaning. Ignore if each one carries a distinct point." }
];

function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

// Document-level: sentence-length evenness. Unlike the other tells this has no
// span to highlight, so it is reported alongside the list rather than inside it.
// Coefficient of variation (spread relative to length) keeps it fair to writers
// who are naturally terse or naturally long-winded.
function cadenceFinding(text, words) {
  const lens = text.split(/[.!?]+[\s"\')\]]*/).map(s => (s.match(/\S+/g) || []).length).filter(n => n > 0);
  if (lens.length < 5 || words < 80) return null;
  const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
  if (mean < 5) return null;
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) * (b - mean), 0) / lens.length);
  if (sd / mean >= 0.35) return null;
  return { id: "even_cadence", label: "Even cadence", sev: 2,
    fix: `${lens.length} sentences running ${Math.min(...lens)} to ${Math.max(...lens)} words, averaging ${Math.round(mean)}. Little variation in length reads as machine-written. Break one sentence short, or run two together.` };
}

function dashAllowance(words) { return Math.max(1, Math.floor(words / 200)); }

function analyzeDraft(text) {
  const words = (text.match(/\S+/g) || []).length;
  // Rules run against the straightened copy; every offset below indexes the
  // original `text`, which is what the reader sees highlighted.
  const probe = straighten(text);
  const hits = []; // {start,end,rule}
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(probe)) !== null) {
      if (m.index === rule.re.lastIndex) rule.re.lastIndex++;
      hits.push({ start: m.index, end: m.index + m[0].length, rule });
      if (hits.length > 400) break;
    }
  }
  // em-dash density: flag each dash beyond the threshold below
  const dashes = [...probe.matchAll(EM_DASH)];
  // Threshold measured, not assumed. On our August 2026 corpus: Claude Opus 5
  // runs a median 11.06 em dashes per 1,000 words, human Medium articles from
  // 2016-2022 run 3.10, and casual 2004 blogging runs 0.00. (Corrected
  // 2026-08-31: these were published as 11.2 and 3.4, computed with
  // sorted[n >> 1], which takes the upper of the two middle values rather than
  // their mean. See changelog.html.)
  // The old 1-per-300 line flagged 18 of 40 human Medium articles. At 1-per-200
  // it flags 13, so about a third of genuine human long-form writing trips it.
  // What it catches is 56 of all 154 machine documents: 38 of 40 from Claude,
  // 7 of 40 Gemini, 7 of 39 GPT-5.5, 4 of 35 ChatGPT. (Corrected 2026-08-31:
  // this line read "38 of 40 AI documents", which was Claude-only recall from
  // when the AI arm was Claude alone.) Claude Opus 5 accounted for most flags, and
  // the distributions genuinely overlap, so nothing separates them cleanly.
  // A short paste cannot produce a meaningful "nothing fired" result. Most rules
  // span two or more sentences, cadence refuses to run under 80 words, and the
  // dash rule cannot flag a single em dash below 400 words because `allowed`
  // floors at 1. Reporting "clean" on a text message is a claim this site has
  // always promised not to make. 150 is a judgement call, not a measurement,
  // unlike the 1-per-200 dash line below it.
  const MIN_VERDICT_WORDS = 150;
  const tooShort = words < MIN_VERDICT_WORDS;
  const allowed = dashAllowance(words);
  const emRule = { id: "em_dash", label: "Em-dash density", sev: 2,
    fix: `${dashes.length} em dash${dashes.length === 1 ? "" : "es"} in ${words} words. Measured on our own corpora: the median pre-ChatGPT Medium article runs 3.10 per 1,000 words (3.83 across that corpus of 40). Claude Opus 5 averaged 11.05 in our August 2026 sample. Human rates vary by genre: 25 pre-2022 email newsletters ran 1.05, so treat this as a long-form yardstick. Replace some with commas, parentheses, or a period.` };
  if (dashes.length > allowed) dashes.forEach(d => hits.push({ start: d.index, end: d.index + d[0].length, rule: emRule }));

  // sort, drop overlaps (keep earliest/longest)
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept = [];
  let lastEnd = -1;
  for (const h of hits) { if (h.start >= lastEnd) { kept.push(h); lastEnd = h.end; } }

  return {words, kept, tooShort, cadence: cadenceFinding(text, words)};
}
