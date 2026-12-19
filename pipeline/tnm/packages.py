"""Check agy's package catalogue against the carrier pages it cites, keep only what the page confirms.

    uv run tnm-verify-packages

Reads research/packages.json (written by agy), fetches every source_url and keeps a package only when
the page answers 200 and shows its advertised price (and its data quota, when it has one).
Writes the kept rows to web/src/data/packages.verified.json (bundled by the app) and a report of the
rest to data/out/packages_verify.md (hand it back to agy).

The price must be printed as a price (followed by บาท / บ. / THB), and the quota and top speed must sit
near that price (within WINDOW characters), so numbers from unrelated offers on the same page do not count.
Still not proof that every field is right: a human spot-checks before release.
"""

from __future__ import annotations

import html
import json
import re
import urllib.error
import urllib.request
from datetime import date

from tnm.catalog import extract_all
from tnm.config import OUT, ROOT

SRC = ROOT / "research" / "packages.json"
DEST = ROOT / "web" / "src" / "data" / "packages.verified.json"
REPORT = OUT / "packages_verify.md"
WINDOW = 300
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36"


def fetch(url: str) -> tuple[int, str]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "th,en"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, r.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, ""
    except (urllib.error.URLError, TimeoutError) as e:
        return 0, str(e)


def page_text(raw: str) -> str:
    """Visible text plus inline data (prices often sit in JSON inside <script>), commas dropped."""
    visible = re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<(style)[^>]*>.*?</\1>", " ", raw))
    return re.sub(r"\s+", " ", html.unescape(visible)).replace(",", "")


def advertised_price(p: dict) -> str:
    """The price as the page prints it. Older rows stored price incl. VAT and kept the page price in notes."""
    if "price_advertised_thb" in p:
        v = p["price_advertised_thb"]
    else:
        m = re.search(r"Advertised (?:starting at )?([\d,.]+) THB", p.get("notes", ""))
        v = float(m.group(1).replace(",", "")) if m else p.get("price_total_thb", p["price_thb"])
    return f"{v:g}"


def has_number(text: str, n: str, unit: str = "") -> bool:
    return re.search(rf"(?<![\d.]){re.escape(n)}(?![\d])\s?{unit}(?!ps)", text, re.I) is not None


def speed_tokens(mbps: float) -> list[tuple[str, str]]:
    toks = [(f"{mbps:g}", "Mbps")]
    if mbps >= 1000:
        toks.append((f"{mbps / 1000:g}", "Gbps"))
    return toks


def check_offer(text: str, p: dict, price: str) -> list[str]:
    """Problems with this offer on the page; empty when some printed price has the quota and speed nearby."""
    spots = [m.start() for m in re.finditer(rf"(?<![\d.]){re.escape(price)}(?![\d])\s?(?:บาท|บ\.|THB)", text)]
    if not spots:
        return [f"price {price} บาท not on page"]
    best: list[str] | None = None
    for i in spots:
        near = text[max(0, i - WINDOW) : i + WINDOW]
        missing = []
        if p.get("data_gb") is not None and not has_number(near, f"{p['data_gb']:g}", "GB"):
            missing.append(f"{p['data_gb']:g} GB not near the price")
        if p.get("max_speed_mbps") is not None and not any(has_number(near, n, u) for n, u in speed_tokens(p["max_speed_mbps"])):
            missing.append(f"{p['max_speed_mbps']:g} Mbps not near the price")
        if not missing:
            return []
        if best is None or len(missing) < len(best):
            best = missing
    return best or []


def main() -> None:
    doc = json.loads(SRC.read_text())
    pages: dict[str, tuple[int, str]] = {}
    kept, failed = [], []
    for p in doc["packages"]:
        url = p["source_url"]
        if url not in pages:
            code, raw = fetch(url)
            pages[url] = (code, page_text(raw) if code == 200 else "")
        code, text = pages[url]
        price = advertised_price(p)
        problems = []
        if code != 200:
            problems.append(f"page answers {code or 'no response'}")
        else:
            problems += check_offer(text, p, price)
        (failed if problems else kept).append((p, problems))

    # Offers read straight from carrier pages (tnm/catalog.py: true.th data for True/dtac, ais.th text); they win over agy's rows.
    extracted, skipped = extract_all()
    key = lambda p: (p["carrier"], p["billing"], round(p["price_thb"]), p.get("data_gb"))
    have = {key(p) for p in extracted}
    agy_rows = [p for p, _ in kept if key(p) not in have]
    final = extracted + agy_rows
    print(f"carrier pages: {len(extracted)} offers (skipped {len(skipped)}); agy rows kept {len(agy_rows)}; total {len(final)}")

    DEST.write_text(
        json.dumps(
            {"updated": doc["updated"], "verified_at": date.today().isoformat(), "packages": final},
            ensure_ascii=False,
            indent=1,
        )
        + "\n"
    )
    OUT.mkdir(parents=True, exist_ok=True)
    lines = [
        f"# Package source check {date.today().isoformat()}",
        "",
        f"agy rows: {len(kept)} of {len(doc['packages'])} confirmed; plus {len(extracted)} read from carrier pages"
        f" → `{DEST.relative_to(ROOT)}` ({len(final)} rows).",
        "",
        "## Not confirmed by the cited page",
        "",
        "| id | problems | source_url |",
        "| --- | --- | --- |",
        *[f"| {p['id']} | {'; '.join(pr)} | {p['source_url']} |" for p, pr in failed],
        "",
    ]
    REPORT.write_text("\n".join(lines))
    by_code: dict[str, int] = {}
    for code, _ in pages.values():
        by_code[str(code)] = by_code.get(str(code), 0) + 1
    print(f"kept {len(kept)} / {len(doc['packages'])}; pages by status {by_code}")
    print(f"report: {REPORT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
