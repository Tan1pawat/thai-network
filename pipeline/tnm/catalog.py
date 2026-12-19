"""Read True / dtac offers from the structured data on true.th pages (one CMS serves both brands since the merger).

Each true.th page embeds its offers in <script id="__NEXT_DATA__"> as objects with title, price, vat_included,
duration and data_quota (HTML text such as "15Mbps 30GB (FUP 384 Kbps)"). Parsing that is far more reliable
than reading the visible page text, and every field comes from the carrier itself.

Kept: 30-day offers (sim_monthly) and 12-month offers (sim_yearly). Dropped: shorter or 3/6-month packs,
tourist, welfare-card and accessibility sims (not comparable monthly plans).
Speed: only what the text states. "5G full speed" with no number → max_speed_mbps left out (unknown).
"""

from __future__ import annotations

import html
import json
import re
import urllib.request
from datetime import date

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36"

TRUE_PAGES = [
    ("https://www.true.th/postpaid/package", "postpaid"),
    ("https://www.true.th/prepaid", "prepaid"),
]
DTAC_WORDS = ("dtac", "ดีแทค", "happy", "แฮปปี้", "เติมสุข", "คงกระพัน")
SKIP_WORDS = ("ทัวร์ริสต์", "tourist", "ธงฟ้า", "ผู้บกพร่อง")


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "th,en"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "ignore")


def text(s: str | None) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", (s or "").replace("&nbsp;", " "))).strip()


def offers_in(raw: str) -> list[dict]:
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', raw, re.S)
    if not m:
        return []
    out: list[dict] = []

    def walk(o):
        if isinstance(o, dict):
            if "price" in o and "data_quota" in o and "title" in o:
                out.append(o)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(json.loads(m.group(1)))
    return out


def clean_name(title: str) -> str:
    """'Move To True - Package | [999] 5G Super Streaming' → '5G Super Streaming 999'."""
    t = title.split("|")[-1].strip()
    t = re.sub(r"^(Package card|Postpaid - Main Package|Move To True - \w+)\s*-\s*", "", t)
    m = re.match(r"\[(\d+)\]\s*(.+)", t)
    if m:
        t = f"{m.group(2)} {m.group(1)}"
    t = re.sub(r"\s*#\d+$", "", t.replace("​", ""))
    return re.sub(r"\s+", " ", t).strip()


def duration_days(o: dict) -> int | None:
    d = text(o.get("duration")) or text(o.get("title"))
    if m := re.search(r"(\d+)\s*เดือน", d):
        return int(m.group(1)) * 30
    if m := re.search(r"(\d+)\s*วัน", d):
        return int(m.group(1))
    return None


def to_mbps(n: str, unit: str) -> float:
    return float(n) / 1000 if unit.lower().startswith("k") else float(n)


def parse_quota(q: str) -> dict:
    """Data, speed and FUP from texts like 'เน็ตความเร็ว 15Mbps ปริมาณ 30 GB (FUP 384 Kbps)'."""
    r: dict = {}
    if re.search(r"ไม่จำกัด|ไม่อั้น|unlimited", q, re.I):
        r["data_type"] = "unlimited"
    if m := re.search(r"(\d+(?:\.\d+)?)\s*GB(?!ps)", q, re.I):
        r["data_gb"] = float(m.group(1))
    if m := re.search(r"FUP\s*(\d+(?:\.\d+)?)\s*(Kbps|Mbps)", q, re.I):
        r["throttle_mbps"] = to_mbps(m.group(1), m.group(2))
    elif m := re.search(r"(?:ต่อเนื่อง|ใช้ต่อ)\S{0,4}\s*(?:ที่?\s*)?(?:ความเร็ว(?:สูงสุด)?\s*)?(\d+(?:\.\d+)?)\s*(Kbps|Mbps)", q, re.I):
        r["throttle_mbps"] = to_mbps(m.group(1), m.group(2))
    # top speed: the first Mbps figure that is not the throttle
    for m in re.finditer(r"(\d+(?:\.\d+)?)\s*(Mbps|Gbps)", q, re.I):
        v = float(m.group(1)) * (1000 if m.group(2).lower() == "gbps" else 1)
        if v != r.get("throttle_mbps"):
            r["max_speed_mbps"] = v
            break
    if "data_type" not in r:
        # a quota with a FUP speed afterwards keeps going: treat as unlimited-with-FUP
        r["data_type"] = "unlimited" if "throttle_mbps" in r and r["throttle_mbps"] > 0 else "capped"
    if r["data_type"] == "capped" and "data_gb" not in r:
        return {}
    return r


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")


def extract_true_dtac(today: str | None = None) -> tuple[list[dict], list[str]]:
    today = today or date.today().isoformat()
    rows: dict[tuple, dict] = {}
    skipped: list[str] = []
    for url, billing in TRUE_PAGES:
        for o in offers_in(fetch(url)):
            title = text(o["title"])
            quota = text(o.get("data_quota"))
            low = title.lower()
            if any(w in low for w in SKIP_WORDS):
                skipped.append(f"{title}: special-purpose sim")
                continue
            days = duration_days(o) if billing == "prepaid" else 30
            if days not in (30, 360, 365):
                skipped.append(f"{title}: {days} days")
                continue
            # the detail popup says more ("15 Mbps (100 GB) ใช้ต่อเนื่อง 128 Kbps ต่อเดือน"): prefer it when it parses
            modal = text((o.get("modal") or {}).get("internet"))
            q = parse_quota(modal) or parse_quota(quota)
            if not q:
                skipped.append(f"{title}: no data quota in '{quota}'")
                continue
            per_month = "ต่อเดือน" in modal or "/เดือน" in modal
            carrier = "DTAC" if any(w in low for w in DTAC_WORDS) else "TRUE"
            name = clean_name(title)
            price = float(o["price"])
            row = {
                # Thai names slug to nothing useful: id from what the offer is instead
                "id": f"{carrier.lower()}_{billing}_{'12m' if days >= 360 else '30d'}_{int(price)}_"
                + (f"{q['data_gb']:g}gb" if "data_gb" in q else "unlimited"),
                "carrier": carrier,
                "name": name,
                "category": "sim_yearly" if days >= 360 else "sim_monthly",
                "billing": billing,
                "price_thb": round(price / 12, 2) if days >= 360 else price,
                "vat_included": o.get("vat_included") is not False,
                **({"price_total_thb": price} if days >= 360 else {}),
                **q,
                "has_5g": "5g" in (title + quota).lower() or None,
                "tags": [],
                "source_url": url,
                "checked_at": today,
                "notes": f"From true.th page data: {quota}" + (f" | popup: {modal}" if modal else "")
                + (" | UNVERIFIED whether the GB quota is per month or for the whole year."
                   if days >= 360 and not per_month else ""),
            }
            row = {k: v for k, v in row.items() if v is not None}
            key = (carrier, name, price, billing)
            rows.setdefault(key, row)
    # ids must be unique even when two offers share a name and price on different cards
    seen: dict[str, int] = {}
    for r in rows.values():
        n = seen.get(r["id"], 0)
        seen[r["id"]] = n + 1
        if n:
            r["id"] += f"_{n + 1}"
    return list(rows.values()), skipped


AIS_PAGES = ["https://www.ais.th/consumers/package/exclusive-plan/5g-max-experience"]
# "5G Max Play 599 บาท ต่อเดือน เน็ต 5G เต็มสปีด 50 GB + 20GB ..." in the visible page text
AIS_OFFER = re.compile(r"(5G [A-Za-z][A-Za-z +]{1,40}?) ([\d,]+) บาท ต่อเดือน (.{0,160})")


def page_text(raw: str) -> str:
    t = re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", raw))
    return re.sub(r"\s+", " ", html.unescape(t)).replace("\u200b", "")


def extract_ais(today: str | None = None) -> tuple[list[dict], list[str]]:
    """AIS postpaid offers from the 5G Max page text. AIS prints these prices excl. VAT (ไม่รวมภาษีมูลค่าเพิ่ม)."""
    today = today or date.today().isoformat()
    rows: dict[tuple, dict] = {}
    skipped: list[str] = []
    for url in AIS_PAGES:
        t = page_text(fetch(url))
        if "ไม่รวมภาษีมูลค่าเพิ่ม" not in t:
            raise RuntimeError(f"{url}: VAT wording changed, check the page before trusting prices")
        for m in AIS_OFFER.finditer(t):
            name, price, rest = m.group(1).strip(), float(m.group(2).replace(",", "")), m.group(3)
            if "พิเศษสำหรับลูกค้าที่สมัคร" in rest:
                skipped.append(f"{name} {price:g}: add-on for other plans only")
                continue
            r: dict = {}
            if "ไม่จำกัด" in rest.split("โทร")[0]:
                r["data_type"] = "unlimited"
            elif g := re.search(r"เต็มสปีด (\d+(?:\.\d+)?) GB", rest):
                r["data_gb"] = float(g.group(1))
                f = re.search(r"ต่อเนื่อง\S{0,4}\s*(?:ความเร็ว(?:สูงสุด)?\s*)?(\d+(?:\.\d+)?)\s*(Kbps|Mbps)", rest)
                if f:
                    r["throttle_mbps"] = to_mbps(f.group(1), f.group(2))
                r["data_type"] = "unlimited" if f else "capped"
            else:
                skipped.append(f"{name} {price:g}: no data quota")
                continue
            if sp := re.search(r"ความเร็วสูงสุด (\d+(?:\.\d+)?)\s*(Gbps|Mbps)", rest):
                v = float(sp.group(1)) * (1000 if sp.group(2) == "Gbps" else 1)
                if v != r.get("throttle_mbps"):
                    r["max_speed_mbps"] = v
            bonus = re.search(r"\+ ?(\d+) ?GB", rest)
            full = f"AIS {name} {price:g}"
            rows.setdefault(
                (full,),
                {
                    "id": f"ais_{slug(name)}_{int(price)}",
                    "carrier": "AIS",
                    "name": full,
                    "category": "sim_monthly",
                    "billing": "postpaid",
                    "price_thb": price,
                    "vat_included": False,
                    **r,
                    "has_5g": True,
                    "tags": [],
                    "source_url": url,
                    "checked_at": today,
                    "notes": "From ais.th page text: " + rest[:120]
                    + (f" | bonus +{bonus.group(1)} GB needs a USSD claim, not counted" if bonus else ""),
                },
            )
    return list(rows.values()), skipped


def cells(raw: str) -> str:
    """Visible text with ' | ' between elements, so card fields stay apart: 'Name | 399 | บาท | ...'."""
    t = re.sub(r"<[^>]+>", " | ", re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", raw))
    t = re.sub(r"\s+", " ", html.unescape(t)).replace("\u200b", "")
    return re.sub(r"(\s*\|\s*)+", " | ", t)


def offer_row(carrier: str, billing: str, name: str, price: float, vat_included: bool, desc: str, url: str, today: str,
              days: int = 30) -> dict | None:
    q = parse_quota(desc)
    if not q:
        return None
    yearly = days >= 360
    return {
        "id": f"{carrier.lower()}_{billing}_{'12m' if yearly else '30d'}_{price:g}_"
        + (f"{q['data_gb']:g}gb" if "data_gb" in q else f"{q.get('max_speed_mbps', 0):g}mbps").replace(".", "p"),
        "carrier": carrier,
        "name": name,
        "category": "sim_yearly" if yearly else "sim_monthly",
        "billing": billing,
        "price_thb": round(price / 12, 2) if yearly else price,
        "vat_included": vat_included,
        **({"price_total_thb": price} if yearly else {}),
        **q,
        "tags": [],
        "source_url": url,
        "checked_at": today,
        "notes": f"From page text: {desc[:160]}",
    }


AIS_ADDONS = "https://www.ais.th/consumers/package/addon/internet"
# '... description | ราคารวมภาษีฯ เป็น 374.50 บาท | 350 | บาท | 30 | วัน |'
AIS_ADDON = re.compile(r"\| ([\d,.]+) \| บาท \| (\d+) \| วัน \|")


AIS_ADDON_SKIP = ("ผู้บกพร่อง", "บัตรสวัสดิการ", "ผู้สูงอายุ", "เน็ตกิฟต์", "WiFi ไม่จำกัด", "ส่วนเกินคิดตามแพ็กเกจหลัก")
NOISE = re.compile(r"^(-->|สมัคร.*|\*[^ ]*#|\d+ วัน|แบบ.*|เงื่อนไข.*)$")


def extract_ais_addons(today: str) -> tuple[list[dict], list[str]]:
    """AIS 30-day internet add-ons (what prepaid users buy each month). Top-ups on a main plan, gifts and
    welfare/accessibility packs are skipped."""
    t = cells(fetch(AIS_ADDONS))
    rows, skipped, last = [], [], 0
    for m in AIS_ADDON.finditer(t):
        seg, last = t[last : m.start()], m.end()
        price, days = float(m.group(1).replace(",", "")), int(m.group(2))
        if days != 30:
            continue
        # the card starts after the previous card's USSD code
        seg = re.split(r"\*777\*[^ |]*#", seg)[-1]
        if any(w in seg for w in AIS_ADDON_SKIP):
            skipped.append(f"AIS add-on {price:g}: special or top-up pack")
            continue
        parts = [x.strip() for x in seg.split(" | ") if x.strip() and not NOISE.match(x.strip())]
        if not parts:
            continue
        # the card title is the first part that names the offer; anything before it is the previous card's fine print
        k = next((i for i, x in enumerate(parts) if re.match(r"^(เติมเน็ต|เน็ต)", x)), 0)
        parts = parts[k:]
        name = parts[0] + (f" {parts[1]}" if len(parts) > 1 and re.match(r"^เร็ว \S+$", parts[1]) else "")
        body = " | ".join(parts)
        vat = not re.search(r"ราคารวมภาษี\S* เป็น", body)
        desc = re.sub(r"(\d+)\s*kbps", lambda k: f"{int(k.group(1)) / 1000:g} Mbps", body, flags=re.I)
        if "ไม่จำกัด" in desc and not re.search(r"\d+\s*GB(?!ps)", desc, re.I):
            desc = "ไม่จำกัด " + desc
        r = offer_row("AIS", "prepaid", f"AIS {name} {price:g}", price, vat, desc, AIS_ADDONS, today)
        if not r:
            skipped.append(f"AIS add-on {price:g}: no quota in '{body[:80]}'")
            continue
        extra = re.search(r"จำนวน (\d+)\s*GB", body)
        if extra and "data_gb" in r:  # '5GB at 1Gbps + 45GB at 15Mbps'
            r["data_gb"] += float(extra.group(1))
            r["notes"] += f" | data_gb = first quota + {extra.group(1)} GB at lower speed"
        if d := re.search(r"วันละ (\d+)\s*GB", body):
            r["notes"] += f" | daily cap {d.group(1)} GB"
        rows.append(r)
    return rows, skipped


TRUE_ADDONS = "https://package.true.th/th/package/UaC4F?brand=True"
# 'เน็ตเต็มสปีด 100GB 30 วัน | 100 | GB | 30 | วัน | 399 | บาท | ไม่รวมภาษี'
TRUE_ADDON = re.compile(r"\| (\d+) \| วัน \| ([\d,.]+) \| บาท \| (ไม่รวมภาษี|รวมภาษี)")


def extract_true_addons(today: str) -> tuple[list[dict], list[str]]:
    t = cells(fetch(TRUE_ADDONS))
    rows, skipped, last = [], [], 0
    for m in TRUE_ADDON.finditer(t):
        seg, last = t[last : m.start()].split("ซื้อเลย |")[-1], m.end()
        days, price = int(m.group(1)), float(m.group(2).replace(",", ""))
        if days != 30:
            continue
        name = seg.strip(" |").split(" | ")[0]
        desc = name if re.search(r"GB|ไม่อั้น|Unlimited", name, re.I) else seg
        r = offer_row("TRUE", "prepaid", f"True {name}", price, m.group(3) == "รวมภาษี", desc, TRUE_ADDONS, today)
        (rows.append(r) if r else skipped.append(f"True add-on {price:g}: no quota in '{seg[:80]}'"))
    return rows, skipped


DTAC_POSTPAID = "https://www.dtac.co.th/postpaid/products/package.html"
# '| 5G Super Max | 399 | บาท | (ไม่รวม VAT) | 20 GB | เน็ต 4G/5G |'
DTAC_PLAN = re.compile(r"\| ([^|]{3,40}) \| ([\d,]+) \| บาท \| \((ไม่รวม|รวม) VAT\) \| ([^|]+) \| เน็ต")


def extract_dtac_postpaid(today: str) -> tuple[list[dict], list[str]]:
    t = cells(fetch(DTAC_POSTPAID))
    rows, skipped = [], []
    for m in DTAC_PLAN.finditer(t):
        name, price, quota = m.group(1).strip(), float(m.group(2).replace(",", "")), m.group(4).strip()
        r = offer_row("DTAC", "postpaid", f"dtac {name} {price:g}", price, m.group(3) == "รวม", quota, DTAC_POSTPAID, today)
        (rows.append(r) if r else skipped.append(f"dtac {name} {price:g}: no quota '{quota}'"))
    return rows, skipped


FINN = "https://finnmobile.io/th/"
# '| FINN EXTREME | 359.- | / เดือน | เน็ต Max Speed | 60 | GB | ... | เน็ตไม่อั้น ความเร็ว | 20 | Mbps | สลับใช้ได้ไม่จำกัด'
FINN_PLAN = re.compile(r"\| (FINN [A-Z]+) \| ([\d,]+)\.- \| / เดือน \| เน็ต Max Speed \| (ไม่จำกัด|(\d+) \| GB)(.{0,200}?)\| ซื้อซิม")


def extract_finn(today: str) -> tuple[list[dict], list[str]]:
    """FINN MOBILE: True's digital no-contract brand (True network). The site does not say whether prices include VAT,
    so rows are marked as excluding it: the app then counts +7%, the safe side."""
    t = cells(fetch(FINN))
    rows, skipped = [], []
    for m in FINN_PLAN.finditer(t):
        name, price, gb, rest = m.group(1), float(m.group(2).replace(",", "")), m.group(4), m.group(5)
        toggle = re.search(r"เน็ตไม่อั้น ความเร็ว \| (\d+) \| Mbps", rest)
        row = {
            "id": f"true_postpaid_finn_{name.split()[1].lower()}_{price:g}",
            "carrier": "TRUE",
            "name": f"FINN MOBILE {name.split()[1].title()}",
            "category": "sim_monthly",
            "billing": "postpaid",
            "price_thb": price,
            "vat_included": False,
            "data_type": "unlimited" if (gb is None or toggle) else "capped",
            **({"data_gb": float(gb)} if gb else {}),
            **({"throttle_mbps": float(toggle.group(1))} if gb and toggle else {}),
            "tags": [],
            "source_url": FINN,
            "checked_at": today,
            "notes": (f"From page text: {m.group(0)[:200]} | FINN brand on the True network, no contract. "
                      + (f"Max-speed quota {gb} GB; the user can switch to unlimited at {toggle.group(1)} Mbps any time "
                         "(stored as throttle_mbps). " if gb and toggle else "")
                      + "VAT not stated on the site: treated as excluded (+7%) to be safe."),
        }
        rows.append(row)
    if not rows:
        skipped.append("finn: no plans matched (page changed?)")
    return rows, skipped


GOMO = "https://www.ais.th/consumers/package/exclusive-plan/gomo"
# '| 2,799 บาท | ต่อปี | เน็ต 5G เต็มสปีด | 100GB/เดือน | (ที่ความเร็วสูงสุด 10 Mbps) | ...'
GOMO_PLAN = re.compile(r"\| ([\d,]+) บาท \| (ต่อปี|ต่อเดือน) \|(.{0,330}?)(?=\| [\d,]+ บาท \| ต่อ|-->)")


def extract_gomo(today: str) -> tuple[list[dict], list[str]]:
    """GOMO: AIS's online-only brand (AIS network), listed under AIS postpaid. No VAT wording on the page:
    rows are marked as excluding VAT (+7% in the app, the safe side)."""
    t = cells(fetch(GOMO))
    rows, skipped = [], []
    for m in GOMO_PLAN.finditer(t):
        price, per, d = float(m.group(1).replace(",", "")), m.group(2), m.group(3)
        yearly = per == "ต่อปี"
        total = re.search(r"เน็ตรวม \| (\d+)GB", d)
        monthly = re.search(r"(\d+)GB/เดือน", d)
        cap = re.search(r"ความเร็วสูงสุด (\d+) ?Mbps\)", d)
        if yearly and not monthly:
            skipped.append(f"gomo {price:g}/ปี: quota not stated per month ({d[:60].strip()})")
            continue
        gb = float((monthly or total or re.search(r"(\d+)GB", d)).group(1))
        after = re.search(r"จากนั้นเล่นต่อเนื่องที่ความเร็วสูงสุด (\d+) ?Mbps", d)
        row = {
            "id": f"ais_{'prepaid_12m' if yearly else 'postpaid_30d'}_gomo_{price:g}_{gb:g}gb",
            "carrier": "AIS",
            "name": f"GOMO {'ซิมรายปี ' if yearly else ''}{price:,.0f} บาท/{'ปี' if yearly else 'เดือน'}",
            "category": "sim_yearly" if yearly else "sim_monthly",
            "billing": "prepaid" if yearly else "postpaid",
            "price_thb": round(price / 12, 2) if yearly else price,
            "vat_included": False,
            **({"price_total_thb": price} if yearly else {}),
            "data_type": "capped",
            "data_gb": gb,
            **({"max_speed_mbps": float(cap.group(1))} if cap and not after else {}),
            "tags": [],
            "source_url": GOMO,
            "checked_at": today,
            "notes": (f"From page text: {d[:200].strip()} | GOMO brand on the AIS network. "
                      + (f"{gb:g} GB in total: part at full 5G speed, the rest at {after.group(1)} Mbps. " if after else "")
                      + "VAT not stated on the page: treated as excluded (+7%) to be safe."),
        }
        rows.append(row)
    if not rows:
        skipped.append("gomo: no plans matched (page changed?)")
    return rows, skipped


def extract_all() -> tuple[list[dict], list[str]]:
    today = date.today().isoformat()
    rows: list[dict] = []
    skipped: list[str] = []
    for fn in (extract_true_dtac, extract_ais, extract_ais_addons, extract_true_addons, extract_dtac_postpaid, extract_finn, extract_gomo):
        try:
            r, sk = fn(today)
        except Exception as e:  # one carrier page changing must not drop the others
            skipped.append(f"{fn.__name__} FAILED: {e}")
            continue
        rows += r
        skipped += sk
    # one row per (carrier, billing, price, quota, speed); ids unique
    seen_keys, out, ids = set(), [], {}
    for r in rows:
        k = (r["carrier"], r["billing"], r["category"], r["price_thb"], r.get("data_gb"), r.get("max_speed_mbps"))
        if k in seen_keys:
            continue
        seen_keys.add(k)
        n = ids.get(r["id"], 0)
        ids[r["id"]] = n + 1
        if n:
            r["id"] += f"_{n + 1}"
        out.append(r)
    return out, skipped


def main() -> None:
    rows, skipped = extract_all()
    for r in rows:
        print(r["carrier"], r["billing"], r["category"], r["price_thb"], r.get("data_gb"), r.get("max_speed_mbps"), r.get("throttle_mbps"), r["data_type"], "|", r["name"])
    print(f"{len(rows)} offers; skipped {len(skipped)}")
    for s in skipped:
        print("  skip", s)


if __name__ == "__main__":
    main()
