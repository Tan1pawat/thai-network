"""Offline place search for the web app, from GeoNames (CC BY 4.0).

    uv run tnm-places        # needs data/raw/geonames/TH.txt (download.geonames.org/export/dump/TH.zip)

Writes web/public/data/places.json: {"provinces": [name_th, ...], "places": [[name_th, name_en, province_index,
lat, lng, kind, extra_search_text], ...]}, loaded by the browser on first search, so queries never leave the device.
"""

from __future__ import annotations

import csv
import json
import re
import sys

from . import config

SRC = config.ROOT / "data/raw/geonames/TH.txt"
DEST = config.WEB_DATA / "places.json"
THAI = re.compile(r"[฀-๿]")

# feature code → kind shown in the app. Every sub-district (ADM3) is kept, so any spot is near a result.
KINDS = {
    "ADM1": "จังหวัด", "ADM2": "อำเภอ", "ADM3": "ตำบล",
    "PPLC": "เมือง", "PPLA": "เมือง", "PPLA2": "เมือง", "PPLA3": "เมือง",
    "ISL": "เกาะ", "BCH": "หาด", "AIRP": "สนามบิน", "UNIV": "มหาวิทยาลัย", "HSP": "โรงพยาบาล",
    "RSTN": "สถานีรถไฟ", "MALL": "ห้าง", "MKT": "ตลาด", "PRK": "อุทยาน", "MTRO": "สถานี",
}
ADMIN_PREFIX = ("จังหวัด", "อำเภอ", "ตำบล", "เขต", "แขวง", "กิ่งอำเภอ")


def thai_names(alt: str) -> list[str]:
    return [a.strip() for a in alt.split(",") if THAI.search(a)]


def display_th(names: list[str], code: str) -> str:
    if not names:
        return ""
    if code.startswith("ADM"):
        # "ตำบลบางรัก" reads clearer than "บางรัก" in a result list; strip it for provinces (kind says it)
        bare = [n for n in names if not n.startswith(ADMIN_PREFIX)]
        if code == "ADM1" and bare:
            return min(bare, key=len)
        pref = [n for n in names if n.startswith(ADMIN_PREFIX)]
        return min(pref or names, key=len)
    return min(names, key=len)


def main(argv: list[str] | None = None) -> None:
    villages = "--villages" in (sys.argv[1:] if argv is None else argv)
    rows = list(csv.reader(open(SRC, encoding="utf-8"), delimiter="\t", quoting=csv.QUOTE_NONE))
    prov_name: dict[str, str] = {}
    for r in rows:
        if r[7] == "ADM1":
            prov_name[r[10]] = display_th(thai_names(r[3]), "ADM1") or r[2]
    provinces = sorted(set(prov_name.values()))
    pidx = {p: i for i, p in enumerate(provinces)}
    out, seen = [], set()
    for r in rows:
        code = r[7]
        kind = KINDS.get(code) or ("หมู่บ้าน" if villages and code == "PPL" else None)
        if not kind:
            continue
        names = thai_names(r[3])
        th = display_th(names, code)
        en = r[2]
        if not th and not en:
            continue
        lat, lng = round(float(r[4]), 4), round(float(r[5]), 4)
        key = (th or en, round(lat, 2), round(lng, 2))
        if key in seen:
            continue
        seen.add(key)
        extra = " ".join(sorted({n for n in names if n != th} | ({r[1]} if r[1] != en else set())))[:120]
        out.append([th, en, pidx.get(prov_name.get(r[10], ""), -1), lat, lng, kind, extra])
    DEST.parent.mkdir(parents=True, exist_ok=True)
    DEST.write_text(json.dumps({"source": "GeoNames (CC BY 4.0)", "provinces": provinces, "places": out},
                               ensure_ascii=False, separators=(",", ":")))
    print(f"wrote {DEST.relative_to(config.ROOT)}: {len(out)} places, {DEST.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
