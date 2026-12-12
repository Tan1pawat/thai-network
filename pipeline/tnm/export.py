"""Milestone 2: export hex_scores for the static web app.

    uv run tnm-export       # writes web/public/data/{coverage.pmtiles, cells/*.json, meta.json}

coverage.pmtiles  vector tiles, layer `coverage`, one polygon per hexagon. Zoom tiers keep tiles light:
                  z4-7 res-6 averages, z8-9 res-7 averages, z10-12 res-8 (MapLibre overzooms past 12).
cells/<res5>.json one shard per H3 res-5 parent: { "<h3>": CellData } as the web app types it.
meta.json         build info, sources, attribution.
"""

from __future__ import annotations

import gzip
import json
import shutil
import sys
from collections import defaultdict
from datetime import datetime, timezone

from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

from . import config
from .db import connect
from .score import CARRIERS, RES

SHARD_RES = 5
LAYER = "coverage"
# (min zoom, max zoom, H3 resolution drawn)
TIERS = ((4, 7, 6), (8, 9, 7), (10, 12, 8))
W = 20037508.342789244  # web-mercator half width, metres

ATTRIBUTION = (
    "Towers: OpenCelliD (CC BY-SA 4.0) · Speeds: Ookla Open Data (CC BY-NC-SA 4.0) · "
    "Scores are estimates"
)


def tier_table(con, res: int) -> str:
    """Hexagons at `res`: res 8 as scored, coarser ones averaged over their scored children."""
    cols = ", ".join(f'coalesce("{c}", 0) AS "{c}"' for c in CARRIERS)
    if res == RES:
        return f"SELECT hex AS cell, {cols}, has_ookla::INT AS ook FROM hex_scores"
    avg = ", ".join(f'round(avg(coalesce("{c}", 0)), 1) AS "{c}"' for c in CARRIERS)
    return f"""SELECT h3_cell_to_parent(hex, {res}) AS cell, {avg}, max(has_ookla::INT) AS ook
               FROM hex_scores GROUP BY 1"""


def build_tiles(con) -> list[tuple[int, bytes]]:
    tiles: list[tuple[int, bytes]] = []
    props = ", ".join(f"'{c}': \"{c}\"" for c in CARRIERS)  # struct fields for ST_AsMVT
    cols = ", ".join(f'"{c}"' for c in CARRIERS)  # quoted: TRUE is also a SQL keyword
    best = "greatest(" + ", ".join(f'"{c}"' for c in CARRIERS) + ")"
    best_name = "CASE " + " ".join(f"WHEN \"{c}\" = {best} THEN '{c}'" for c in CARRIERS) + " END"
    for zmin, zmax, res in TIERS:
        for z in range(zmin, zmax + 1):
            n = 2**z
            rows = con.execute(
                f"""
                WITH lvl AS ({tier_table(con, res)}),
                g AS (
                  SELECT *, {best} AS bestScore, CASE WHEN {best} > 0 THEN {best_name} ELSE '' END AS best,
                         ST_Transform(ST_GeomFromText(h3_cell_to_boundary_wkt(cell)), 'EPSG:4326', 'EPSG:3857') AS geom
                  FROM lvl
                ), t AS (
                  SELECT g.*, x, y FROM g,
                    generate_series(floor((ST_XMin(geom) + {W}) / {2 * W} * {n})::INT,
                                    floor((ST_XMax(geom) + {W}) / {2 * W} * {n})::INT) AS gx(x),
                    generate_series(floor(({W} - ST_YMax(geom)) / {2 * W} * {n})::INT,
                                    floor(({W} - ST_YMin(geom)) / {2 * W} * {n})::INT) AS gy(y)
                ), clipped AS (
                  SELECT x, y, {cols}, best, bestScore, ook,
                         ST_AsMVTGeom(geom, ST_Extent(ST_TileEnvelope({z}, x::INT, y::INT)), 4096, 64, true) AS geom
                  FROM t
                )
                SELECT x, y, ST_AsMVT({{'geom': geom, {props}, 'best': best, 'bestScore': bestScore, 'ook': ook}},
                                      '{LAYER}', 4096, 'geom')
                FROM clipped WHERE geom IS NOT NULL AND NOT ST_IsEmpty(geom)
                GROUP BY x, y"""
            ).fetchall()
            for x, y, mvt in rows:
                tiles.append((zxy_to_tileid(z, x, y), gzip.compress(bytes(mvt), 6)))
            print(f"  z{z:<2} res {res}: {len(rows):>5} tiles")
    tiles.sort(key=lambda t: t[0])
    return tiles


def write_pmtiles(tiles, path, bounds) -> None:
    min_lon, min_lat, max_lon, max_lat = bounds
    e7 = lambda v: int(v * 1e7)  # noqa: E731
    header = {
        "tile_type": TileType.MVT,
        "tile_compression": Compression.GZIP,
        "min_zoom": TIERS[0][0],
        "max_zoom": TIERS[-1][1],
        "min_lon_e7": e7(min_lon), "min_lat_e7": e7(min_lat),
        "max_lon_e7": e7(max_lon), "max_lat_e7": e7(max_lat),
        "center_zoom": 6, "center_lon_e7": e7((min_lon + max_lon) / 2), "center_lat_e7": e7((min_lat + max_lat) / 2),
    }
    fields = {c: "Number" for c in CARRIERS} | {"best": "String", "bestScore": "Number", "ook": "Number"}
    metadata = {
        "name": "Thailand signal coverage (estimated)",
        "attribution": ATTRIBUTION,
        "vector_layers": [{"id": LAYER, "fields": fields, "minzoom": TIERS[0][0], "maxzoom": TIERS[-1][1]}],
    }
    with open(path, "wb") as f:
        w = Writer(f)
        for tid, data in tiles:
            w.write_tile(tid, data)
        w.finalize(header, metadata)


def write_shards(con, out_dir) -> int:
    cols = ["h3", "area_dl_mbps", "area_latency_ms", "area_tests"] + [
        f"{c}{s}" for c in CARRIERS for s in ("", "_nearest_m", "_nearby", "_5g")
    ]
    sql = f"SELECT h3_h3_to_string(h3_cell_to_parent(hex, {SHARD_RES})) AS shard, " + ", ".join(
        f'"{c}"' for c in cols) + " FROM hex_scores"
    shards: dict[str, dict] = defaultdict(dict)
    for row in con.execute(sql).fetchall():
        shard, rec = row[0], dict(zip(cols, row[1:]))
        carriers = {}
        for c in CARRIERS:
            if rec[c] is not None:
                carriers[c] = {
                    "score": rec[c],
                    "nearest_tower_m": int(rec[f"{c}_nearest_m"]),
                    "towers_nearby": rec[f"{c}_nearby"],
                    "has_5g": bool(rec[f"{c}_5g"]),
                }
        shards[shard][rec["h3"]] = {
            "h3_index": rec["h3"],
            "area_avg_dl_mbps": rec["area_dl_mbps"],
            "area_avg_latency_ms": None if rec["area_latency_ms"] is None else int(rec["area_latency_ms"]),
            "area_tests": rec["area_tests"],
            "carriers": carriers,
        }
    out_dir.mkdir(parents=True, exist_ok=True)
    for shard, cells in shards.items():
        (out_dir / f"{shard}.json").write_text(json.dumps(cells, separators=(",", ":")))
    return len(shards)


def main(argv: list[str] | None = None) -> None:
    con = connect()
    if not con.execute("SELECT count(*) FROM duckdb_tables() WHERE table_name = 'hex_scores'").fetchone()[0]:
        raise SystemExit("No `hex_scores` table: run `uv run tnm-score` first.")
    out = config.WEB_DATA
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    print("tiles:")
    tiles = build_tiles(con)
    bounds = con.execute(
        "SELECT min(h3_cell_to_lng(hex)), min(h3_cell_to_lat(hex)), max(h3_cell_to_lng(hex)), max(h3_cell_to_lat(hex)) FROM hex_scores"
    ).fetchone()
    write_pmtiles(tiles, out / "coverage.pmtiles", bounds)
    n_shards = write_shards(con, out / "cells")

    counts = con.execute(
        "SELECT count(*), count(*) FILTER (best_score > 0), count(*) FILTER (best_score = 0 AND has_ookla) FROM hex_scores"
    ).fetchone()
    meta = {
        "built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "h3_resolution": RES,
        "shard_resolution": SHARD_RES,
        "hexagons": counts[0], "with_towers": counts[1], "ookla_only": counts[2],
        "sources": {
            "opencellid": config.OPENCELLID_FILE.name,
            "ookla": f"{config.OOKLA_YEAR} Q{config.OOKLA_QUARTER} mobile",
        },
        "attribution": ATTRIBUTION,
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=2))
    size = (out / "coverage.pmtiles").stat().st_size
    shard_size = sum(p.stat().st_size for p in (out / "cells").iterdir())
    print(f"wrote {out.relative_to(config.ROOT)}: coverage.pmtiles {size / 1e6:.1f} MB ({len(tiles)} tiles), "
          f"{n_shards} shards {shard_size / 1e6:.1f} MB, meta.json")


if __name__ == "__main__":
    main(sys.argv[1:])
