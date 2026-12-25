import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildWeeklySocial } from "./social-assets.mjs";

test("an unsafe edition date cannot create arbitrary files", () => {
  assert.equal(buildWeeklySocial({iso:"../../oops",slug:"../../oops"}),null);
  assert.equal(buildWeeklySocial({iso:"2026-02-31",slug:"2026-02-31"}),null);
});

test("failed renderer invalidates a previous same-date manifest, keeps historical cards", () => {
  const dir = mkdtempSync(join(tmpdir(),"hs-social-fail-"));
  const original = process.cwd();
  const oldPython = process.env.HUMANSOUNDING_SOCIAL_PYTHON;
  try {
    process.chdir(dir);
    mkdirSync("research/social",{recursive:true});
    const date = "2026-12-28";
    writeFileSync("research/social/2026-12-21.png","historical image");
    writeFileSync("research/social/"+date+".json",JSON.stringify({status:"ready",date}));
    process.env.HUMANSOUNDING_SOCIAL_PYTHON = "/nonexistent-python";
    assert.equal(buildWeeklySocial({iso:date,slug:date,title:"Published title",
      deck:"Published description",takeaway:"Published takeaway"}),null);
    const result = JSON.parse(readFileSync("research/social/"+date+".json","utf8"));
    assert.equal(result.status,"unavailable");
    assert.equal(result.date,date);
    assert.equal(readFileSync("research/social/2026-12-21.png","utf8"),"historical image");
  } finally {
    if(oldPython===undefined)delete process.env.HUMANSOUNDING_SOCIAL_PYTHON;
    else process.env.HUMANSOUNDING_SOCIAL_PYTHON=oldPython;
    process.chdir(original);
    rmSync(dir,{recursive:true,force:true});
  }
});
