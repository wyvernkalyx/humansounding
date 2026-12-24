// HumanSounding shared shell script: theme, mobile nav, analytics, live data.
// Everything runs client-side; drafts and page text are never transmitted.

// ---- theme (set early by the inline snippet in each page's <head>; this wires the toggle) ----
function hsSetTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("hs_theme", t); } catch { /* storage blocked */ }
}
document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("themeBtn");
  if (btn) btn.addEventListener("click", () => {
    hsSetTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  // Keep existing static links usable without JS, including older columns.
  const nav = document.querySelector("#topnav .in");
  if (!nav) return;
  const path = location.pathname;
  const pages = [
    ["/blog.html", "Research"], ["/models.html", "Models"], ["/trends.html", "Trends"],
    ["/ai-writing-tells.html", "Glossary"], ["/fix-your-ai.html", "Writing tools"],
    ["/about.html", "About"]
  ];
  const research = path.startsWith("/blog/") || /^\/(archive(-\d+)?|changelog)\.html$/.test(path);
  const links = pages.map(([url, name]) => {
    const current = path === url ? ' aria-current="page"' :
      path.startsWith("/model-") && url === "/models.html" ? ' aria-current="location"' :
      research && url === "/blog.html" ? ' aria-current="location"' : "";
    return '<a href="' + url + '"' + current + '>' + name + '</a>';
  }).join("");
  nav.classList.add("mast");
  nav.innerHTML = '<a href="/" class="wordmark"><span aria-hidden="true"></span>HumanSounding</a>' +
    '<button class="nav-toggle" aria-expanded="false" aria-controls="destinations">Menu</button>' +
    '<div id="destinations">' + links + '</div>' +
    '<a class="draft-link" href="/checker.html">Check a draft</a>';
  const toggle = nav.querySelector(".nav-toggle");
  const menu = nav.querySelector("#destinations");
  const close = () => {
    menu.classList.remove("expanded");
    toggle.setAttribute("aria-expanded", "false");
  };
  toggle.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", String(menu.classList.toggle("expanded")));
  });
  document.addEventListener("click", e => { if (!toggle.contains(e.target)) close(); });
  document.addEventListener("focusin", e => { if (!nav.contains(e.target)) close(); });
  nav.addEventListener("keydown", e => {
    if (e.key === "Escape" && menu.classList.contains("expanded")) {
      close();
      toggle.focus();
    }
  });
  const main = document.querySelector("main");
  if (main) {
    const skip = document.createElement("a");
    skip.href = "#" + (main.id ||= "main-content");
    skip.className = "skip-link";
    skip.textContent = "Skip to content";
    document.body.prepend(skip);
  }
  // Preserve all published prose. Add a compact reading aid to long articles.
  if (main && document.querySelector('script[type="application/ld+json"]') &&
      document.querySelector('meta[property="og:type"][content="article"]')) {
    main.classList.add("reading");
    const headings = [...main.querySelectorAll("h2")].filter(h => !h.closest(".writing-takeaway"));
    if (headings.length >= 3 && !main.querySelector(".toc")) {
      const contents = document.createElement("details");
      contents.className = "contents";
      const summary = document.createElement("summary");
      summary.textContent = "In this article";
      contents.append(summary);
      headings.forEach((heading, index) => {
        const link = document.createElement("a");
        link.href = "#" + (heading.id ||= "section-" + (index + 1));
        link.textContent = heading.textContent;
        contents.append(link);
      });
      headings[0].before(contents);
    }
  }

});

// ---- analytics (aggregate-only; no text, no IPs stored) ----
const TRACK_URL = "https://mrkvxxmzekasxtpscawj.supabase.co/functions/v1/track";
const TRACK_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ya3Z4eG16ZWthc3h0cHNjYXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYzNzY3ODIsImV4cCI6MjEwMTk1Mjc4Mn0.NCDkRv2KxJge8mvXZ_fGrfwocJA8VOx93-P7FGsLI04";
async function ping(payload) {
  try {
    const r = await fetch(TRACK_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": "Bearer " + TRACK_KEY },
      body: JSON.stringify(payload || {})
    });
    return await r.json();
  } catch { return null; }
}
(async () => {
  // A "visit" = first pageload in a rolling 30-minute window for this browser,
  // shared across tabs and surviving refreshes (localStorage timestamp only).
  let isNew = true;
  try {
    const now = Date.now();
    const last = Number(localStorage.getItem("hs_last")) || 0;
    isNew = now - last > 30 * 60 * 1000;
    localStorage.setItem("hs_last", String(now));
  } catch { /* storage blocked: count conservatively as a repeat, not a new visit */ isNew = false; }
  const res = await ping({ new_session: isNew, ref: document.referrer || "" });
  if (res && typeof res.sessions === "number") {
    const el = document.getElementById("meterN");
    if (el) { el.textContent = res.sessions.toLocaleString(); const m = document.getElementById("meter"); if (m) m.hidden = false; }
  }
})();

// ---- live site data (Supabase; every consumer must render embedded fallback first) ----
const escHtml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function fetchSiteData() {
  try {
    const r = await fetch(TRACK_URL + "?what=data", { headers: { "authorization": "Bearer " + TRACK_KEY } });
    const j = await r.json();
    if (j && j.data && Array.isArray(j.data.trends)) return j.data;
  } catch { /* fallback already rendered */ }
  return null;
}

// download helper for the portable instructions (embedded in the page as text/plain)
function dl(name, srcId) {
  const text = document.getElementById(srcId).textContent.trim() + "\n";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  ping({ event: "dl_portable" });
}
