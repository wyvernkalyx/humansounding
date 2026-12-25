#!/usr/bin/env python3
"""Offline regression tests for weekly share-image generation."""
from copy import deepcopy
from decimal import Decimal
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

from PIL import Image

spec = importlib.util.spec_from_file_location("build_social_assets", Path(__file__).with_name("build-social-assets.py"))
social = importlib.util.module_from_spec(spec)
spec.loader.exec_module(social)

DATE = "2026-12-25"
NEXT_DATE = "2027-01-01"
TAKEAWAY = (
    "Read the draft aloud to notice where recurring patterns interrupt the reader. "
    "Keep useful choices, check the facts, and revise each sentence for its particular purpose."
)


def article(date=DATE, title="A practical editing lesson", takeaway=TAKEAWAY):
    return {"iso": date, "slug": date, "title": title, "deck": "Example only.", "takeaway": takeaway}


def comparisons():
    common = {
        "comparison": "fixture-study", "study": "Measured comparison",
        "unit": "Markers per 1,000 words", "evidence": "Measured",
        "method": "Two matching prompts were measured with the same method.",
        "source": "Test fixture, not publication data.",
        "references": "https://example.org/paper",
        "chart": "https://humansounding.com/models.html#fixture-study",
        "verified": "2026-12-21",
    }
    return [
        dict(common, sample="Sample A", condition="Prompt A", value=Decimal("0.12")),
        dict(common, sample="Sample B", condition="Prompt B", value=Decimal("2.50")),
    ]


class SocialAssetTests(unittest.TestCase):
    def verify_png(self, out, asset):
        filename = asset["filename"]
        self.assertEqual(Path(filename).name, filename)
        self.assertEqual(asset["path"], "/research/social/" + filename)
        self.assertEqual(asset["url"], "https://humansounding.com" + asset["path"])
        image = out / filename
        self.assertEqual(asset["sha256"], hashlib.sha256(image.read_bytes()).hexdigest())
        self.assertEqual(asset["width"], 1200)
        self.assertEqual(asset["height"], 1200)
        self.assertTrue(asset["alt"])
        with Image.open(image) as png:
            self.assertEqual(png.size, (1200, 1200))
            self.assertEqual(png.format, "PNG")
            png.verify()

    def test_manifest_exact_values_and_links(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            manifest = social.generate(DATE, article(), comparisons(), out)
            stored = json.loads((out / (DATE + ".json")).read_text())
            self.assertEqual(stored["schema_version"], 1)
            self.assertEqual(stored["status"], "ready")
            self.assertEqual(stored["date"], DATE)
            self.assertEqual(stored["article"], {
                "url": "https://humansounding.com/blog/2026-12-25.html",
                "title": article()["title"], "takeaway": TAKEAWAY,
            })
            self.assertEqual(manifest["takeaway"]["kind"], "takeaway")
            self.assertEqual(manifest["takeaway"]["filename"], DATE + ".png")
            self.verify_png(out, manifest["takeaway"])
            chart = manifest["charts"][0]
            self.verify_png(out, chart)
            self.assertEqual(chart["kind"], "comparison")
            self.assertEqual(chart["rows"][0]["value"], Decimal("0.12"))
            self.assertEqual(chart["rows"][1]["display_value"], "2.50")
            self.assertEqual(stored["charts"][0]["rows"][1]["value"], 2.5)
            self.assertEqual(chart["rows"][0]["condition"], "Prompt A")
            self.assertEqual(chart["references"], ["https://example.org/paper"])
            self.assertEqual(chart["source_url"], comparisons()[0]["chart"])
            self.assertEqual(chart["unit"], comparisons()[0]["unit"])
            self.assertEqual(chart["evidence"], "Measured")
            self.assertEqual(chart["verified"], "2026-12-21")
            self.assertIn(chart["sha256"][:20], chart["filename"])
            self.assertNotIn("article_url", chart)
            self.assertFalse(manifest["omitted"])

    def test_determinism_and_history(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            out = Path(a)
            other = Path(b)
            first = social.generate(DATE, article(), comparisons(), out)
            social.generate(DATE, article(), comparisons(), other)
            social.generate(DATE, article(), comparisons(), out)
            snapshot = {p.name: p.read_bytes() for p in out.iterdir()}
            self.assertEqual(snapshot, {p.name: p.read_bytes() for p in other.iterdir()})
            second = social.generate(NEXT_DATE, article(NEXT_DATE), comparisons(), out)
            self.assertEqual(first["charts"][0]["filename"], second["charts"][0]["filename"])
            for name, original in snapshot.items():
                self.assertEqual((out / name).read_bytes(), original)

    def test_invalid_date_or_mismatched_slug(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            for bad in ("2026-02-29", "2026-12-5", "../other", "2026-12-25/other", ""):
                with self.subTest(bad=bad), self.assertRaises(social.Invalid):
                    social.generate(bad, article(), comparisons(), out)
            mismatch = article()
            mismatch["slug"] = "../../index"
            with self.assertRaises(social.Invalid):
                social.generate(DATE, mismatch, comparisons(), out)
            self.assertFalse(list(out.iterdir()))

    def test_unsafe_citations_and_comparison_metadata(self):
        def fails(changes):
            rows = comparisons()
            for row in rows:
                row.update(changes)
            with self.assertRaises(social.Invalid):
                social.chart_rows("fixture-study", rows, DATE)
        for url in ("javascript:alert(1)", "http://example.org", "https://user:pass@example.org", "https://", "https://example.org/ <script>", "https://example.org | https://example.org"):
            with self.subTest(url=url):
                fails({"references": url})
        fails({"chart": "https://unrelated.example.com/models.html#fixture-study"})
        fails({"chart": "https://humansounding.com/models.html#other"})
        fails({"verified": "2027-02-01"})
        fails({"evidence": "Anecdotal"})
        fails({"evidence": []})
        rows = comparisons()
        rows[1]["unit"] = "Percent"
        with self.assertRaises(social.Invalid):
            social.chart_rows("fixture-study", rows, DATE)
        rows = comparisons()
        rows[1]["condition"] = ""
        with self.assertRaises(social.Invalid):
            social.chart_rows("fixture-study", rows, DATE)
        with self.assertRaises(social.Invalid):
            social.chart_rows("../../index", comparisons(), DATE)

    def test_invalid_numbers_or_overcomplex_group(self):
        for value in (True, None, "1.25", float("nan"), float("inf"), -1, 10**15, Decimal("0.000000000000000000001"), Decimal("1e-1000000000")):
            with self.subTest(value=value), self.assertRaises(social.Invalid):
                social.numeric_value(value)
        with self.assertRaises(social.Invalid):
            social.chart_rows("fixture-study", [dict(row, value=0) for row in comparisons()], DATE)
        with tempfile.TemporaryDirectory() as directory:
            rows = [dict(comparisons()[0], sample=f"Sample {i}") for i in range(7)]
            rows.append(dict(comparisons()[0], comparison="../../unsafe"))
            manifest = social.generate(DATE, article(), rows, Path(directory))
            self.assertEqual(len(manifest["charts"]), 0)
            self.assertEqual(len(manifest["omitted"]), 2)
            self.assertTrue(any(item.get("comparison") == "fixture-study" for item in manifest["omitted"]))
            self.assertTrue(all(p.name.startswith(DATE) for p in Path(directory).iterdir()))

    def test_invalid_takeaway_cannot_publish_card(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            for bad in (None, "Short.", TAKEAWAY + "<script>", TAKEAWAY + "\u2014", "valid " * 100):
                with self.subTest(bad=bad):
                    manifest = social.generate(DATE, article(takeaway=bad), [], out)
                    self.assertIsNone(manifest["takeaway"])
                    self.assertEqual(manifest["status"], "no-takeaway")
                    self.assertEqual(manifest["article"]["title"], article()["title"])
                    self.assertFalse((out / (DATE + ".png")).exists())
                    self.assertTrue(manifest["omitted"])

    def assert_no_text_overlap(self, canvas):
        for i, (x0,y0,x1,y1) in enumerate(canvas.boxes):
            self.assertGreaterEqual(x0, social.MARGIN - 2)
            self.assertGreaterEqual(y0, 28)
            self.assertLessEqual(x1, social.RIGHT + 2)
            self.assertLessEqual(y1, social.SIZE - 40)
            for a,b,c,d in canvas.boxes[i+1:]:
                # Glyph bounding boxes may overhang by 2 px; never have colliding lines.
                self.assertFalse(min(x1,c) - max(x0,a) > 2 and min(y1,d) - max(y0,b) > 2)

    def test_long_text_layout_and_title_metadata(self):
        long_takeaway = ("Review every sentence in the draft for clarity and rhythm. " * 6).strip()
        self.assertLessEqual(len(long_takeaway), 420)
        title = "Unbreakable" * 14
        cv, meta = social.take_card(DATE, article(title=title, takeaway=long_takeaway))
        self.assertEqual(meta["title"], "Writing takeaway")
        self.assert_no_text_overlap(cv)
        with tempfile.TemporaryDirectory() as directory:
            manifest = social.generate(DATE, article(title=title, takeaway=long_takeaway), [], Path(directory))
            self.assertEqual(manifest["article"]["title"], title)
            self.assertEqual(manifest["takeaway"]["takeaway"], long_takeaway)
        cv, meta = social.draw_chart(social.chart_rows("fixture-study", comparisons(), DATE))
        self.assert_no_text_overlap(cv)
        self.assertIn("Sample B (Prompt B): 2.50", meta["alt"])

    def test_unreadable_text_omitted_not_truncated(self):
        with tempfile.TemporaryDirectory() as directory:
            rows = [dict(comparisons()[0], sample=f"Sample {i}") for i in range(6)]
            long_method = ("In this very long study context method statement we explain conditions in detail. " * 8).strip()
            for row in rows:
                row["method"] = long_method
            manifest = social.generate(DATE, article(), rows, Path(directory))
            self.assertEqual(manifest["charts"], [])
            self.assertEqual(manifest["omitted"][0]["comparison"], "fixture-study")


if __name__ == "__main__":
    unittest.main()
