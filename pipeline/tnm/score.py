"""Milestone 2: Estimated Signal Score (0-5) per carrier per H3 res-8 hexagon.

    uv run tnm-score        # needs tables from tnm-explore; writes table `hex_scores`

Score = 5 × (0.65 × proximity + 0.35 × density) × tech
  proximity  exp(-d / 1800 m), d = hexagon centre → nearest site of that carrier
  density    sites of that carrier within 1.5 km, as a percentile *within the carrier*:
             OpenCelliD over-represents AIS, so raw counts would favour AIS for reasons that
             have nothing to do with the network.
  tech       0.8 when the carrier has no LTE/NR site within 3 km (2G/3G only)

Area speed comes from Ookla (all carriers mixed), weighted by tests; a hexagon with fewer than
MIN_TESTS tests borrows its ring-1 neighbours, and gets no speed at all if that is still too thin.

Hexagons kept: within REACH_M of any site, or with Ookla tests, and inside Thailand (+5 km).
A carrier missing from a hexagon means "no tower data", not "no signal".
"""

from __future__ import annotations

import math
import sys

from . import config
from .db import connect

RES = 8
REACH_M = 6000
NEAR_M = 1500
TECH_M = 3000
MIN_TESTS = 3
W_PROX, W_DENS = 0.65, 0.35
PROX_SCALE_M = 1800
LEGACY_FACTOR = 0.8

CARRIERS = ("AIS", "TRUE", "DTAC", "NT")


def build(con) -> None:
    edge = con.execute(f"SELECT h3_get_hexagon_edge_length_avg({RES}, 'm')").fetchone()[0]
    k = math.ceil(REACH_M / (edge * math.sqrt(3)))  # rings needed to cover REACH_M

    con.execute(
        """CREATE OR REPLACE MACRO hav_m(lat1, lon1, lat2, lon2) AS
           2 * 6371008.8 * asin(sqrt(pow(sin(radians(lat2 - lat1) / 2), 2)
             + cos(radians(lat1)) * cos(radians(lat2)) * pow(sin(radians(lon2 - lon1) / 2), 2)))"""
    )

    # every (hexagon, site) pair within reach
    con.execute(
        f"""CREATE OR REPLACE TEMP TABLE pairs AS
            WITH d AS (
              SELECT s.carrier, s.radios, h.hex,
                     hav_m(h3_cell_to_lat(h.hex), h3_cell_to_lng(h.hex), s.lat, s.lon) AS m
              FROM sites s, unnest(h3_grid_disk(h3_latlng_to_cell(s.lat, s.lon, {RES}), {k})) AS h(hex)
            )
            SELECT * FROM d WHERE m <= {REACH_M}"""
    )

    con.execute(
        f"""CREATE OR REPLACE TEMP TABLE carrier_hex AS
            WITH agg AS (
              SELECT hex, carrier,
                     min(m) AS nearest_m,
                     count(*) FILTER (m <= {NEAR_M}) AS nearby,
                     bool_or(m <= {NEAR_M} AND list_contains(radios, 'NR')) AS has_5g,
                     bool_or(m <= {TECH_M} AND (list_contains(radios, 'LTE') OR list_contains(radios, 'NR'))) AS has_4g
              FROM pairs GROUP BY hex, carrier
            )
            SELECT *,
                   percent_rank() OVER (PARTITION BY carrier ORDER BY nearby) AS density,
                   exp(-nearest_m / {PROX_SCALE_M}) AS proximity
            FROM agg"""
    )
    con.execute(
        f"""ALTER TABLE carrier_hex ADD COLUMN score DOUBLE;
            UPDATE carrier_hex SET score = round(5 * ({W_PROX} * proximity + {W_DENS} * density)
                                                 * CASE WHEN has_4g THEN 1 ELSE {LEGACY_FACTOR} END, 1)"""
    )

    # Ookla per hexagon, then ring-1 smoothing for thin hexagons
    con.execute(
        f"""CREATE OR REPLACE TEMP TABLE ook AS
            SELECT h3_8 AS hex, sum(tests) AS t,
                   sum(avg_d_kbps * tests) AS d_sum, sum(avg_lat_ms * tests) AS l_sum
            FROM ookla GROUP BY 1"""
    )

    pivot_cols = ",\n".join(
        f"""max(score) FILTER (carrier = '{c}') AS "{c}",
            max(round(nearest_m)) FILTER (carrier = '{c}') AS "{c}_nearest_m",
            max(nearby) FILTER (carrier = '{c}') AS "{c}_nearby",
            bool_or(has_5g) FILTER (carrier = '{c}') AS "{c}_5g\""""
        for c in CARRIERS
    )
    con.execute(
        f"""CREATE OR REPLACE TABLE hex_scores AS
            WITH universe AS (
              SELECT DISTINCT hex FROM (SELECT hex FROM carrier_hex UNION ALL SELECT hex FROM ook)
            ), inside AS (
              SELECT u.hex FROM universe u, border b
              WHERE ST_Contains(b.geom_buf, ST_Point(h3_cell_to_lng(u.hex), h3_cell_to_lat(u.hex)))
            ), ring AS (
              SELECT i.hex, sum(o.t) AS t, sum(o.d_sum) AS d_sum, sum(o.l_sum) AS l_sum
              FROM inside i, unnest(h3_grid_disk(i.hex, 1)) AS n(nb) JOIN ook o ON o.hex = n.nb
              GROUP BY i.hex
            ), area AS (
              SELECT i.hex,
                     CASE WHEN own.t >= {MIN_TESTS} THEN own.t WHEN ring.t >= {MIN_TESTS} THEN ring.t END AS area_tests,
                     CASE WHEN own.t >= {MIN_TESTS} THEN own.d_sum / own.t WHEN ring.t >= {MIN_TESTS} THEN ring.d_sum / ring.t END / 1000 AS area_dl_mbps,
                     CASE WHEN own.t >= {MIN_TESTS} THEN own.l_sum / own.t WHEN ring.t >= {MIN_TESTS} THEN ring.l_sum / ring.t END AS area_latency_ms,
                     coalesce(own.t, 0) > 0 AS has_ookla
              FROM inside i LEFT JOIN ook own USING (hex) LEFT JOIN ring USING (hex)
            ), scores AS (
              SELECT hex, {pivot_cols}
              FROM carrier_hex WHERE hex IN (SELECT hex FROM inside) GROUP BY hex
            )
            SELECT a.hex, h3_h3_to_string(a.hex) AS h3,
                   round(a.area_dl_mbps, 1) AS area_dl_mbps, round(a.area_latency_ms) AS area_latency_ms,
                   a.area_tests, a.has_ookla, s.* EXCLUDE (hex)
            FROM area a LEFT JOIN scores s USING (hex)"""
    )
    best = " , ".join(f"""coalesce("{c}", 0)""" for c in CARRIERS)
    con.execute(
        f"""ALTER TABLE hex_scores ADD COLUMN best_score DOUBLE;
            ALTER TABLE hex_scores ADD COLUMN best VARCHAR;
            UPDATE hex_scores SET best_score = greatest({best});
            UPDATE hex_scores SET best = CASE best_score
              {" ".join(f"WHEN coalesce(\"{c}\", 0) THEN '{c}'" for c in CARRIERS)} END
            WHERE best_score > 0"""
    )


def summary(con) -> str:
    rows = con.execute(
        f"""SELECT count(*) AS hexes,
                   count(*) FILTER (best_score > 0) AS with_towers,
                   count(*) FILTER (best_score = 0 AND has_ookla) AS ookla_only,
                   count(*) FILTER (area_dl_mbps IS NOT NULL) AS with_area_speed,
                   {", ".join(f'round(avg("{c}"), 2) AS "avg_{c}", count("{c}") AS "n_{c}"' for c in CARRIERS)}
            FROM hex_scores"""
    )
    cols = [d[0] for d in rows.description]
    vals = rows.fetchone()
    return "\n".join(f"  {c:>16}: {v:,}" if isinstance(v, int) else f"  {c:>16}: {v}" for c, v in zip(cols, vals))


def main(argv: list[str] | None = None) -> None:
    con = connect()
    if not con.execute("SELECT count(*) FROM duckdb_tables() WHERE table_name = 'sites'").fetchone()[0]:
        raise SystemExit("No `sites` table: run `uv run tnm-explore` first.")
    build(con)
    print("hex_scores built\n" + summary(con))


if __name__ == "__main__":
    main(sys.argv[1:])
