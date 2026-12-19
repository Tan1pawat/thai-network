"""Paths, data sources and the Thailand carrier map. One place to change them."""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
RAW = DATA / "raw"  # downloads, gitignored
REF = DATA / "ref"  # small reference files, committed
OUT = DATA / "out"  # reports and exports, gitignored
DB_PATH = DATA / "work.duckdb"
WEB_DATA = ROOT / "web" / "public" / "data"  # tnm-export output, served by the web app (gitignored)

# Thailand bounding box (plan section 3), used as a cheap first filter.
BBOX = {"lat_min": 5.6, "lat_max": 20.5, "lon_min": 97.3, "lon_max": 105.6}
# Keep points this close outside the national border (degrees, ~5 km): border towers are real.
BORDER_BUFFER_DEG = 0.05

# ---- OpenCelliD ----
OPENCELLID_FILE = RAW / "opencellid_520.csv.gz"
OPENCELLID_URL = "https://opencellid.org/ocid/downloads?token={token}&type=mcc&file=520.csv.gz"
OPENCELLID_COLUMNS = [
    "radio", "mcc", "net", "area", "cell", "unit", "lon", "lat", "range",
    "samples", "changeable", "created", "updated", "averageSignal",
]

# ---- Mozilla Location Service final export (CC0, frozen April 2024), Thailand rows only ----
# Built by streaming the Wayback copy of MLS-full-cell-export-final.csv.gz through `awk -F, 'NR==1 || $2 == 520'`
# (see research/coverage_sources.md). Same columns as OpenCelliD. Optional: skipped when missing.
MLS_FILE = RAW / "mls" / "mls_520.csv.gz"
# MLS ended in 2024, so the 3-year rule would drop most of it; towers rarely move, so keep cells seen since this date.
MLS_UPDATED_SINCE = "2020-01-01"

# MNC (OpenCelliD "net") → carrier. Includes legacy codes still present in crowd data.
# Check the M1 report: any net not listed here shows up as OTHER with its count.
MNC_CARRIER: dict[int, str] = {
    1: "AIS",    # AIS legacy GSM 900
    3: "AIS",    # AWN (AIS 3G/4G/5G)
    23: "AIS",   # Digital Phone (AIS GSM 1800, legacy)
    4: "TRUE",   # True Move H
    99: "TRUE",  # True Move (legacy)
    5: "DTAC",   # dtac TriNet
    18: "DTAC",  # dtac (legacy)
    0: "NT",     # CAT (legacy, now NT)
    2: "NT",     # CAT CDMA (legacy, now NT)
    15: "NT",    # TOT (now NT)
    47: "NT",    # CAT / my (now NT)
}

# Cleaning thresholds (tune after reading the report).
STALE_YEARS = 3          # last update older than this → stale
MAX_RANGE_M = 20_000     # estimated cell range above this → suspicious position
MIN_SAMPLES = 2          # one measurement is not enough to trust a position

# ---- Ookla open data (mobile performance, quadkey zoom 16 tiles) ----
OOKLA_YEAR = 2026
OOKLA_QUARTER = 3
OOKLA_URL = (
    "https://ookla-open-data.s3.amazonaws.com/parquet/performance/type=mobile/"
    "year={year}/quarter={q}/{year}-{month:02d}-01_performance_mobile_tiles.parquet"
)


def ookla_url(year: int = OOKLA_YEAR, quarter: int = OOKLA_QUARTER) -> str:
    return OOKLA_URL.format(year=year, q=quarter, month=(quarter - 1) * 3 + 1)


def ookla_file(year: int = OOKLA_YEAR, quarter: int = OOKLA_QUARTER) -> Path:
    return RAW / f"ookla_mobile_{year}q{quarter}_th.parquet"


# ---- Thailand border (Natural Earth, public domain) ----
NE_COUNTRIES_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
    "ne_10m_admin_0_countries.geojson"
)
BORDER_FILE = REF / "thailand_ne10m.geojson"

# H3 resolutions compared in M1.
H3_CANDIDATES = (7, 8, 9)


def opencellid_token() -> str | None:
    """Token from the environment or pipeline/.env. Never printed or logged."""
    if tok := os.environ.get("OPENCELLID_TOKEN"):
        return tok.strip()
    env = Path(__file__).resolve().parents[1] / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            key, _, val = line.partition("=")
            if key.strip() == "OPENCELLID_TOKEN" and val.strip():
                return val.strip().strip("'\"")
    return None
