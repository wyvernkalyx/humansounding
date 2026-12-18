# HumanSounding

The AI Vernacular Index: a live reference for the words, phrases, and habits that mark text as model-written, with a browser-side draft checker and downloadable instruction files that steer any model away from the worst tells.

Live site: https://humansounding.com (also at https://wyvernkalyx.github.io/humansounding/)

Everything runs client-side; the draft checker never transmits your text. Analytics are aggregate-only (daily visit counts, which tells fired, referrer domains; no IPs, no cookies, no content).

## Pages

- `/` Home: the promise in one screen, routed to the Checker and Fix pages
- `/checker.html` the in-browser draft checker (14 phrase rules, em-dash density, and a separate cadence check)
- `/trends.html` the trend board, per-model accents, the numbers, and this week's edition, in tabs
- `/fix-your-ai.html` the instruction-file journey, routed by which AI you use
- `/blog.html` the weekly column ("This week in AI writing") plus the guides and full archive
- `/about.html` honesty rules, privacy, and the source list
- `/changelog.html` recent weekly editions (kept URL); `/feed.xml` RSS

Shared shell lives in `assets/site.css` and `assets/site.js`. No build step; plain static HTML/CSS/JS on GitHub Pages.

## The weekly robot

`scripts/refresh.mjs` runs every Monday in GitHub Actions: it researches the last two weeks with the Claude API (web search), validates hard, updates Supabase `site_data` (trend board, weekly note, hero specimen, direction history), and regenerates the committed files: `trending.txt`, the skill's trending section, the narrative weekly column at `blog/<date>.html`, the blog index, `changelog.html`, and `feed.xml`. Every live slot on the site renders embedded fallback content if the backend is paused.

Data sources are cited on the About page. Updated weekly.

### Evergreen review

After the weekly files are generated, `scripts/refresh.mjs` compares the column,
change notes, and changed trend evidence with broad claims on related topics.
The GitHub Actions summary lists file and line references for editorial review.
This keyword check can miss paraphrases and surface historical statements.
Confirm each lead against the original study. Check the version, units, and
writing task. Preserve historical findings and add a dated note when needed.
The review cannot edit a guide or block publication. The separate
`scripts/check-staleness.mjs` check tracks changes in our own measured rates.

Run the offline tests with `node --test scripts/evergreen-review.test.mjs`.

### Archive and sitemap

The refresh runs `node scripts/build-discovery.mjs` after writing the weekly
edition. Run it from the repository root after adding pages or changing the
About reading list. It builds linked pages of 12 editions from dated files
in `blog/`, keeps the full archive independent of the recent feed, and
uses article metadata for sitemap dates. The unlisted reader study stays out.
The homepage, checker, and measurement scripts share `assets/checker.js`.
Run `node --test scripts/*.test.mjs` for offline regression checks.

### Model research

Run `node scripts/build-models.mjs`, then `node scripts/build-discovery.mjs`
and `node --test scripts/*.test.mjs`. Both refresh modes regenerate the
directory, comparisons and profile pages before sitemap discovery. Published
column dates and exact version mentions supply the reading links. The job
summary flags matching profiles and potential new releases for source review.
Generic product mentions cannot identify the August samples.

Edit reviewed rows in `scripts/model-evidence.mjs` and chart definitions in
`scripts/build-models.mjs`. Keep old observations, units, protocols and
source links. Add a separate panel when the method changes. The verification
date records an editorial check of the underlying evidence. Never advance it
just because a column mentions a version. The August panels use the September
1 release of rules.json, pinned in scripts/august-sample.json so a new
checker release cannot silently rewrite historical comparisons. Generated HTML should
never be edited by hand.
