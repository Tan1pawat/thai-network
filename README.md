# Thailand Signal & ISP Advisor

Check which carrier (AIS, True, dtac, NT) has the best estimated signal at any spot in Thailand,
then match mobile / 5G Home packages to that spot and a budget. Plan: `thailand_signal_isp_advisor.md`.

**Status:** the web app runs on real data: estimated scores from the pipeline, an offline place search and carrier packages checked against the carriers' own pages. Next: calibrate the scores with field checks. `VITE_DATA=mock` switches to invented data.

## Layout

```
web/                 Vite + React + TypeScript + MapLibre GL + h3-js
  src/data/          types.ts, source.ts (interfaces), index.ts (mock ↔ real switch)
  src/data/mock/     seeded fake towers → H3 res 8 scores, places, packages
  src/lib/           carriers.ts (brand colors), rank.ts (Phase 2 matching), motion.ts
  src/components/    MapView, SearchBox, CompareCard, CarrierFilter, PackagePanel, DotMeter
  src/styles/        glyph.css: Glyph / Nothing look (black, greys, one red; Doto, Space Grotesk, Space Mono)
pipeline/            Python + DuckDB + H3: download, clean, explore (M1); scoring and export (M2)
data/ref/            small committed reference files (Thailand border)
```

## Run

```sh
cd web
pnpm install
pnpm dev        # http://127.0.0.1:5173
pnpm build && pnpm preview
pnpm e2e        # Playwright, needs Google Chrome
```

`#at=lat,lng` opens the app with a pin, e.g. `/#at=13.7462,100.5347`. The spot is behind the `#` so it is never sent to the server.

## Deploy (Vercel)

The project's root directory is `web/`; settings are in `web/vercel.json`. Every push to `main` goes live.
`web/public/data` is not in git. After `uv run tnm-export`, run `pnpm data:pack` and commit `web/data-bundle/web-data.tar.gz`: the build unpacks it, and stops if data is missing.

## Data sources in the app

Everything the UI reads goes through `web/src/data/source.ts`:

| Interface | Real data | `VITE_DATA=mock` |
| --- | --- | --- |
| `SignalSource.getCoverage()` | `public/data/coverage.pmtiles` | GeoJSON built in the browser |
| `SignalSource.getCell(h3)` | JSON file per H3 res-5 parent, `public/data/cells/` | in-memory map |
| `PlaceSource.search()` | `public/data/places.json` (GeoNames, searched in the browser) | 12 fixed places |
| `PackageSource.list()` | `src/data/packages.verified.json` | 13 invented packages |

## Notes

- Carrier colors in `web/src/lib/carriers.ts` are approximations: check them against each brand guide.
- Glyph rule: red (`--accent`) marks at most one live thing (the GPS button while locating). Carrier colors only color carrier data.
- maplibre-gl 6 needs its worker file served untouched: see the `maplibreWorker` plugin in `web/vite.config.ts`.
- Base map: OpenFreeMap (no key). Data licences and credits: `web/public/data-licence.txt` and `web/public/about.html`. Ookla data is CC BY-NC-SA 4.0, so the site stays non-commercial: no ads, affiliate links or paid tiers.
