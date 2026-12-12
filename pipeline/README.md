# Pipeline

Python + DuckDB (with the `spatial` and community `h3` extensions). Run everything from this folder.

```sh
uv sync
cp .env.example .env        # then paste your OpenCelliD token (free account at opencellid.org)
uv run tnm-download         # border + Ookla + OpenCelliD; files on disk are skipped
uv run tnm-explore          # M1: builds data/work.duckdb and data/out/m1_report.md
uv run tnm-score            # M2: table hex_scores (score per carrier per H3 res-8 hexagon)
uv run tnm-export           # M2: web/public/data/{coverage.pmtiles, cells/<res5>.json, meta.json}
```

The score formula and its constants are at the top of `tnm/score.py`. A carrier missing from a hexagon
means *no tower data*, not *no signal*: OpenCelliD misses many towers and over-represents AIS, so density
is ranked within each carrier.

OpenCelliD allows **2 downloads a day** per token: `tnm-download` never re-downloads a file that exists
(use `--force` on purpose). The token is read from `OPENCELLID_TOKEN` or `pipeline/.env` and never printed.

## Milestone 1 outputs

| What | Where |
| --- | --- |
| Thailand border (Natural Earth 1:10m, public domain) | `data/ref/thailand_ne10m.geojson` (committed) |
| Ookla mobile tiles, Thailand bbox only (~1.3 MB, read straight from S3) | `data/raw/ookla_mobile_<year>q<q>_th.parquet` |
| OpenCelliD MCC 520 | `data/raw/opencellid_520.csv.gz` |
| Tables `border`, `ookla`, `cells` (with quality flags + `keep`), `sites` | `data/work.duckdb` |
| Report | `data/out/m1_report.md` |

Knobs (carrier MNC map, cleaning thresholds, Ookla quarter) are in `tnm/config.py`.

## Licences

- OpenCelliD: CC BY-SA 4.0 (attribution + share-alike).
- Ookla open data: CC BY-NC-SA 4.0 (non-commercial).
- Natural Earth: public domain.
