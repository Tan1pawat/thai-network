# Additional Open Cell Tower Sources for Thailand (MCC 520)

Date: 2026-12-12  
Context: Current OpenCelliD Thailand (`MCC 520`) data has only ~26,500 cells / ~10,000 sites, leaving major towns (e.g., Mae Hong Son) with no mapped tower within 30–100 km. This report evaluates concrete, downloadable, open-licence cell tower sources that can supplement OpenCelliD in a **free public web app**.

> **Verification note:** This agent has no live HTTP fetch access. Every item below distinguishes documented facts from items marked **`UNVERIFIED`** that Claude must verify with live requests before ingestion. No URLs, item IDs, or row counts were guessed.

---

## 1. Source Comparison Table

| Source | Concrete File / Endpoint & Mirrors | Coverage / Size / Cadence | Licence | Free Public Web App? | How to Verify |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Mozilla Location Service (MLS) — Final Export** | **Exact filename:** `MLS-full-cell-export-final.csv.gz` *(prior daily snapshots used `MLS-full-cell-export-YYYY-MM-DDT000000.csv.gz`)*.<br>**Original CloudFront URL (official links deleted 2024-04-10; likely 403/404, `UNVERIFIED`):** `https://d2koia3g127518.cloudfront.net/final_export/MLS-full-cell-export-final.csv.gz`<br>**Known Wayback Machine mirror** *(cited verbatim in GitHub `tramseyer/cell-geolocation` docs; live HTTP 200 & non-truncation `UNVERIFIED`)*:<br>`https://web.archive.org/web/20240504021731/https://d2koia3g127518.cloudfront.net/final_export/MLS-full-cell-export-final.csv.gz`<br>**Other mirrors (`archive.org/details/<id>`, Codeberg/GitHub raw asset, torrent/magnet):** None surfaced verbatim in search results (`UNVERIFIED` — search `archive.org` Advanced Search if Wayback fails). | **Size:** ~**1.6 GB** compressed (`.csv.gz`, reported ~1.5–1.8 GB; exact byte size `UNVERIFIED`).<br>**Format:** 14-column OpenCelliD-compatible CSV (`radio,mcc,net,area,cell,unit,lon,lat,range,samples,changeable,created,updated,averageSignal` — verify header).<br>**MCC 520 (Thailand) rows:** `UNVERIFIED` (not published anywhere; must count locally).<br>**Cadence:** **Frozen (2024-03-27)**; service retired, `mozilla/ichnaea` archived 2024-07-31. | **CC0 1.0 Universal (Public Domain)** *(Mozilla Location Service / `mozilla/ichnaea` docs)*. Combines cleanly with OpenCelliD (CC BY-SA 4.0) with no licence conflict. | **Yes** (and commercial). Caveat: pre-April 2024 data misses recent 5G rollouts and includes decommissioned NT 850/2100/2300 MHz cells. | Run `curl -sI` on Wayback URL, download, test `gzip -t`, inspect header, and run the `awk` MCC 520 count & deduplication check in Section 2.1. |
| **2. beaconDB** | **Downloadable cell dump?** **No — not available yet.**<br>Official site (`https://beacondb.net`), primary Codeberg repo (`https://codeberg.org/beacondb/beacondb`), and GitHub mirror (`https://github.com/beacondb/beacondb`) explicitly state dumps are pending privacy/obfuscation work.<br>Currently serves a **live MLS/Ichnaea lookup API only** (`api.beacondb.net`, resolves known cell IDs; cannot dump a spatial grid). Note: beaconDB itself falls back to the MLS final dump for unmapped cells. | **Global live stats (site homepage):** ~9,030,849 cell towers, ~185.2M Wi-Fi APs, ~7.12M Bluetooth beacons across 222 countries.<br>**Thailand subset:** `UNVERIFIED`.<br>**Dump format & cadence:** N/A (not yet released; live API ingests client submissions from NeoStumbler / Tower Collector / Network Survey within minutes). | **Server code:** AGPL-3.0.<br>**Future data dumps:** Official site states *"in the future, obfuscated data dumps will be published under a public domain license"*. Exact final dump licence text (e.g., CC0 1.0) is **not yet published (`UNVERIFIED`)**. | **Not today** (no bulk dump to ingest into static tiles). Once public-domain dumps ship, **Yes** (verify published licence file first). | Check `https://beacondb.net` and `https://codeberg.org/beacondb/beacondb` (README, Releases, and Issues) periodically for bulk export launch & licence text. |
| **3. OpenStreetMap (OSM) — Communication Masts & Towers** | **Endpoint:** Overpass API (`https://overpass-api.de/api/interpreter` or interactive `https://overpass-turbo.eu/`) or Geofabrik Thailand `.osm.pbf` extract filtered with `osmium tags-filter`.<br>**Tags:** `man_made=mast` / `man_made=tower` with `tower:type=communication` or `communication:mobile_phone=yes`, plus `man_made=communications_tower` (see runnable Overpass QL in Section 2.2). | **Thailand count:** `UNVERIFIED` (no published count found; must run `out count;` query). Volunteer telecom tagging in Thailand is patchy and often omits `operator` tags (so many masts cannot be attributed to AIS/True/dtac/NT).<br>**Cadence:** Continuous / live edits. | **ODbL 1.0** (Open Database License, OpenStreetMap Foundation). Requires attribution (`© OpenStreetMap contributors`) + ShareAlike on Derivative Databases. | **Yes** (and commercial), **with a licence-mixing guardrail:** ODbL 1.0 and OpenCelliD's CC BY-SA 4.0 have ShareAlike incompatibility if merged into one redistributed database — keep OSM as a **separate layer** (Collective Database) rather than merging into the OpenCelliD table. | Run Query A (`out count;`) in Section 2.2 via `curl` against `overpass-api.de`, check total count, `%` with `operator` tags, and rural coverage around Mae Hong Son. |
| **4. NBTC Data Catalog (`datacatalog.nbtc.go.th`) & `data.go.th`** | **No open dataset of cellular carrier base-station GPS coordinates exists** (carrier cell-site locations are treated as commercially sensitive / critical infrastructure).<br>Closest real dataset page names on `datacatalog.nbtc.go.th` (CKAN):<br>• `ข้อมูลใบอนุญาตวิทยุคมนาคม` *(Radio communication licenses, Bureau ขส., XLSX/PDF — `UNVERIFIED` whether provincial tower counts appear inside; unlikely to have cell-site GPS)*<br>• `สัดส่วนของประชากรที่อาศัยอยู่ในพื้นที่ที่มีสัญญาณโครงข่ายโทรศัพท์เคลื่อนที่ 5G ขึ้นไป (5G coverage)` & `... 4G ขึ้นไป (4G coverage)` *(aggregate population % only)*<br>• `ชุดข้อมูลพิกัดที่ตั้งและคุณลักษณะทางเทคนิคของสถานีวิทยุกระจายเสียงระบบเอฟเอ็ม` *(FM radio only — not cellular)*<br>• `ชุดข้อมูลแผนความถี่วิทยุและคุณลักษณะทางเทคนิคของสถานีวิทยุคมนาคมสำหรับกิจการโทรทัศน์ภาคพื้นดินในระบบดิจิตอล` *(Digital TV only — not cellular)*<br>• `รายชื่อหมู่บ้านที่มีบริการห้องบริการอินเทอร์เน็ตสาธารณะ (USO Wrap)` / `USO Net` / `จุดบริการอินเทอร์เน็ตความเร็วสูงสาธารณะ (Wi-Fi) โรงพยาบาลส่งเสริมสุขภาพตำบล (รพ.สต.)` *(Zone-C rural public Wi-Fi points — not mobile towers)*. | **Cell tower GPS rows:** **0** (none published).<br>**Coverage % / license XLSX cadence:** Periodic / annual (`UNVERIFIED` latest year). | **DGA Open Government License** or dataset-specific open tag on CKAN (`UNVERIFIED` per individual dataset — inspect `license_title` in CKAN JSON). | **Yes** for open-tagged datasets (with attribution), **but does not solve cell-tower coordinates** — useful at most for aggregate coverage sanity checks or USO public Wi-Fi reference. | Query CKAN Action API:<br>`https://datacatalog.nbtc.go.th/api/3/action/package_search?q=สถานีฐาน` (also try `วิทยุคมนาคม`, `โทรศัพท์เคลื่อนที่`) and `https://data.go.th/api/3/action/package_search?q=สถานีฐาน`. Download `ข้อมูลใบอนุญาตวิทยุคมนาคม` XLSX to confirm columns. |
| **5. Radiocells.org / openBmap** | Community cell/Wi-Fi project; historically distributed offline SQLite/CSV cell databases on SourceForge / `radiocells.org` (for UnifiedNLP). Direct active 2026 bulk CSV URL is `UNVERIFIED`. | **Thailand MCC 520 count & 2026 freshness:** `UNVERIFIED` (historically much smaller than MLS/OpenCelliD and largely superseded by them). | **ODbL 1.0** (and historically dual-noted with **CC BY-SA 3.0** — verify current dump license before use, `UNVERIFIED`). | **Conditionally Yes** (attribution + ShareAlike, same ODbL separation note as OSM), if an active dump still exists. | Check if `https://radiocells.org` / SourceForge openBmap downloads still return valid 2024–2026 archives and count MCC 520 rows vs OpenCelliD+MLS. |
| **6. Mylnikov Geo-Location (`api.mylnikov.org`)** | Free REST lookup API (`api.mylnikov.org`, `v=1.1&data=open`) that **aggregates OpenCelliD + openBmap + MLS**. Availability of a downloadable bulk CSV dump in 2026 is `UNVERIFIED`. | Does **not** appear to be an independent primary Thai tower feed (mostly duplicates OpenCelliD + MLS + openBmap). Freshness `UNVERIFIED`. | Inherits upstream ShareAlike licences (**CC BY-SA / ODbL / CC0**). | **Not recommended for bulk ingestion** (redundant with fetching OpenCelliD + MLS directly, and mixes ODbL + CC BY-SA upstream). | Check `https://www.mylnikov.org/` docs only if MLS Wayback download fails. |
| **Excluded (Do NOT Ingest): CellMapper, WiGLE, Carrier Official Maps** | `cellmapper.net`, `wigle.net`, AIS / True / dtac / my by NT interactive coverage viewers. | Highest-density Thai 4G/5G tower maps (especially CellMapper), but closed. | **Proprietary / restrictive ToS** (CellMapper bans scraping, redistribution, and commercial use; WiGLE has no bulk open dump; carrier maps are copyrighted). | **No** — cannot scrape, cache, or serve in a public web app; external links only. | N/A (link out only if desired). |

---

## 2. Verification Commands & Runnable Queries

### 2.1 Verify & Count Thailand (`MCC 520`) in the MLS Final Export

```bash
# 1. Check mirror headers & size before downloading (~1.6 GB)
curl -sI -L "https://web.archive.org/web/20240504021731/https://d2koia3g127518.cloudfront.net/final_export/MLS-full-cell-export-final.csv.gz"

# 2. Download to a temp location (outside git) and verify gzip integrity
curl -L -o /tmp/MLS-full-cell-export-final.csv.gz \
  "https://web.archive.org/web/20240504021731/https://d2koia3g127518.cloudfront.net/final_export/MLS-full-cell-export-final.csv.gz"
gzip -t /tmp/MLS-full-cell-export-final.csv.gz && echo "gzip OK"

# 3. Inspect CSV header and extract MCC 520 (Thailand)
gzip -dc /tmp/MLS-full-cell-export-final.csv.gz | head -n 5
gzip -dc /tmp/MLS-full-cell-export-final.csv.gz \
  | awk -F',' 'NR==1 || $2 == 520' > /tmp/mls_520.csv

# 4. Count total MCC 520 cells, breakdown by MNC ($3) & radio ($1), and check Mae Hong Son bbox
wc -l /tmp/mls_520.csv
awk -F',' 'NR>1 {cnt[$3","$1]++} END {for (k in cnt) print cnt[k], k}' /tmp/mls_520.csv | sort -nr
awk -F',' 'NR>1 && $8 >= 19.0 && $8 <= 19.6 && $7 >= 97.7 && $7 <= 98.2 {c++} END {print "Mae Hong Son bbox cells:", c+0}' /tmp/mls_520.csv
```

*(Note: verify `$7` = `lon` and `$8` = `lat` against the printed header in step 3 before trusting the bounding-box check.)*

If the Wayback Machine URL fails or returns a truncated file, search `archive.org` directly via its metadata API:
```bash
curl -s "https://archive.org/advancedsearch.php?q=MLS-full-cell-export&fl%5B%5D=identifier&fl%5B%5D=title&output=json"
```

---

### 2.2 Runnable Overpass QL Queries for OpenStreetMap Thailand

Use `area["ISO3166-1"="TH"][admin_level=2]` (unambiguous ISO country boundary, safer than matching `name:en`).

#### Query A — Fast Count & Operator-Tag Check (`out count;`)
Run this first (takes a few seconds) to see whether OSM has enough telecom masts in Thailand to justify ingestion:

```overpass
[out:json][timeout:60];
area["ISO3166-1"="TH"][admin_level=2]->.th;

// All tagged communication masts / towers / mobile_phone sites
(
  nwr["man_made"="mast"]["tower:type"="communication"](area.th);
  nwr["man_made"="tower"]["tower:type"="communication"](area.th);
  nwr["man_made"="communications_tower"](area.th);
  nwr["communication:mobile_phone"="yes"](area.th);
)->.comm;

// Subset that actually names an operator (needed to map to AIS/True/dtac/NT)
nwr.comm["operator"]->.with_op;

// Broader check: any man_made=mast (some rural Thai mappers omit tower:type)
nwr["man_made"="mast"](area.th)->.all_masts;

.comm out count;
.with_op out count;
.all_masts out count;
```

Run via CLI:
```bash
curl -sS --data-urlencode 'data=[out:json][timeout:60];area["ISO3166-1"="TH"][admin_level=2]->.th;(nwr["man_made"="mast"]["tower:type"="communication"](area.th);nwr["man_made"="tower"]["tower:type"="communication"](area.th);nwr["man_made"="communications_tower"](area.th);nwr["communication:mobile_phone"="yes"](area.th);)->.comm;nwr.comm["operator"]->.with_op;nwr["man_made"="mast"](area.th)->.all_masts;.comm out count;.with_op out count;.all_masts out count;' \
  https://overpass-api.de/api/interpreter
```

#### Query B — Full Coordinate Export (`out center tags;`)
Uses `out center tags;` so both point nodes and footprint polygons (ways/relations) emit a single `lat`/`lon` centroid alongside all tags (`operator`, `communication:mobile_phone`, `height`, `name`):

```overpass
[out:json][timeout:120];
area["ISO3166-1"="TH"][admin_level=2]->.th;
(
  nwr["man_made"="mast"]["tower:type"="communication"](area.th);
  nwr["man_made"="tower"]["tower:type"="communication"](area.th);
  nwr["man_made"="communications_tower"](area.th);
  nwr["communication:mobile_phone"="yes"](area.th);
);
out center tags;
```

---

## 3. Recommendation

1. **Start with the MLS final export (`MLS-full-cell-export-final.csv.gz`) via the Wayback Machine mirror — highest immediate payoff, zero licence friction.**
   - MLS uses the exact same 14-column schema as OpenCelliD and is **CC0**, so unique `MCC 520` cells from MLS can be merged directly into the OpenCelliD (CC BY-SA 4.0) pipeline after deduplicating on `(radio, mcc, net, area, cell)`.
   - Because MLS ran for a decade inside Firefox/Android/microG ecosystems, it often covers provincial towns and rural highways (like Mae Hong Son) that are missing from a smaller OpenCelliD snapshot.
   - **Three critical data-hygiene rules if MLS is added:**
     - **Tag provenance & age:** Keep `source: "mls_2024"` / `updated` timestamp so MLS-only cells are clearly flagged as pre-April 2024 (missing post-2024 5G NR expansion).
     - **Pool True + dtac MNCs (`520-04/99` + `520-05/18`):** True–dtac completed Single Grid ("One Network") nationwide in late 2025; pooling both legacy MNC groups across OpenCelliD + MLS immediately increases True/dtac coverage density.
     - **Filter or down-weight legacy NT rows (`520-00`, `520-15`):** NT's 850 / 2100 / 2300 MHz spectrum expired in August 2025 (NT now relies on 700 MHz + AIS AWN roaming). Pre-2024 MLS cells for old NT UMTS/LTE bands may now be decommissioned and should not be treated as active NT coverage without verification.

2. **Run OSM Overpass Query A (`out count;`) next — treat as an optional separate context layer.**
   - Takes <1 minute to test. Only worth ingesting if it adds meaningful rural sites outside OpenCelliD+MLS (and check how many actually carry `operator` tags for AIS/True/dtac/NT).
   - If used, keep OSM masts as a **separate layer** (ODbL Collective Database) rather than merging into a redistributed OpenCelliD CC BY-SA file, and label untagged masts honestly as *"mapped telecom mast (carrier unknown)"*.

3. **Do not wait on beaconDB or NBTC/`data.go.th` for tower coordinates today.**
   - **beaconDB** has no bulk download yet — watch `codeberg.org/beacondb/beacondb` and revisit when its public-domain obfuscated cell dumps ship (it will be the best post-2024 CC0 source once live).
   - **NBTC / `data.go.th`** do not publish mobile carrier base-station GPS locations (only aggregate 4G/5G coverage %, radio license summaries, FM/DTTV stations, and USO public Wi-Fi points).

4. **Fix the UX/scoring failure mode for data-sparse areas (like Mae Hong Son).**
   - Even after merging OpenCelliD + MLS, crowdsourced cell databases in Thailand will remain incomplete (especially for 5G NR and mountainous provinces).
   - Where the nearest mapped tower is far away (e.g., >10–15 km), **do not score a town as "no signal / 0 bars"** purely from missing tower points: cross-check **Ookla Open Data mobile tiles** (which capture real speed tests even when no cell tower was stumblered), show an explicit **"Insufficient tower data in this area — check coverage locally"** state instead of a false dead-zone score, and plan opt-in anonymous user field checks for long-term local calibration.
