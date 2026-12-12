from __future__ import annotations

import duckdb

from . import config


def connect(path=config.DB_PATH) -> duckdb.DuckDBPyConnection:
    """DuckDB with httpfs, spatial and the h3 community extension loaded."""
    path.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(path))
    for ext in ("httpfs", "spatial"):
        con.install_extension(ext)
        con.load_extension(ext)
    con.execute("INSTALL h3 FROM community")
    con.execute("LOAD h3")
    # coordinates are always (lon, lat); DuckDB 2.0 requires saying so before GDAL writes
    con.execute("SET geometry_always_xy = true")
    return con
