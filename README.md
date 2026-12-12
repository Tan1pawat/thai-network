# Thailand Signal & ISP Advisor

Check which carrier (AIS, True, dtac, NT) has the best estimated signal at any spot in Thailand,
then match mobile / 5G Home packages to that spot and a budget. Plan: `thailand_signal_isp_advisor.md`.

**Status:** Milestones 1–2 done: the web app reads real estimated scores exported by the pipeline (`VITE_DATA=mock` for the mock). Search and packages are still mock. See `pipeline/README.md`.

## Layout

```
web/                 Vite + React + TypeScript + MapLibre GL + h3-js
  src/data/          types.ts, source.ts (interfaces), index.ts (mock ↔ real switch)
  src/data/mock/     seeded fake towers → H3 res 8 scores, places, packages
  src/lib/           carriers.ts (brand colors), rank.ts (Phase 2 matching), motion.ts
  src/components/    MapView, SearchBox, CompareCard, CarrierFilter, PackagePanel, DotMeter
  src/styles/        glyph.css: Glyph / Nothing look (black, greys, one red; Doto, Space Grotesk, Space Mono)
pipeline/            Python + DuckDB + H3: download, clean, explore (M1); scoring + export next (M2)
data/ref/            small committed reference files (Thailand border)
```

## Run

```sh
cd web
pnpm install
pnpm dev        # http://127.0.0.1:5173
pnpm build && pnpm preview
```

`?at=lat,lng` opens the app with a pin, e.g. `/?at=13.7462,100.5347`.

## Swapping mock for real data

Everything the UI reads goes through `web/src/data/source.ts`:

| Interface | Mock today | Real later |
| --- | --- | --- |
| `SignalSource.getCoverage()` | GeoJSON built in the browser | `.pmtiles` vector source on R2 (change `MapView` to a vector source) |
| `SignalSource.getCell(h3)` | in-memory map | JSON shard fetched by H3 parent (res 5) |
| `PlaceSource.search()` | 12 fixed places | Photon or Nominatim |
| `PackageSource.list()` | 13 invented packages | curated `packages.json` |

Change the exports in `web/src/data/index.ts` and set `IS_MOCK = false`.

## Notes

- Carrier colors in `web/src/lib/carriers.ts` are approximations: check them against each brand guide.
- Glyph rule: red (`--accent`) marks at most one live thing (the GPS button while locating). Carrier colors only color carrier data.
- maplibre-gl 6 needs its worker file served untouched: see the `maplibreWorker` plugin in `web/vite.config.ts`.
- Base map: OpenFreeMap (no key). When real data lands, add OpenCelliD (CC BY-SA 4.0) and Ookla (CC BY-NC-SA 4.0) attribution.
