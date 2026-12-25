// Public social art belongs to the weekly repository refresh, not to the
// private publishing/analytics task. The manifest is the handoff contract.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = "research/social";
const origin = "https://humansounding.com";
const pngMagic = Buffer.from([137,80,78,71,13,10,26,10]);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

export function buildWeeklySocial(entry) {
  const date = entry?.iso;
  // A model-controlled value must never determine an arbitrary file path.
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date ||
      entry.slug !== date) {
    console.warn("::warning::Social assets skipped: invalid edition date.");
    return null;
  }
  const articleUrl = origin + "/blog/" + date + ".html";
  const imageUrl = origin + "/research/social/" + date + ".png";
  const output = join(root,date + ".json");
  const staging = mkdtempSync(join(tmpdir(),"hs-social-"));
  try {
    const input = join(staging,"entry.json");
    // Only public article fields, never private trend-refresh data or secrets.
    writeFileSync(input,JSON.stringify({iso:date,slug:date,title:entry.title,
      deck:entry.deck,takeaway:entry.takeaway}));
    mkdirSync(root,{recursive:true});
    execFileSync(process.env.HUMANSOUNDING_SOCIAL_PYTHON || "python3",[
      "scripts/build-social-assets.py","--date",date,"--article",input,
      "--comparisons","research/comparisons.json","--out",root
    ],{stdio:"pipe",timeout:90000,maxBuffer:1024*1024});
    const manifest = JSON.parse(readFileSync(output,"utf8"));
    const card = manifest.takeaway;
    if (manifest.date !== date || manifest.article?.url !== articleUrl ||
        manifest.article?.title !== entry.title || manifest.article?.takeaway !== entry.takeaway ||
        manifest.status !== "ready" || card?.kind !== "takeaway" || card.url !== imageUrl ||
        card.width !== 1200 || card.height !== 1200 || !card.alt) throw Error("bad manifest");
    const png = readFileSync(join(root,date+".png"));
    if (png.length < 32 || png.length > 5*1024*1024 ||
        !png.subarray(0,8).equals(pngMagic) ||
        png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 1200 ||
        hash(png) !== card.sha256) throw Error("bad takeaway PNG");
    console.log("Weekly social assets ready: " + imageUrl + " and " + manifest.charts.length + " curated comparison(s).");
    return "/research/social/" + date + ".png";
  } catch {
    // Invalidate the same-date manifest if a repeat build failed. Do not delete
    // older images: prior LinkedIn posts and editions may still link to them.
    mkdirSync(root,{recursive:true});
    const failed = output + ".tmp";
    writeFileSync(failed,JSON.stringify({schema_version:1,status:"unavailable",date,
      article:{url:articleUrl},reason:"Social asset generation or validation did not complete."},null,2)+"\n");
    renameSync(failed,output);
    console.warn("::warning::Weekly social assets unavailable; publishing must wait. Research article is still intact.");
    return null;
  } finally {
    rmSync(staging,{recursive:true,force:true});
  }
}
