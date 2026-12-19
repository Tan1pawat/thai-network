"""Milestone 1: load, clean and explore the raw data, then compare H3 resolutions.

    uv run tnm-explore                       # uses data/raw/*, writes data/out/m1_report.md
    uv run tnm-explore --opencellid FILE     # use another OpenCelliD csv(.gz)

Builds tables in data/work.duckdb that Milestone 2 reads:
  border, ookla (tiles in Thailand + h3), cells (all rows + quality flags + keep), sites.
"""

from __future__ import annotations

import argparse
import gzip
import sys
from datetime import date
from pathlib import Path

import duckdb

from . import config
from .db import connect

# A "site" groups cells of one carrier that sit in the same H3 res-11 cell (~25 m edge):
# OpenCelliD rows are cells/sectors, several per physical tower.
SITE_RES = 11
SITE_MERGE_RES = 9
# Signal reach used to size the output grid (same as the web mock's MAX_RANGE_M).
REACH_M = 6000
# Zoom-16 web-mercator tile at Thailand's mid latitude (~13.5°): 40075 km × cos(lat) / 2^16 per side.
OOKLA_TILE_KM2 = (40075 * 0.9724 / 65536) ** 2


# ---------------------------------------------------------------- helpers


def md_table(con: duckdb.DuckDBPyConnection, sql: str) -> str:
    cur = con.execute(sql)
    cols = [d[0] for d in cur.description]
    rows = cur.fetchall()

    def fmt(v):
        if v is None:
            return ""
        if isinstance(v, float):
            return f"{v:,.1f}" if abs(v) >= 10 else f"{v:,.2f}"
        if isinstance(v, int):
            return f"{v:,}"
        return str(v)

    out = ["| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
    out += ["| " + " | ".join(fmt(v) for v in r) + " |" for r in rows]
    return "\n".join(out)


def scalar(con, sql):
    return con.execute(sql).fetchone()[0]


def has_header(path: Path) -> bool:
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", errors="replace") as f:
        return f.readline().lower().startswith("radio")


# ---------------------------------------------------------------- build


def build_border(con):
    if not config.BORDER_FILE.exists():
        raise SystemExit("No border file: run `uv run tnm-download border` first.")
    con.execute(
        f"""CREATE OR REPLACE TABLE border AS
            SELECT geom, ST_Buffer(geom, {config.BORDER_BUFFER_DEG}) AS geom_buf
            FROM ST_Read('{config.BORDER_FILE}')"""
    )


def build_ookla(con) -> bool:
    f = config.ookla_file()
    if not f.exists():
        print("ookla: no file, skipped (run `uv run tnm-download ookla`)")
        return False
    con.execute(
        f"""CREATE OR REPLACE TABLE ookla AS
            SELECT o.*,
                   h3_latlng_to_cell(o.lat, o.lon, 7) AS h3_7,
                   h3_latlng_to_cell(o.lat, o.lon, 8) AS h3_8,
                   h3_latlng_to_cell(o.lat, o.lon, 9) AS h3_9
            FROM read_parquet('{f}') o, border b
            WHERE ST_Contains(b.geom_buf, ST_Point(o.lon, o.lat))"""
    )
    return True


def build_cells(con, path: Path) -> bool:
    if not path.exists():
        print("opencellid: no file, skipped (needs a token: see pipeline/README.md)")
        return False
    cols = ", ".join(f"'{c}': '{t}'" for c, t in zip(config.OPENCELLID_COLUMNS, [
        "VARCHAR", "INTEGER", "INTEGER", "BIGINT", "BIGINT", "INTEGER", "DOUBLE", "DOUBLE", "INTEGER",
        "INTEGER", "INTEGER", "BIGINT", "BIGINT", "INTEGER",
    ]))
    mnc = ", ".join(f"({k}, '{v}')" for k, v in config.MNC_CARRIER.items())
    b = config.BBOX
    stale_before = date.today().replace(year=date.today().year - config.STALE_YEARS)
    con.execute(f"CREATE OR REPLACE TABLE mnc_map AS SELECT * FROM (VALUES {mnc}) t(net, carrier)")
    # MLS adds the cells OpenCelliD does not have (same cell id = same cell: OpenCelliD wins, it is newer)
    mls = config.MLS_FILE
    mls_union = (
        f"""UNION ALL
              SELECT m.*, 'mls' AS src
              FROM read_csv('{mls}', header = {str(has_header(mls)).lower()}, columns = {{{cols}}}) m
              ANTI JOIN ocid o USING (radio, net, area, cell)
              WHERE m.mcc = 520"""
        if mls.exists() else ""
    )
    print(f"cells: OpenCelliD{' + MLS' if mls_union else ''}")
    con.execute(
        f"""CREATE OR REPLACE TABLE cells AS
            WITH ocid AS (
              SELECT *, 'ocid' AS src FROM read_csv('{path}', header = {str(has_header(path)).lower()}, columns = {{{cols}}})
              WHERE mcc = 520
            ), raw AS (
              SELECT * FROM ocid
              {mls_union}
            ), flagged AS (
              SELECT r.*,
                     coalesce(m.carrier, 'OTHER') AS carrier,
                     to_timestamp(r.updated)::DATE AS updated_on,
                     r.lat BETWEEN {b['lat_min']} AND {b['lat_max']} AND r.lon BETWEEN {b['lon_min']} AND {b['lon_max']} AS in_bbox
              FROM raw r LEFT JOIN mnc_map m USING (net)
            )
            SELECT f.*,
                   in_bbox AND ST_Contains(b.geom_buf, ST_Point(f.lon, f.lat)) AS in_th,
                   CASE WHEN src = 'mls'
                        -- NT's 850/2100/2300 MHz licences ended Aug 2025: pre-2024 NT cells may be gone
                        THEN updated_on < DATE '{config.MLS_UPDATED_SINCE}' OR carrier = 'NT'
                        ELSE updated_on < DATE '{stale_before}' END AS stale,
                   samples < {config.MIN_SAMPLES} AS few_samples,
                   range > {config.MAX_RANGE_M} AS bad_range,
                   h3_latlng_to_cell(f.lat, f.lon, {SITE_RES}) AS h3_site
            FROM flagged f, border b"""
    )
    con.execute(
        """ALTER TABLE cells ADD COLUMN keep BOOLEAN;
           UPDATE cells SET keep = carrier <> 'OTHER' AND in_th AND NOT stale AND NOT few_samples AND NOT bad_range"""
    )
    # Site = one base station. LTE: the eNodeB id (ECI // 256) is shared by all sectors of a tower;
    # OpenCelliD places each sector where its users were (often 200-600 m off), so averaging the
    # sectors also pulls the point back towards the tower. Other radios: same H3 res-11 cell.
    con.execute(
        f"""CREATE OR REPLACE TABLE sites AS
           WITH units AS (  -- LTE: one unit per eNodeB (sectors averaged); other radios: one unit per cell
             SELECT carrier,
                    CASE WHEN radio = 'LTE' THEN printf('%d:enb:%d', net, cell // 256)
                         ELSE printf('%d:%s:%d:%d', net, radio, area, cell) END AS unit_key,
                    avg(lat) AS lat, avg(lon) AS lon, count(*) AS n_cells, list(radio) AS radios,
                    max(updated_on) AS updated_on, sum(samples) AS samples
             FROM cells WHERE keep GROUP BY ALL
           )
           -- one physical site per carrier per H3 res-{SITE_MERGE_RES} cell (~350 m): 2G/3G/4G of one mast, and
           -- crowd positions scattered by a few hundred metres, would otherwise count as several towers
           SELECT carrier, printf('%s:%d', carrier, h3_latlng_to_cell(lat, lon, {SITE_MERGE_RES})) AS site_key,
                  avg(lat) AS lat, avg(lon) AS lon,
                  h3_latlng_to_cell(avg(lat), avg(lon), {SITE_RES}) AS h3_site,
                  sum(n_cells) AS n_cells,
                  list_sort(list_distinct(flatten(list(radios)))) AS radios,
                  max(updated_on) AS updated_on,
                  sum(samples) AS samples
           FROM units
           GROUP BY carrier, site_key"""
    )
    return True


# ---------------------------------------------------------------- report


def report(con, have_cells: bool, have_ookla: bool, cells_path: Path) -> str:
    md = [
        "# Milestone 1 report: data acquisition & exploration",
        f"Generated {date.today().isoformat()} by `uv run tnm-explore`.",
        "",
    ]

    # --- OpenCelliD
    md.append("## 1. OpenCelliD (towers by carrier)")
    if not have_cells:
        md.append("_Not loaded yet: needs an OpenCelliD token (see `pipeline/README.md`)._\n")
    else:
        md += [
            f"File: `{cells_path.name}` · rows with MCC 520: **{scalar(con, 'SELECT count(*) FROM cells'):,}**",
            "",
            "### 1.1 Rows by MNC",
            "Any `OTHER` row is an MNC missing from `MNC_CARRIER` in `tnm/config.py`.",
            "",
            md_table(con, """
                SELECT net AS mnc, carrier, count(*) AS cells,
                       round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS pct,
                       count(*) FILTER (radio = 'LTE') AS lte, count(*) FILTER (radio = 'NR') AS nr,
                       max(updated_on) AS last_update
                FROM cells GROUP BY ALL ORDER BY cells DESC"""),
            "",
            "### 1.2 Cleaning funnel",
            md_table(con, """
                SELECT step, rows FROM (
                  SELECT 1 o, 'MCC 520' step, count(*) rows FROM cells
                  UNION ALL SELECT 2, 'known carrier', count(*) FILTER (carrier <> 'OTHER') FROM cells
                  UNION ALL SELECT 3, '+ inside Thailand (5 km buffer)', count(*) FILTER (carrier <> 'OTHER' AND in_th) FROM cells
                  UNION ALL SELECT 4, '+ updated within ' || """ + str(config.STALE_YEARS) + """ || ' years', count(*) FILTER (carrier <> 'OTHER' AND in_th AND NOT stale) FROM cells
                  UNION ALL SELECT 5, '+ samples >= """ + str(config.MIN_SAMPLES) + """', count(*) FILTER (carrier <> 'OTHER' AND in_th AND NOT stale AND NOT few_samples) FROM cells
                  UNION ALL SELECT 6, '+ range <= """ + f"{config.MAX_RANGE_M:,}" + """ m (kept)', count(*) FILTER (keep) FROM cells
                ) ORDER BY o"""),
            "",
            "Source `mls` (Mozilla Location Service, CC0, frozen 2024) keeps cells updated since "
            f"{config.MLS_UPDATED_SINCE} and never NT; `ocid` follows the rules above.",
            "",
            md_table(con, """
                SELECT src, count(*) AS cells, count(*) FILTER (keep) AS kept FROM cells GROUP BY src ORDER BY src"""),
            "",
            "### 1.3 Kept cells by carrier and radio",
            md_table(con, """
                PIVOT (SELECT carrier, radio FROM cells WHERE keep) ON radio USING count(*) GROUP BY carrier ORDER BY carrier"""),
            "",
            "### 1.4 Cells vs estimated sites",
            "LTE cells with the same eNodeB id form one unit (sectors averaged); then all units of a carrier in the "
            f"same H3 res-{SITE_MERGE_RES} cell (~350 m) are one estimated site. Use sites, not cells, for tower density.",
            "",
            md_table(con, """
                SELECT carrier, sum(n_cells) AS cells, count(*) AS sites,
                       round(sum(n_cells) / count(*), 2) AS cells_per_site,
                       count(*) FILTER (list_contains(radios, 'NR')) AS sites_5g
                FROM sites GROUP BY carrier ORDER BY sites DESC"""),
            "",
            "### 1.5 Last update year (all MCC 520 rows)",
            md_table(con, """
                SELECT year(updated_on)::VARCHAR AS year, count(*) AS cells FROM cells GROUP BY 1 ORDER BY 1 DESC"""),
            "",
        ]

    # --- Ookla
    md.append("## 2. Ookla open data (area speed, all carriers)")
    if not have_ookla:
        md.append("_Not loaded._\n")
    else:
        md += [
            f"{config.OOKLA_YEAR} Q{config.OOKLA_QUARTER}, mobile, zoom-16 tiles (~600 m), kept inside the Thailand border + 5 km.",
            "",
            md_table(con, """
                SELECT count(*) AS tiles, sum(tests) AS tests, sum(devices) AS devices,
                       round(quantile_cont(avg_d_kbps, 0.1) / 1000, 1) AS dl_p10_mbps,
                       round(median(avg_d_kbps) / 1000, 1) AS dl_median_mbps,
                       round(quantile_cont(avg_d_kbps, 0.9) / 1000, 1) AS dl_p90_mbps,
                       median(avg_lat_ms) AS latency_median_ms,
                       count(*) FILTER (tests < 3) AS tiles_under_3_tests
                FROM ookla"""),
            "",
        ]

    # --- H3 resolution
    md.append("## 3. H3 resolution")
    rows = []
    for res in config.H3_CANDIDATES:
        area = scalar(con, f"SELECT h3_get_hexagon_area_avg({res}, 'km^2')")
        edge = scalar(con, f"SELECT h3_get_hexagon_edge_length_avg({res}, 'm')")
        th_cells = 513_120 / area  # Thailand land area, km²
        r = {"res": res, "area_km2": area, "edge_m": edge, "cells_all_thailand": th_cells}
        if have_ookla:
            r["cells_with_ookla"] = scalar(con, f"SELECT count(DISTINCT h3_{res}) FROM ookla")
            r["hexes_per_ookla_tile"] = OOKLA_TILE_KM2 / area
        if have_cells:
            r["cells_with_a_site"] = scalar(
                con, f"SELECT count(DISTINCT h3_cell_to_parent(h3_site, {res})) FROM sites")
        rows.append(r)

    if have_cells:
        # Output grid = every cell within REACH_M of a site. Computed at res 7 and 8, res 9 ≈ 7 × res 8.
        for r in rows:
            if r["res"] == 9:
                continue
            k = max(1, round(REACH_M / (r["edge_m"] * 1.732)))
            r["cells_in_reach"] = scalar(con, f"""
                SELECT count(DISTINCT c) FROM (
                  SELECT unnest(h3_grid_disk(p, {k})) AS c
                  FROM (SELECT DISTINCT h3_cell_to_parent(h3_site, {r['res']}) AS p FROM sites))""")
        r8 = next(r for r in rows if r["res"] == 8)
        next(r for r in rows if r["res"] == 9)["cells_in_reach"] = r8["cells_in_reach"] * 7
        for r in rows:
            r["json_mb_est"] = r["cells_in_reach"] * 220 / 1e6  # ~220 B per cell, 4 carriers

    keys = list(dict.fromkeys(k for r in rows for k in r))
    md.append("| " + " | ".join(keys) + " |")
    md.append("|" + "---|" * len(keys))
    for r in rows:
        md.append("| " + " | ".join(
            (f"{r[k]:,.0f}" if isinstance(r.get(k), (int, float)) and r[k] >= 100 else
             f"{r[k]:.2f}" if isinstance(r.get(k), float) else str(r.get(k, ""))) for k in keys) + " |")
    md += [
        "",
        "- `cells_all_thailand`: if every hexagon of the country were stored.",
        f"- `cells_in_reach`: hexagons within {REACH_M / 1000:.0f} km of a site, what the export really holds (res 9 = 7 × res 8, estimated).",
        f"- `hexes_per_ookla_tile`: one Ookla tile is ~{OOKLA_TILE_KM2:.2f} km²; above 1, several hexagons share one speed value.",
        "",
    ]
    if have_ookla:
        h9 = next(r for r in rows if r["res"] == 9)["hexes_per_ookla_tile"]
        thin = scalar(con, "SELECT count(*) FILTER (tests < 3) / count(*) FROM ookla")
        md += [
            "### Recommendation",
            f"**Store at res 8.** One Ookla tile covers about {h9:.1f} res-9 hexagons, so res 9 would repeat the same "
            "speed value across neighbours, and OpenCelliD tower positions are themselves estimates off by hundreds "
            "of metres. Res 8 also keeps the export around 7× smaller. Res 9 can be derived later for display "
            "(children of res 8) if Milestone 4 shows it adds anything.",
            "",
            f"**Ookla is thin per tile:** {thin:.0%} of tiles have fewer than 3 tests. In Milestone 2, average "
            "speeds per hexagon weighted by `tests`, and show the area speed only where a hexagon (or its k-ring) "
            "has enough tests.",
            "",
        ]
    return "\n".join(md)


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--opencellid", type=Path, default=config.OPENCELLID_FILE, help="OpenCelliD csv or csv.gz")
    p.add_argument("--db", type=Path, default=config.DB_PATH)
    p.add_argument("--out", type=Path, default=config.OUT / "m1_report.md")
    a = p.parse_args(argv)

    con = connect(a.db)
    build_border(con)
    have_ookla = build_ookla(con)
    have_cells = build_cells(con, a.opencellid)
    text = report(con, have_cells, have_ookla, a.opencellid)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(text + "\n")
    print(text)
    print(f"\nwrote {a.out}")


if __name__ == "__main__":
    main(sys.argv[1:])
