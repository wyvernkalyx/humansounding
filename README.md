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

### Search health and research exports

The weekly refresh rebuilds the 13 comparison graphics and CSV and JSON files
from the same study groups as models.html. Use the comparison ID, unit and
condition together. An earlier release in one pair is specific to that pair.
Use the chart link to cite the method. Reported rates are rounded for display.

Run `node scripts/seo-audit.mjs` from a full checkout. Both refresh modes run
this audit after sitemap discovery. The Actions summary lists broken internal
links, missing assets and anchors, orphan pages, duplicate metadata, sitemap
gaps, excluded pages, and invalid JSON-LD. The research review covers source
changes. External references are counted locally without contacting those sites.
Run `node --test scripts/*.test.mjs` for offline checks.

Keep private search data out of the public repository and CI logs. The Monday
review can use authorized dashboards. For a private API report, run
`node scripts/search-performance.mjs` outside Actions with a short-lived
GSC_ACCESS_TOKEN scoped to webmasters.readonly and/or a BING_WEBMASTER_KEY
from your credential manager. GSC_PROPERTY defaults to the HTTPS URL prefix
and also accepts sc-domain:humansounding.com. Never commit credentials or
report output. Use only a property already verified for your account.

The report compares two seven-day periods ending four days before the run,
shows coverage, and samples queries with ten or more impressions. Review
zero-click queries and positions 4 through 15 as leads. Check the landing
page and query intent before editing. Missing days, anonymized queries and
provider limits can affect coverage. Google URL inspection is separate from
performance. Use Bing Webmaster Tools for Bing indexing. Keep the two
providers separate. A sitemap entry does not establish index coverage.

### Private Monday Search Console report

The search-console job runs after the weekly job, even if editorial research
fails. It reads the initiating commit's sitemap. Manual dispatch with
search_only checked skips paid research and publishing. Until GSC_PROVIDER is
set the scheduled job skips reporting. Errors never print Google responses.
No report goes into Pages, an Actions artifact, or the research model.

One-time setup for the property owner:

1. In a fresh dedicated Google Cloud project, run
   `bash scripts/setup-gsc.sh YOUR_PROJECT_ID` in Google Cloud Shell from a
   reviewed checkout. It enables the APIs and creates a service account
   with no project role. Its dedicated identity pool trusts this repository's
   Monday workflow and manual runs on main only. Keep this pool exclusive.
   Never generate or upload a service account key.
2. In Search Console settings, add the printed service account email as a
   restricted user on humansounding.com. The job prefers the HTTPS prefix
   and falls back to the domain. Set the optional GSC_PROPERTY variable to
   the exact property to force one. Inspection may be incomplete with
   restricted permission. The report flags gaps without escalating access.
3. Use a new private Google spreadsheet with general access Restricted.
   Share only this empty report workbook with the service account as Editor.
   Reserve tabs named GSC YYYY-MM-DD for reports. Reruns replace columns
   A through G on that week's generated tab. Keep personal notes elsewhere.
4. In GitHub Settings > Secrets and variables > Actions put the spreadsheet ID
   (between /d/ and /edit) in the repository secret GSC_SHEET_ID. Add
   GSC_SERVICE_ACCOUNT and then GSC_PROVIDER as repository variables using
   the printed values. Allow time for IAM changes to propagate.
5. In Actions > Weekly trend refresh > Run workflow on main select search_only.
   Check the private tab for reported dates, missing days and inspection
   coverage (up to 150 URLs). Protect write access to main. To disconnect,
   remove the provider variable and revoke the service account's access
   to the sheet, property and workload identity pool.

### Audience growth experiment (December 24, 2026)

The goal is to help more writers find the existing research and practical
editing tools. Do not equate traffic with accuracy or make claims that a
pattern detects AI. No paid advertising, new model-generation experiment,
browser extension or detector feature is part of this phase.

- **Launch:** two focused guides (contrast sentences and three-part lists),
  a teacher/editor resource, and practical additions to existing guides.
  Use the linked chart, its source and limitations, and the illustrative
  before/after card. Avoid creating overlapping pages for the same intent.
- **Discovery:** verify canonical URLs and local links with the SEO audit.
  Review indexing and query/page rows in the owner's private Search Console.
  A sitemap or a passing local audit does not prove Google indexed a page.
- **Distribution pilot:** prepare one shareable visual plus one useful edit each
  Monday. The private Monday review may schedule one approved organic post to
  HumanSounding’s LinkedIn company page. Other channels remain manual and
  require owner approval. Include source links, limitations and optional
  campaign tags. Do not mass-post or solicit backlinks.
- **Measurement:** the private weekly GSC report tracks the eight launch
  and comparison pages over November 26–December 23 (baseline) and December
  25–January 21 (first full post-release 28-day period). Exclude launch day.
  Partial windows are labeled and never treated as 28-day results. Missing
  page rows or dates are unknown, not zeros. Use property totals separately:
  page-level impressions can count more than one result from the same site.
  No query or performance data belongs in this public repository.
- **Review each Monday:** check coverage for these eight pages; distinguish
  unindexed URLs from indexed pages with low impressions. Check high-impression
  and low-click queries for intent and snippets. If impressions are low, test
  relevant outreach or improve distinctive examples, not dozens of tiny
  keyword pages. If impressions increase without clicks, review result titles
  and descriptions; if clicks increase, verify the landing page delivers the
  promised answer. Log changes and dates privately.
- **January review:** compare complete equal-length windows once final data
  is available, and also inspect non-brand queries and referral channels.
  New guide URLs had no pre-launch history: evaluate them separately from
  established comparison pages. Treat changes as observational; seasonality,
  model news and indexing delays affect the results. Continue, revise or
  discontinue based on evidence rather than a guaranteed traffic target.

The report requires the approved Search Console integration documented
above. Until configured, use the owner's exports and private notes.

### Weekly social graphics

The weekly refresh renders social-ready PNGs locally with Python, Pillow and
DejaVu Sans. No additional model call, paid service or social credential is
used by GitHub Actions. Install `python3-pil` and `fonts-dejavu-core` on Debian/
Ubuntu (or provide an equivalent Python with Pillow and DejaVu installed);
run `python3 scripts/social-assets.test.py` and the usual offline Node tests.

- `research/social/YYYY-MM-DD.json` is the edition's public manifest.
- `research/social/YYYY-MM-DD.png` is the plain-English writing takeaway from
  that edition, clearly labeled as editorial guidance, not a measurement.
- Comparison PNGs use content-derived names and the curated
  `research/comparisons.json` values, method, unit and evidence label. They are
  separate studies, not necessarily findings from the current edition. Complex
  or unsupported groups are omitted rather than squeezed into illegible or
  misleading graphics.

The separate Monday review checks the exact edition date, article, manifest
and live PNG hash, then checks that the proposed post actually matches the
image and original evidence. It can choose a relevant curated comparison or
the current writing-takeaway card, not an unrelated chart. If assets are missing,
invalid, inaccessible or stale, it reports the problem and does not schedule
a duplicate or make a claim from an unverified image. The workflow never
publishes private performance metrics or changes detector/checker behavior.
Assets are public and archived with research; the social publishing connection
and its results remain private. The December 28, 2026 launch post was scheduled
separately and must not be duplicated.
