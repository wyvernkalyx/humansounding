// Descriptive only. Not used by analyzeDraft, scoring, fixes, or analytics.
// Word and blank-line block definitions match the 2026-12-23 Astra study.
// Sentence boundaries are estimated; ICU versions and browser fallback can differ.
const DraftStructure = (() => {
  const wordCount = text => (text.match(/[\p{L}\p{N}]+(?:['’\-\u2011][\p{L}\p{N}]+)*/gu) || []).length;
  const normalize = text => text.replace(/\r\n?/g, "\n");
  const blocks = text => normalize(text).trim().split(/\n[^\S\n]*\n(?:[^\S\n]*\n)*/)
    .map(x => x.trim()).filter(x => wordCount(x) > 0);
  const titleEnd = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Capt|Sgt|Lt|Col|Rev|Gen|Sen|Rep|Sr|Jr)\.|\b[A-HJ-Z]\.|\b(?:e\.g|i\.e)\.)$/;
  // The fallback splits at punctuation followed by whitespace/end, not inside
  // decimals. Both paths keep unpunctuated fragments as sentence-like units.
  function fallbackSegments(text) {
    const parts = [];
    let start = 0;
    for (const match of text.matchAll(/[.!?…]+["'’”)\]]*(?=\s|$)/g)) {
      const end = match.index + match[0].length;
      parts.push(text.slice(start, end));
      start = end;
    }
    parts.push(text.slice(start));
    return parts;
  }
  function sentenceSegments(text, segmenter) {
    const basic = segmenter ? Array.from(segmenter.segment(text), x => x.segment) : fallbackSegments(text);
    const joined = [];
    for (const chunk of basic.map(x => x.trim()).filter(x => wordCount(x) > 0)) {
      const prev = joined[joined.length - 1];
      if (prev && (titleEnd.test(prev) || (/[.!?…]["”’']$/.test(prev) && /^\p{Ll}/u.test(chunk)))) {
        joined[joined.length - 1] = prev + " " + chunk;
      } else joined.push(chunk);
    }
    return joined;
  }
  const mean = a => a.length ? a.reduce((sum, x) => sum + x, 0) / a.length : null;
  function quantile(a, p) {
    if (!a.length) return null;
    const sorted = [...a].sort((x, y) => x - y);
    const i = (sorted.length - 1) * p, j = Math.floor(i);
    return sorted[j] + (sorted[Math.min(j + 1, sorted.length - 1)] - sorted[j]) * (i - j);
  }

  function measure(text, options = {}) {
    text = normalize(text);
    let segmenter = null;
    if (!options.forceFallback && typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      try { segmenter = new Intl.Segmenter("en", {granularity:"sentence"}); } catch { /* fallback */ }
    }
    const paragraphs = blocks(text), words = wordCount(text);
    const paragraphLengths = paragraphs.map(wordCount);
    const sentencesByBlock = paragraphs.map(p => sentenceSegments(p, segmenter));
    const sentenceLengths = sentencesByBlock.flat().map(wordCount);
    const sentences = sentenceLengths.length;
    const single = sentencesByBlock.filter(s => s.length === 1).length;
    const sentenceMean = mean(sentenceLengths);
    const count = re => (text.match(re) || []).length;
    const rate = n => words ? n * 1000 / words : null;
    const semicolons = count(/;/g), colons = count(/:/g);
    const quoteFree = paragraphs.filter(p => !/["“”]/u.test(p));
    // These are format cues, never authorship or quality cues. Don't strip
    // formatting silently: tell readers the measures describe pasted blocks.
    const formatted = /^[ \t]*(?:#{1,6}[ \t]+|[-*+•][ \t]+|\d+[.)][ \t]+|>[ \t]*|\x60{3,}|~{3,}|(?:Subject|From|To|Sent):[ \t])/im.test(text);
    return {
      words, paragraphs: paragraphs.length, sentences, single,
      medianParagraph: quantile(paragraphLengths, .5),
      meanParagraph: mean(paragraphLengths),
      medianSentence: quantile(sentenceLengths, .5),
      meanSentence: sentenceMean,
      sentenceQ1: quantile(sentenceLengths, .25),
      sentenceQ3: quantile(sentenceLengths, .75),
      sentenceCV: sentenceMean ? Math.sqrt(mean(sentenceLengths.map(x => (x - sentenceMean) ** 2))) / sentenceMean : null,
      singleShare: paragraphs.length ? single / paragraphs.length * 100 : null,
      paragraphsPer1000: rate(paragraphs.length),
      semicolons, colons, semicolonRate: rate(semicolons), colonRate: rate(colons),
      quoteFreeParagraphs: quoteFree.length,
      formatted, segmentation: segmenter ? "Intl.Segmenter" : "punctuation fallback"
    };
  }
  // These display minima are sample-size cautions, not pattern thresholds.
  const displayMin = { paragraphs:3, sentences:5, rateWords:150 };
  const n = (v, digits = 0) => v === null ? "Not enough text" : v.toLocaleString("en-US", {maximumFractionDigits:digits});
  const numOr = (ok, value, digits = 0, suffix = "") => ok && value !== null ? n(value, digits) + suffix : "Not enough text";
  function render(text, options = {}) {
    const m = measure(text, options);
    const pOk = m.paragraphs >= displayMin.paragraphs, sOk = m.sentences >= displayMin.sentences;
    const rateOk = m.words >= displayMin.rateWords;
    const cell = (label, value, detail = "") => '<div class="structure-stat"><dt>' + label +
      '</dt><dd>' + value + '</dd>' + (detail ? '<dd class="structure-detail">' + detail + '</dd>' : '') + '</div>';
    let info = 'These are measurements, not warnings or an AI score. Short paragraphs may be exactly right for your writing. If your draft feels choppy, see whether adjacent paragraphs make the same point. Keep the breaks that help the reader.';
    if (!m.words) info = 'No words to measure. Paste a passage of prose to see its structure.';
    else if (!pOk || !sOk || !rateOk) info += ' This is a small sample; some estimates need more text.';
    if (m.formatted) info += ' Lists, headings, code or quoted replies may affect the counts. They describe what was pasted, not prose alone.';
    if (options.capped) info += ' Only the portion checked above is included.';
    const medianWords = v => n(v, 1) + " words";
    const range = sOk ? n(m.sentenceQ1,1) + " to " + n(m.sentenceQ3,1) + " words" : "Not enough text";
    return '<p class="structure-info">' + info + '</p><dl class="structure-grid">' +
      cell('Paragraphs', n(m.paragraphs), n(m.words) + ' words counted') +
      cell('Typical paragraph length', pOk ? medianWords(m.medianParagraph) : "Not enough text", 'Middle value') +
      cell('Typical sentence length', sOk ? medianWords(m.medianSentence) : "Not enough text", n(m.sentences) + ' estimated sentences') +
      cell('One-sentence paragraphs', numOr(pOk && sOk, m.singleShare, 0, '%'), n(m.single) + ' of ' + n(m.paragraphs)) +
      '</dl><details class="structure-more"><summary>More detail and how it is measured</summary>' +
      '<dl class="structure-grid structure-secondary">' +
      cell('Average sentence length', sOk ? medianWords(m.meanSentence) : 'Not enough text') +
      cell('Sentence length spread', range, 'Middle half of sentences') +
      cell('Sentence length variability', numOr(sOk,m.sentenceCV,2), 'Relative spread (CV)') +
      cell('Paragraphs per 1,000 words', numOr(rateOk,m.paragraphsPer1000,1)) +
      cell('Semicolons', n(m.semicolons), rateOk ? n(m.semicolonRate,2) + ' per 1,000 words' : 'Rate needs 150 words') +
      cell('Colons', n(m.colons), rateOk ? n(m.colonRate,2) + ' per 1,000 words' : 'Rate needs 150 words') +
      cell('Blocks without double quotes', n(m.quoteFreeParagraphs), 'Not a dialogue detector') +
      '</dl><p class="structure-info">Blank lines separate paragraphs; wrapped lines do not. Sentences are estimates using ' +
      (m.segmentation === "Intl.Segmenter" ? "the browser’s English sentence segmenter with abbreviation and dialogue adjustments" : "a punctuation-based fallback") +
      '. Word counts use letter and number sequences with internal apostrophes or hyphens, so they may differ from the editing-notes count. Punctuation counts include literal marks. ' +
      'Shares and typical paragraph lengths require at least three paragraphs; typical sentence lengths and sentence spread need five sentences; density rates need 150 words. These are display safeguards, not warning thresholds.</p></details>';
  }
  return {measure, render};
})();
