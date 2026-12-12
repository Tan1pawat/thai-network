"""Milestone 1: fetch raw data.

    uv run tnm-download                 # everything that is missing
    uv run tnm-download ookla border    # only some sources
    uv run tnm-download opencellid --force

Files already on disk are skipped: OpenCelliD allows only 2 downloads a day per token.
"""

from __future__ import annotations

import argparse
import shutil
import sys
import urllib.error
import urllib.request

from . import config
from .db import connect

UA = {"User-Agent": "tnm-pipeline/0.1"}


def _fetch(url: str, dest, *, secret: str | None = None) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    shown = url.replace(secret, "***") if secret else url
    print(f"  GET {shown}")
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(tmp, "wb") as f:
            shutil.copyfileobj(r, f, length=1 << 20)
    except urllib.error.HTTPError as e:
        tmp.unlink(missing_ok=True)
        raise SystemExit(f"  failed: HTTP {e.code} for {shown}") from None
    tmp.replace(dest)


def border(force: bool = False) -> None:
    """Thailand polygon from Natural Earth 1:10m."""
    if config.BORDER_FILE.exists() and not force:
        print(f"border: have {config.BORDER_FILE.relative_to(config.ROOT)}")
        return
    world = config.RAW / "ne_10m_admin_0_countries.geojson"
    if not world.exists() or force:
        _fetch(config.NE_COUNTRIES_URL, world)
    config.REF.mkdir(parents=True, exist_ok=True)
    con = connect()
    con.execute(
        f"""COPY (SELECT ADM0_A3 AS iso3, NAME AS name, geom FROM ST_Read('{world}') WHERE ADM0_A3 = 'THA')
            TO '{config.BORDER_FILE}' WITH (FORMAT GDAL, DRIVER 'GeoJSON')"""
    )
    print(f"border: wrote {config.BORDER_FILE.relative_to(config.ROOT)}")


def ookla(force: bool = False) -> None:
    """Mobile tiles inside the Thailand bbox, read straight from S3 (no full 190 MB copy kept)."""
    dest = config.ookla_file()
    if dest.exists() and not force:
        print(f"ookla: have {dest.relative_to(config.ROOT)}")
        return
    url = config.ookla_url()
    b = config.BBOX
    print(f"ookla: {config.OOKLA_YEAR} Q{config.OOKLA_QUARTER}, filtering to the Thailand bbox")
    config.RAW.mkdir(parents=True, exist_ok=True)
    con = connect()
    con.execute(
        f"""COPY (
              SELECT quadkey, tile_x AS lon, tile_y AS lat, avg_d_kbps, avg_u_kbps, avg_lat_ms, tests, devices
              FROM read_parquet('{url}')
              WHERE tile_y BETWEEN {b['lat_min']} AND {b['lat_max']}
                AND tile_x BETWEEN {b['lon_min']} AND {b['lon_max']}
            ) TO '{dest}' (FORMAT parquet, COMPRESSION zstd)"""
    )
    n = con.execute(f"SELECT count(*) FROM '{dest}'").fetchone()[0]
    print(f"ookla: wrote {n:,} tiles to {dest.relative_to(config.ROOT)}")


def opencellid(force: bool = False) -> None:
    dest = config.OPENCELLID_FILE
    if dest.exists() and not force:
        print(f"opencellid: have {dest.relative_to(config.ROOT)}")
        return
    token = config.opencellid_token()
    if not token:
        print(
            "opencellid: SKIPPED, no token. Create a free account at https://opencellid.org,\n"
            "  then put OPENCELLID_TOKEN=... in pipeline/.env (see .env.example) and run again."
        )
        return
    print("opencellid: downloading 520.csv.gz (counts against the 2/day limit)")
    config.RAW.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".check")
    _fetch(config.OPENCELLID_URL.format(token=token), tmp, secret=token)
    head = tmp.read_bytes()[:2]
    if head != b"\x1f\x8b":  # not gzip: the server answers errors (bad token, limit) as text
        msg = tmp.read_text(errors="replace")[:300].replace(token, "***")
        tmp.unlink()
        raise SystemExit(f"opencellid: server did not send a gzip file: {msg!r}")
    tmp.replace(dest)
    print(f"opencellid: wrote {dest.relative_to(config.ROOT)} ({dest.stat().st_size / 1e6:.1f} MB)")


SOURCES = {"border": border, "ookla": ookla, "opencellid": opencellid}


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("sources", nargs="*", help=f"any of {', '.join(SOURCES)} (default: all)")
    p.add_argument("--force", action="store_true", help="download again even if the file exists")
    a = p.parse_args(argv)
    if bad := [s for s in a.sources if s not in SOURCES]:
        p.error(f"unknown source: {', '.join(bad)}")
    for name in a.sources or SOURCES:
        SOURCES[name](force=a.force)


if __name__ == "__main__":
    main(sys.argv[1:])
