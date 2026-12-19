# research/ (owned by agy)

agy researches facts on the internet and reviews the business. Claude owns `web/` and `pipeline/` and turns
the files here into app data. agy writes **only** inside `research/` and never edits `web/`, `pipeline/` or `data/`.

Since 2026-12-12 agy is used mainly for discovery and research (which sources exist, what they say, licences);
Claude fetches and extracts the real offers itself (`pipeline/tnm/catalog.py`), because agy's sandbox cannot open
web pages and its search hides real URLs. Research so far: `data_sources.md` (usage per activity, package and
coverage sources), `coverage_sources.md` (open tower data: MLS, beaconDB, OSM, NBTC), `business_review.md`.

## Rules
- Never open, print or copy `pipeline/.env` or any `.env*` file.
- Every fact needs a source: official carrier page for packages (forums and comparison sites may point you to an
  offer, but `source_url` must be the carrier's own page; the checker lists the allowed domains), license text for licenses.
  Unknown value: leave the field out and write why in `notes`. Never guess a number.
- Packages: write `research/packages.json` following `research/packages.schema.json`, then run
  `node research/check-packages.mjs` until it prints `ok`.
- Write Thai or English, plain and short. Mark what you did not verify.
- Do not commit; the user decides commits.

## Task 1: package catalogue → `packages.json`
Current offers of AIS, True, dtac, NT in three groups: monthly sim (prepaid and postpaid), yearly sim, 5G Home Wi-Fi.
Aim for 5–10 per carrier per group that exists, cheapest to mid-range (up to about 1,500 THB/month).
Record FUP (quota before throttling, speed after), contract months, promo vs regular price, router/installation fees.

## Task 2: business review → `business_review.md`
Read `thailand_signal_isp_advisor.md` (plan) and the root `README.md`. Cover:
1. Data licenses: Ookla open data is CC BY-NC-SA 4.0 and OpenCelliD is CC BY-SA 4.0. What may and may not be done
   (ads, affiliate links, paid features, selling data)? What attribution and share-alike duties apply to the
   exported hexagon scores?
2. Market: True and dtac merged (True Corporation). Should the app show TRUE and DTAC separately? Do they share networks?
   Which MNCs belong to whom (520-xx), including the unknown MNC 19 and 9?
3. Competitors: existing Thai or global apps/sites that compare coverage or packages (nPerf, Opensignal, carrier
   coverage maps, NBTC tools...). What would make this app worth using?
4. Risks: accuracy claims, carrier trademarks/logos, scraping prices, NBTC rules, PDPA if we collect user speed tests.
5. A short list of recommendations, most important first.
