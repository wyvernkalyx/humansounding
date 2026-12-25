#!/usr/bin/env python3
"""Build share images from an already validated weekly article and curated comparisons.

No network access, no model calls. Comparison images are content addressed;
weekly takeaway cards and indexes are date-addressed, and past weeks are preserved.
"""
import argparse
import collections
import datetime as dt
from decimal import Decimal
from io import BytesIO
import hashlib
import json
import math
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import urlsplit

from PIL import Image, ImageDraw, ImageFont

SIZE = 1200
MARGIN = 74
RIGHT = SIZE - MARGIN
WIDTH = RIGHT - MARGIN
ROOT_URL = "https://humansounding.com"
PUBLIC_PREFIX = "/research/social/"
PALETTE = {
    "paper": "#FAF9F4", "ink": "#17382D", "muted": "#425B52",
    "green": "#23634F", "line": "#D6DED6", "gold": "#A46704",
    "blue": "#34638E",
}
ID_RE = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}", re.ASCII)
DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}", re.ASCII)
FONT_DIR = Path(os.environ.get("HS_SOCIAL_FONT_DIR", "/usr/share/fonts/truetype/dejavu"))
EVIDENCE_LABELS = {"Measured", "Independently measured", "Calculated"}
FALLBACK_LIMIT = "This is editing guidance, not an authorship test."
CHART_LIMIT = "These figures describe the linked study. They cannot establish authorship."


class Invalid(ValueError):
    pass


def date_value(s):
    if not isinstance(s, str) or not DATE_RE.fullmatch(s):
        raise Invalid("date must be YYYY-MM-DD")
    try:
        date = dt.date.fromisoformat(s)
    except ValueError as e:
        raise Invalid("invalid calendar date") from e
    if date.isoformat() != s:
        raise Invalid("invalid calendar date")
    return date


def plain(s, max_length, field):
    if not isinstance(s, str) or re.search(r"[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]", s):
        raise Invalid(field + " must be plain printable text")
    result = " ".join(s.split())
    if not result or len(result) > max_length:
        raise Invalid(field + " is empty or too long")
    return result


def takeaway_text(value):
    # Mirror scripts/reader-takeaway.mjs; never make up new advice.
    if not isinstance(value, str) or re.search(r"[<>\u2014\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]", value):
        raise Invalid("missing or invalid published takeaway")
    s = " ".join(value.split())
    if not 100 <= len(s) <= 420 or not 20 <= len(s.split(" ")) <= 75:
        raise Invalid("published takeaway exceeds its validated length bounds")
    return s


def canonical_url(date):
    return f"{ROOT_URL}/blog/{date}.html"


def references(value):
    if not isinstance(value, str) or len(value) > 3000:
        raise Invalid("invalid references")
    urls = value.split(" | ")
    for url in urls:
        if not url or re.search(r"[\s<>\"'\\\x00-\x1f\x7f]", url):
            raise Invalid("reference must be an absolute HTTPS URL")
        try:
            parsed = urlsplit(url)
            port = parsed.port
        except ValueError as e:
            raise Invalid("invalid reference URL") from e
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or port not in (None, 443):
            raise Invalid("reference must be an absolute HTTPS URL")
        if "." not in parsed.hostname or parsed.hostname.startswith(".") or parsed.hostname.endswith("."):
            raise Invalid("invalid reference host")
    if len(set(urls)) != len(urls):
        raise Invalid("duplicate references")
    return urls


def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")), size)


def wrap(draw, text, face, max_width):
    """Wrap using measured glyph widths, never truncate or split a word."""
    lines = []
    line = ""
    for word in text.split():
        if draw.textlength(word, font=face) > max_width:
            raise Invalid("single word cannot fit in the image at a readable size")
        candidate = f"{line} {word}".strip()
        if line and draw.textlength(candidate, font=face) > max_width:
            lines.append(line)
            line = word
        else:
            line = candidate
    if line:
        lines.append(line)
    return lines


class Canvas:
    """Measure every text line before drawing; track occupied areas to prohibit clipping."""
    def __init__(self):
        self.image = Image.new("RGB", (SIZE, SIZE), PALETTE["paper"])
        self.draw = ImageDraw.Draw(self.image)
        self.boxes = []
        self.draw.rectangle((0, 0, SIZE, 14), fill=PALETTE["green"])

    def text(self, text, x, y, size, bold=False, color="ink", max_width=None):
        face = font(size, bold)
        x0, y0, x1, y1 = self.draw.textbbox((x, y), text, font=face, anchor="lt")
        right = x + max_width if max_width is not None else RIGHT
        if x0 < MARGIN - 2 or y0 < 28 or x1 > right + 2 or x1 > RIGHT + 2 or y1 > SIZE - 40:
            raise Invalid(f"text falls outside the safe layout: {text[:60]}")
        self.draw.text((x, y), text, font=face, fill=PALETTE[color], anchor="lt")
        self.boxes.append((x0, y0, x1, y1))
        return y1

    def block(self, text, y, size, *, bold=False, color="ink", leading=None, max_width=WIDTH):
        face = font(size, bold)
        lines = wrap(self.draw, text, face, max_width)
        leading = leading or math.ceil(size * 1.35)
        last = y
        for line in lines:
            last = self.text(line, MARGIN, y, size, bold, color, max_width)
            y += leading
        return max(y, last + 4)

    def divider(self, y):
        self.draw.line((MARGIN, y, RIGHT, y), fill=PALETTE["line"], width=3)

    def png(self):
        buffer = BytesIO()
        self.image.save(buffer, format="PNG", optimize=False, compress_level=9)
        return buffer.getvalue()


def fit_block(canvas, text, max_height, max_width, sizes, bold=False, leading_factor=1.35):
    """Select largest allowed point size whose measured wrapped lines fit."""
    for s in sizes:
        try:
            ls = wrap(canvas.draw, text, font(s, bold), max_width)
        except Invalid:
            continue
        if ls and len(ls) * math.ceil(s * leading_factor) <= max_height:
            return s, ls, math.ceil(s * leading_factor)
    raise Invalid("text would make the image unreadable or exceed safe margins")


def take_card(date, article):
    if not isinstance(article, dict) or article.get("iso") != date or article.get("slug") != date:
        raise Invalid("article iso and slug must match the requested date")
    takeaway = takeaway_text(article.get("takeaway"))
    cv = Canvas()
    cv.text("HumanSounding", MARGIN, 56, 36, True, "green")
    cv.text(date, RIGHT - int(cv.draw.textlength(date, font=font(27))), 64, 27, color="muted")
    cv.divider(115)
    cv.text("Writing takeaway", MARGIN, 147, 48, True)
    # Article title is optional as it may itself be long or contain unsupported markup.
    title = None
    y = 242
    try:
        candidate = plain(article.get("title"), 100, "title")
        if candidate:
            s, _, lead = fit_block(cv, candidate, 126, WIDTH, (39, 36, 33), True)
            next_y = cv.block(candidate, y, s, bold=True, color="green", leading=lead)
            y = next_y + 33
            title = candidate
    except Invalid:
        # Layout has not yet been drawn if fit_block fails.
        title = None
    limit_y = 1040
    size, _, leading = fit_block(cv, takeaway, limit_y - y, WIDTH, (55, 52, 49, 46, 43, 40, 37), leading_factor=1.44)
    end_y = cv.block(takeaway, y, size, leading=leading)
    if end_y > limit_y:
        raise Invalid("takeaway would overlap footer")
    cv.divider(limit_y + 6)
    cv.text(FALLBACK_LIMIT, MARGIN, 1067, 27, color="muted")
    cv.text("humansounding.com/blog/" + date + ".html", MARGIN, 1124, 30, True, "green")
    alt = "HumanSounding writing takeaway. " + takeaway
    return cv, {
        "kind": "takeaway", "title": title or "Writing takeaway",
        "date": date, "source_url": canonical_url(date),
        "article_url": canonical_url(date), "alt": alt,
        "evidence": "Editing guidance", "limits": FALLBACK_LIMIT,
        "takeaway": takeaway,
    }


def numeric_value(value):
    if isinstance(value, bool) or not isinstance(value, (int, float, Decimal)):
        raise Invalid("chart value is not numeric")
    try:
        n = Decimal(str(value))
    except Exception as e:
        raise Invalid("chart value is not numeric") from e
    if not n.is_finite() or n < 0 or n > Decimal("1000000000000"):
        raise Invalid("chart value is outside the supported numeric range")
    # Curated exports display rates to hundredths; keep extra precision when present,
    # but never render a label with arbitrary unreadable precision.
    if n.as_tuple().exponent < -14:
        raise Invalid("chart value too precise for readable labels")
    rendered = format(n, "f")
    if len(rendered) > 16:
        raise Invalid("chart value too precise for readable labels")
    return n, rendered


def chart_rows(group_id, rows, publish_date):
    if not ID_RE.fullmatch(group_id):
        raise Invalid("unsafe comparison identifier")
    if not 2 <= len(rows) <= 6:
        raise Invalid("requires 2 to 6 readable rows; see original comparison")
    first = rows[0]
    # Require compatible, complete metadata across every row. No mixed units/protocols.
    keys = ("study", "unit", "evidence", "method", "source", "references", "chart", "verified")
    if any(row.get(k) != first.get(k) for row in rows for k in keys):
        raise Invalid("incompatible source, method, evidence, units, or verification across rows")
    title = plain(first.get("study"), 120, "study")
    unit = plain(first.get("unit"), 100, "unit")
    evidence = first.get("evidence")
    if not isinstance(evidence, str) or evidence not in EVIDENCE_LABELS:
        raise Invalid("comparison is not reviewed measured or calculated evidence")
    method = plain(first.get("method"), 700, "method")
    source = plain(first.get("source"), 700, "source")
    refs = references(first.get("references"))
    verified = first.get("verified")
    if date_value(verified) > date_value(publish_date):
        raise Invalid("verification date is in the future")
    expected = ROOT_URL + "/models.html#" + group_id
    if first.get("chart") != expected:
        raise Invalid("comparison link does not match the curated canonical site anchor")
    entries = []
    labels = set()
    for row in rows:
        sample = plain(row.get("sample"), 80, "sample")
        condition = row.get("condition", "")
        if condition != "":
            condition = plain(condition, 70, "condition")
        if (sample, condition) in labels:
            raise Invalid("duplicate sample/condition")
        labels.add((sample, condition))
        n, display = numeric_value(row.get("value"))
        entries.append({"sample": sample, "condition": condition, "value": n, "display_value": display})
    if max(row["value"] for row in entries) == 0:
        raise Invalid("all-zero comparison has no meaningful bar scale")
    # Mixed conditions (e.g. some samples are conditionless reference rows) need an
    # explicitly curated treatment before a small share chart can show them clearly.
    if len({bool(r["condition"]) for r in entries}) > 1:
        raise Invalid("mixed conditions require the full comparison")
    return {
        "kind": "comparison", "comparison": group_id,
        "title": title, "unit": unit, "evidence": evidence,
        "verified": verified, "source_url": expected,
        "references": refs, "method": method, "source": source,
        "limits": CHART_LIMIT, "rows": entries,
    }


def draw_chart(meta):
    cv = Canvas()
    cv.text("HumanSounding", MARGIN, 52, 34, True, "green")
    cv.divider(108)
    y = 134
    y = cv.block(meta["evidence"] + "  ·  Checked " + meta["verified"], y, 28, bold=True, color="green")
    size, _, lead = fit_block(cv, meta["title"], 122, WIDTH, (48, 45, 42, 39), True)
    y = cv.block(meta["title"], y + 14, size, bold=True, leading=lead)
    y = cv.block(meta["unit"], y + 2, 30, color="muted") + 18
    rows = meta["rows"]
    # Horizontally compare a common zero baseline. Values are also printed exactly,
    # so tiny but nonzero results need not be exaggerated to become legible.
    xbar1 = 528
    xbar2 = 993
    value_x = xbar2 + 20
    value_width = RIGHT - value_x
    max_value = max(row["value"] for row in rows)
    row_h = 62
    for row in rows:
        label = row["sample"]
        if row["condition"]:
            label += " / " + row["condition"]
        fs, lines, lead = fit_block(cv, label, 48, xbar1 - MARGIN - 22, (29, 27, 25), True, 1.06)
        label_y = y + 5
        for line in lines:
            cv.text(line, MARGIN, label_y, fs, True, max_width=xbar1 - MARGIN - 22)
            label_y += lead
        bar_y = y + 14
        cv.draw.rounded_rectangle((xbar1, bar_y, xbar2, bar_y + 24), radius=5, fill=PALETTE["line"])
        span = round(float(row["value"] / max_value) * (xbar2 - xbar1))
        if span > 0:
            # A positive value smaller than one pixel is represented by the printed label only.
            color = "gold" if row["sample"].startswith("Human") else "green"
            cv.draw.rectangle((xbar1, bar_y, xbar1 + span - 1, bar_y + 24), fill=PALETTE[color])
        # Right-align numeric labels, never overlap bars.
        fs, _, _ = fit_block(cv, row["display_value"], 42, value_width, (31, 29, 27, 25), True)
        w = cv.draw.textlength(row["display_value"], font=font(fs, True))
        cv.text(row["display_value"], math.ceil(RIGHT - w), y + 10, fs, True)
        y += row_h
    # Full method and source text in every eligible chart. Omit a chart rather
    # than truncating the qualifications or shrinking the type too far.
    context = "Study: " + meta["method"] + " Source: " + meta["source"]
    y += 10
    cv.divider(y)
    y += 23
    footer_y = 1064
    max_height = footer_y - y - 26
    size, _, lead = fit_block(cv, context, max_height, WIDTH, (30, 29, 28, 27, 26), leading_factor=1.26)
    y = cv.block(context, y, size, color="muted", leading=lead)
    if y > footer_y - 16:
        raise Invalid("source and context would overlap footer")
    cv.divider(footer_y - 12)
    cv.text("Not an authorship test.", MARGIN, footer_y + 3, 28, color="muted")
    cv.text("humansounding.com/models.html#" + meta["comparison"],
            MARGIN, footer_y + 55, 28, True, "green")
    series = "; ".join(row["sample"] + (" (" + row["condition"] + ")" if row["condition"] else "") + ": " + row["display_value"] for row in rows)
    meta["alt"] = f"{meta['title']}. {meta['unit']}: {series}. {meta['evidence']}. See source for study limits."
    return cv, meta


def write_bytes_atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".social-", delete=False) as temp:
        temp.write(data)
        tmp = Path(temp.name)
    try:
        os.replace(tmp, path)
        path.chmod(0o644)
    finally:
        if tmp.exists():
            tmp.unlink()


def save_asset(out, cv, meta, base_name):
    png = cv.png()
    digest = hashlib.sha256(png).hexdigest()
    filename = (base_name + "-" + digest[:20] if meta["kind"] == "comparison" else meta["date"]) + ".png"
    path = out / filename
    if path.exists():
        if path.read_bytes() != png:
            if meta["kind"] == "comparison":
                raise Invalid("existing asset conflicts with its content-addressed name")
            # A revised weekly article can regenerate its dated card.
            write_bytes_atomic(path, png)
    else:
        write_bytes_atomic(path, png)
    return {
        **meta, "filename": filename, "path": PUBLIC_PREFIX + filename,
        "url": ROOT_URL + PUBLIC_PREFIX + filename,
        "width": SIZE, "height": SIZE, "sha256": digest,
    }


def json_default(o):
    if isinstance(o, Decimal):
        # The canonical decimal label is retained in display_value. JSON numbers
        # are used for filtering/selection and ordinary comparisons downstream.
        return int(o) if o == o.to_integral_value() else float(o)
    raise TypeError(type(o).__name__)


def generate(date, article, comparisons, out):
    date_value(date)
    if not isinstance(article, dict) or article.get("iso") != date or article.get("slug") != date:
        raise Invalid("article iso and slug must match the requested date")
    if not isinstance(comparisons, list):
        raise Invalid("curated comparison export must be a JSON list")
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    manifest = {
        "schema_version": 1, "date": date, "article": {"url": canonical_url(date), "title": None, "takeaway": None},
        "takeaway": None, "charts": [], "omitted": [], "status": "no-takeaway",
    }
    # Keep the exact article title in metadata, even when it does not fit
    # on the card. The title is never synthesized or truncated.
    try:
        plain(article.get("title"), 1000, "title")
        manifest["article"]["title"] = article["title"]
    except Invalid:
        pass
    try:
        cv, meta = take_card(date, article)
        manifest["takeaway"] = save_asset(out, cv, meta, "takeaway-" + date)
        manifest["article"]["takeaway"] = meta["takeaway"]
        manifest["status"] = "ready"
    except Invalid as err:
        manifest["omitted"].append({"kind": "takeaway", "reason": str(err)})
    groups = collections.OrderedDict()
    for row in comparisons:
        if not isinstance(row, dict) or not isinstance(row.get("comparison"), str) or not ID_RE.fullmatch(row["comparison"]):
            manifest["omitted"].append({"kind": "comparison", "reason": "malformed or unsafe comparison row"})
            continue
        groups.setdefault(row["comparison"], []).append(row)
    for group_id, rows in groups.items():
        try:
            meta = chart_rows(group_id, rows, date)
            cv, meta = draw_chart(meta)
            manifest["charts"].append(save_asset(out, cv, meta, "chart-" + group_id))
        except Invalid as err:
            manifest["omitted"].append({"kind": "comparison", "comparison": group_id, "reason": str(err)})
    payload = (json.dumps(manifest, indent=2, ensure_ascii=False, default=json_default, allow_nan=False) + "\n").encode("utf-8")
    write_bytes_atomic(out / (date + ".json"), payload)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--date", required=True)
    parser.add_argument("--article", type=Path, required=True)
    parser.add_argument("--comparisons", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        article = json.loads(args.article.read_text(encoding="utf-8"))
        comparisons = json.loads(args.comparisons.read_text(encoding="utf-8"), parse_float=Decimal)
        manifest = generate(args.date, article, comparisons, args.out)
    except (Invalid, OSError, ValueError) as e:
        parser.exit(1, "Social assets not generated: " + str(e) + "\n")
    print(f"Social assets: {len(manifest['charts'])} reviewed PNG charts, "
          f"{1 if manifest['takeaway'] else 0} weekly takeaway, "
          f"{len(manifest['omitted'])} skipped ({args.date}).")
    for item in manifest["omitted"]:
        print("  skipped", item.get("comparison", item["kind"]), ":", item["reason"])


if __name__ == "__main__":
    main()
