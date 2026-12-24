// The weekly article summary is text, not markup or new research.
export const FALLBACK_TAKEAWAY = "Review the wording in your draft for clarity and keep choices that suit the reader. Check the facts before publishing. A familiar writing habit can be a reason to review a sentence, but cannot establish who wrote it.";

export function normalizeTakeaway(value) {
  if (typeof value !== "string" || /[<>\u2014\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)) return null;
  const clean = value.trim().replace(/\s+/g, " ");
  const words = clean.split(" ").length;
  return clean.length >= 100 && clean.length <= 420 && words >= 20 && words <= 75 ? clean : null;
}
const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function renderTakeaway(value) {
  const summary = normalizeTakeaway(value) || FALLBACK_TAKEAWAY;
  return `    <section class="writing-takeaway" aria-labelledby="writing-takeaway-title">
      <h2 id="writing-takeaway-title">What this means for your writing</h2>
      <p class="takeaway-text">${escape(summary)}</p>
    </section>`;
}
