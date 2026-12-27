// Run from the repository root. Use published files, independent of the 12-week feed.
import { researchFollow } from "./research-follow.mjs";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const root = "https://humansounding.com/";
const size = 12;
const page = n => n === 1 ? "archive.html" : "archive-" + n + ".html";
const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const dated = /^blog\/\d{4}-\d{2}-\d{2}\.html$/;
const archive = /^archive(?:-\d+)?\.html$/;
const blog = read("blog.html");
const urls = new Map();
const issues = [];

const about = read("about.html");
const sources = about.match(/<div class="sources">([\s\S]+?)<\/div>/)?.[1];
const count = sources?.match(/<p>\s*<a href=/g)?.length;
if (!count) throw Error("Missing About source list");
const counted = about.replace(/(Browse the |Our )\d+ sources/g, (_, prefix) => prefix + count + " sources");
if (counted !== about) writeFileSync("about.html", counted);

for (const dir of ["", "blog/"]) {
  for (const name of readdirSync(dir || ".").sort()) {
    if (!/^[\w-]+\.html$/.test(name) || archive.test(name)) continue;
    const path = dir + name;
    // Keep the unlisted reader experiment out of search submissions.
    if (path === "human-or-ai.html") continue;
    const html = read(path);
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    const url = root + (path === "index.html" ? "" : path);
    if (/name="robots"[^>]*noindex/i.test(html)) continue;
    if (canonical !== url) {
      if (dated.test(path)) throw Error("Check canonical in " + path);
      continue;
    }
    // Never invent a modification date from a checkout timestamp.
    const modified = html.match(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})"/)?.[1];
    urls.set(url, modified);
    if (dated.test(path)) {
      const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      if (!data.headline || !data.description) throw Error("Missing edition metadata in " + path);
      issues.push({path, date: name.slice(0, 10), title: data.headline, deck: data.description});
    }
  }
}
issues.reverse();
if (!issues.length) throw Error("No weekly editions found");
const total = Math.ceil(issues.length / size);
const frame = blog.slice(0, blog.indexOf("<main "));
const footer = blog.slice(blog.indexOf('<footer class="site">'), blog.indexOf("// filter pills")).split("<script>")[0];
if (!frame.includes('id="topnav"') || !footer.includes("themeBtn")) throw Error("Check blog template");
const format = date => new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {dateStyle:"long",timeZone:"UTC"});
for (let n = 1; n <= total; n++) {
  const batch = issues.slice((n - 1) * size, n * size);
  const title = "This week in AI writing | Archive " + n;
  const range = format(batch.at(-1).date) + " to " + format(batch[0].date);
  const description = "HumanSounding’s weekly reporting on AI writing, " + range + ".";
  const url = root + page(n);
  urls.set(url, null);
  const head = frame
    .replace(/<title>.*?<\/title>/, "<title>" + title + " | HumanSounding</title>")
    .replace(/(<meta property="og:title" content=")[^"]+/, "$1" + title)
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]+/g, "$1" + description)
    .replaceAll(root + "blog.html", url)
    .replace('href="/blog.html" aria-current="page"', 'href="/blog.html"');
  const cards = batch.map(({path, date, title, deck}) =>
    '    <a class="card post" href="/' + path + '"><time class="kicker" datetime="' + date + '">' + format(date) +
    '</time><h2>' + escape(title) + '</h2><p>' + escape(deck) + '</p></a>').join("\n");
  const pager = [
    n > 1 && '<a class="btn2" rel="prev" href="/' + page(n-1) + '">Newer editions</a>',
    '<span aria-current="page">Page ' + n + ' of ' + total + '</span>',
    n < total && '<a class="btn2" rel="next" href="/' + page(n+1) + '">Older editions</a>'
  ].filter(Boolean).join("\n    ");
  writeFileSync(page(n), head.replaceAll(".post h3", ".post h2") +
    '<main class="wrap-narrow" style="max-width:1028px">\n' +
    '  <h1 class="page">Weekly archive</h1>\n' +
    '  <p class="pagesub">' + range + ' &middot; <a href="/blog.html">Latest research and guides</a></p>\n' +
    '  <div class="grid">\n' + cards + '\n  </div>\n' +
    '  <nav aria-label="Archive pages" style="display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap;margin:32px 0">\n    ' +
    pager + '\n  </nav>\n</main>\n\n' + researchFollow + '\n' + footer + '</body>\n</html>\n');
}
const rows = [...urls].sort(([a], [b]) => a.localeCompare(b, "en")).map(([url, date]) =>
  "  <url>\n    <loc>" + escape(url) + "</loc>\n" + (date ? "    <lastmod>" + date + "</lastmod>\n" : "") + "  </url>");
writeFileSync("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + rows.join("\n") + "\n</urlset>\n");
console.log(issues.length, "editions,", total, "archive pages,", urls.size, "canonical URLs,", count, "sources");
