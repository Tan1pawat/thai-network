# Data Sources & Usage Benchmarks — Thailand Signal & ISP Advisor

Date: 2026-12-12  
Note: Search results mask raw URLs; each source is named by organization, document/product title, and how to find it so Claude can fetch and verify directly. Unverified details are marked `UNVERIFIED`.

---

## (A) Additional Mobile Coverage & Tower Data for Thailand

| Source (Organisation + Product + How to find) | What it contains | Licence | Free non-commercial web app? | Freshness |
| :--- | :--- | :--- | :--- | :--- |
| **OpenStreetMap (OSM) — Communication masts & towers**<br>*Find via:* Overpass Turbo (`man_made=mast\|tower\|communications_tower` + `tower:type=communication`, or `communication:mobile_phone=yes`, or `operator~"AIS\|True\|dtac\|NT"`) or Geofabrik Thailand `.osm.pbf` extract. | Physical mast/tower coordinates, occasional `operator`, `height`, and `communication:mobile_phone` tags. Volunteer density in Thailand is patchy and many nodes omit `operator` (`UNVERIFIED` exact count). | **ODbL** (Open Database License) *(OpenStreetMap Foundation)*. | **Yes** (and commercial), with OSM attribution + ODbL share-alike on derived OSM databases. | Live / continuously edited. |
| **beaconDB**<br>*Find via:* beaconDB project site / NLnet project page / GitHub (`beacondb`) — open successor to Mozilla Location Service. | Crowdsourced cell tower + Wi-Fi geolocation database (lat/lon, radio type GSM/UMTS/LTE/NR, MCC/MNC). Also uses MLS final dump as fallback. Thailand cell count vs OpenCelliD is `UNVERIFIED` (likely smaller today). | **CC0 1.0 / Public Domain intent** *(beaconDB & NLnet documentation; verify exact dump license file before ingesting — `UNVERIFIED`)*. | **Yes** (and commercial, if CC0). | Active / ongoing (launched 2024 after MLS retirement). |
| **Mozilla Location Service (MLS) final archive**<br>*Find via:* Community archival mirrors (e.g., microG / SailfishOS / Geoclue discussions); Mozilla deleted official export links on 10 April 2024. | Final crowdsourced global cell tower CSV dump (same MCC/MNC/LAC/CID schema as OpenCelliD). Useful only for historical cross-check; predates True–dtac Single Grid completion (late 2025) and NT's Aug 2025 spectrum expiry. | **CC0 1.0 Universal (Public Domain)** *(Mozilla Location Service documentation)*. | **Yes** (and commercial). | **Frozen (March/April 2024)** — increasingly stale. |
| **Measurement Lab (M-Lab) — NDT BigQuery dataset**<br>*Find via:* Google BigQuery public dataset `measurement-lab.ndt` (via Measurement Lab documentation). | Raw user speed tests (download, upload, min RTT, loss) annotated with **ASN** (maps to AIS/AWN, True, dtac, NT via RouteViews/CAIDA) and MaxMind GeoLite2 location. **Limitation:** Thai mobile CGNAT IPs cluster heavily in Bangkok, so GeoIP is **unreliable at district/hex level** for cellular; useful only for national/carrier-level sanity checks. | **CC0 1.0 Universal (Public Domain)** *(Measurement Lab data policy)*. | **Yes** (and commercial); citation requested. | Daily updates. |
| **NBTC Data Catalog & `data.go.th` (DGA)**<br>*Find via:* NBTC Data Catalog (`datacatalog.nbtc.go.th`, CKAN API `/api/3/action/datastore_search`), NBTC Data Portal (`dataportal.nbtc.go.th`), and Thailand Open Government Data Portal (`data.go.th`) searching `"4G Coverage"`, `"5G Coverage"`, `"USO Wrap"`, `"เน็ตประชารัฐ"`, `"โทรศัพท์เคลื่อนที่"`. | National/provincial 4G & 5G population coverage %, mobile subscriptions & traffic stats, and **USO Wrap / Net Pracharat** Zone-C rural public Wi-Fi/internet access points (CSV/XLSX/JSON). **Does NOT publish per-district/tambon carrier base-station GPS coordinates** (restricted for security/commercial reasons; formal requests go to `tdc@nbtc.go.th` or `uso@nbtc.go.th`). | **DGA Open Government License** or dataset-specific CC/Open Data terms *(check per-dataset metadata tag on `data.go.th` / CKAN — `UNVERIFIED`)*. | **Yes** (verify non-commercial/attribution tag per dataset). | Quarterly / annual (varies by bureau; `UNVERIFIED` latest release date). |
| **Cloudflare Radar API**<br>*Find via:* Cloudflare Radar developer docs (`radar.cloudflare.com`, REST API by country `TH` and carrier ASN). | Country/ASN-level internet speed, latency, traffic trends, outages, IPv6/protocol metrics. Too coarse for district/hex maps; useful only for macro carrier health context. | **CC BY-NC 4.0** *(Cloudflare Radar API terms)*. | **Yes** (non-commercial only, with attribution); **No** for commercial. | Near real-time / hourly. |
| **UNICEF–ITU Giga Maps**<br>*Find via:* Giga Maps portal (`maps.giga.global`, filter Thailand). | Georeferenced school locations and school internet connectivity status/speeds (mostly fixed/rural school links, not mobile carrier-separated). | **Open Data** *(UNICEF–ITU Giga open-data policy; verify exact dataset license — `UNVERIFIED`)*. | **Yes** (attribution required). | Periodic updates (`UNVERIFIED` Thailand refresh cadence). |
| **Academic & GIS repositories (Stanford Digital Repository, Harvard Dataverse, Zenodo, ThaiJO, IEEE Xplore, Kaggle)**<br>*Find via:* Search *"Thailand Mobile Coverage Explorer"* (Stanford Digital Repository), *"4G/5G Thailand QoS"* (IEEE Xplore / ThaiJO), or HDX/GADM Thai district boundaries joined with open tiles. | One-off GeoTIFF coverage rasters (e.g., Stanford *Thailand Mobile Coverage Explorer*) and localized QoS drive-test studies (e.g., Bangkok mass transit lines or hospital zones). Rarely nationwide, multi-carrier, or maintained. | Varies by deposit (CC BY / CC BY-NC / restricted academic — check each item; `UNVERIFIED`). | Depends on dataset; usually yes for non-commercial research. | Static / snapshot (often 2–5+ years old). |
| **Meta Data for Good (Connectivity / Population datasets)**<br>*Find via:* Humanitarian Data Exchange (HDX) or Meta Data for Good partner portal. | High-resolution population density, Relative Wealth Index, and commuting maps — helpful as population weights, not RF tower data. | **Controlled / non-commercial partner terms** (not open CC license; requires institutional/agreement access). | **Restricted** (not for general public commercial/open redistribution without approval). | Periodic snapshots. |
| **Carrier official coverage maps (AIS 5G, True 5G / One Network, my by NT 700 MHz)**<br>*Find via:* AIS 5G coverage page, True 5G network page, my by NT coverage checker. | Proprietary interactive web viewers (marketing coverage polygons/dropdowns). **No public KML, GeoJSON, vector-tile, or developer APIs** are published. | **Proprietary copyright & ToS** (forbids scraping/redistribution). | **No** — cannot ingest tiles/polygons; link out only. | Updated periodically by carriers. |
| **CellMapper, nPerf, Opensignal, GSMA Mobile Coverage Maps**<br>*Find via:* Respective web maps / enterprise B2B portals. | Highest-quality crowdsourced/commercial carrier-separated 2G/3G/4G/5G maps, exact eNodeB/gNodeB sectors (CellMapper), and experience scores. | **Proprietary / Commercial.** CellMapper explicitly bans commercial use and scraping/redistribution; nPerf, Opensignal, and GSMA require paid B2B data licenses. | **No** — cannot scrape or redistribute in the web app; link out only. | Continuous / quarterly. |

### Practical takeaway for Section (A)
No open dataset matches CellMapper or nPerf on carrier-separated Thai 5G RF precision. The **only legally usable, fresh open additions** to OpenCelliD today are: **(1) OpenStreetMap communication masts** (sparse operator tags, free ODbL), **(2) beaconDB** (CC0, check Thailand row count first), **(3) NBTC Data Catalog / CKAN** (provincial/national stats + USO rural points), and **(4) M-Lab NDT** (CC0, national carrier sanity checks only due to CGNAT GeoIP). For real per-hex calibration beyond OpenCelliD, **opt-in anonymous user field checks** (Milestone 4) remain the highest-leverage data source.

---

## (B) Additional Package Catalogue Sources

### 1. NBTC Tariff & Statistics Portals
- **NBTC ProCheck (`โปรเช็ค`)** — *Office of the NBTC consumer mobile & broadband promo comparison web/app* (find via `procheck.nbtc.go.th` or App Store / Play Store "NBTC ProCheck").
  - Contains carrier-filed mobile (prepaid/postpaid) and fixed broadband plans with filters by price, GB, voice minutes, and carrier.
  - **Limitation:** Consumer UI only — **no public JSON/CSV API**; real-time promo freshness vs carrier sites in 2026 is `UNVERIFIED`. Useful as a manual cross-check.
- **NBTC Data Catalog (`datacatalog.nbtc.go.th`)** — *NBTC CKAN Open Data portal* (query via CKAN Action API `/api/3/action/datastore_search` or CSV/XLSX downloads).
  - Contains *Domestic Mobile Phone Average Service Tariffs* (average THB/min, THB/MB), **not** individual retail promo cards. Useful for market sanity checks, not plan rows.

### 2. Carrier Sitemaps, Portals & Structural Notes
- **Sitemaps (`robots.txt` / `/sitemap.xml`)** *(check directly on `ais.th`, `true.th`, `dtac.co.th`, `mybynt.com` — specific sub-sitemap paths like `sitemap-package.xml` are `UNVERIFIED` until fetched live)*:
  - Fetching each carrier's `robots.txt` and `sitemap.xml` is the cleanest legal way for Claude to discover real 200-OK package page URLs without guessing paths.
- **Carrier portal quirks to expect during extraction:**
  - **AIS (`ais.th`):** Public HTML pages work for flagship postpaid campaigns (e.g., `5g-max-experience`), while many prepaid add-ons live inside the `myAIS` app or JS-rendered store pages.
  - **True (`true.th`, `package.true.th`, `store.true.th`):** `package.true.th` renders add-ons dynamically; many tiers sit behind category tabs/filters rather than the landing HTML.
  - **dtac (`dtac.co.th`):** Post-merger redirects push many prepaid/postpaid pages toward merged True–dtac portals.
  - **NT (`mybynt.com`, `ntplc.co.th`):** Most plan pricing/speed tables are embedded as **infographic images (JPEG/PNG)** while HTML text only carries legal terms and per-MB NBTC disclosures; extracting NT plans requires reading the page images.

### 3. Thai MVNOs & MNO Digital Sub-Brands (2025–2026 Reality)
Thailand's independent consumer MVNO sector **largely collapsed in mid-2025** after National Telecom's (NT) 850 / 2100 / 2300 MHz spectrum expired in August 2025 *(Bangkok Post; Wikipedia Thailand MVNO list; Feels Telecom shutdown notices; Post Today)*:
- **Shut down / pivoted (do NOT include):**
  - **Feels Telecom (Feels):** Ceased operations following NT's Aug 2025 spectrum expiry.
  - **redONE Thailand:** Operations halted/suspended after NT wholesale collapse.
  - **i-Kool (Loxinfo):** Phased out / shut down.
  - **Penguin SIM (The WhiteSpace):** Scaled down domestic consumer MVNO plans and pivoted to international travel eSIM / IoT (*Penguin+*).
- **Active MNO digital sub-brands & NT (HIGH VALUE to add to catalogue):**
  - **GOMO by AIS** (*find via:* `gomo.th` / AIS Online Store "GOMO by AIS" / `myAIS` app) — 100% digital AIS sub-brand on AIS's 5G/4G network; offers no-expiry data packs, yearly *Go More* packs (~2,799 THB/yr), and low-cost ~299 THB/mo 5G plans. Clean budget tier on AIS's network.
  - **FINN MOBILE** (*find via:* `finnmobile.io`, operated by True Move H Universal Communication / TUC) — 100% digital no-contract sub-brand on True's merged network; publishes clean, transparent monthly tiers (e.g., 299 / 359 / 759 THB) with a 20 Mbps unlimited speed toggle. Very easy for Claude to extract cleanly.
  - **my by NT** (*find via:* `mybynt.com`) — Active state-owned mobile brand on 700 MHz + AIS AWN roaming (keep under `NT`, reading plan banners/images).

### 4. Secondary Price-Comparison & Deal Sources (Cross-Check Only — Never Use as `source_url`)
- **CheckRaka (`checkraka.com`)** — Thai comparison portal with structured AIS/True/dtac monthly & prepaid tables (good for spotting current campaign names to look up on carrier sites).
- **DroidSans / SpecPhone / iPhoneMod** — Thai tech portals publishing roundups of new MNP, 5G, GOMO, and FINN MOBILE promos.
- **Pantip (`ห้องมาบุญครอง`)** — Best source for checking whether advertised promos have hidden conditions, FUP catches, or active USSD/MNP retention offers.
- **Shopee & Lazada Official Carrier Flagship Stores** (*AIS Official Store, True Official Store, dtac Official Store, NT Official*) — Where Thailand's popular annual prepaid *Sim Thep* (`ซิมเทพ`) and router+SIM bundles are actually priced and sold (note: separate third-party dealers sell grey/bulk dealer SIMs whose prices fluctuate daily).

---

## (C) Mobile Data Usage per Activity & Thai Monthly Benchmarks

### 1. Data Consumption & Speed Needed per Activity

| Activity / App | Data used (GB / hour) | Speed needed (Mbps) | Latency / notes & Sources |
| :--- | :--- | :--- | :--- |
| **LINE — Chat / stickers / photos** | **0.03 – 0.06 GB/hr** (30–60 MB) | **1 – 2 Mbps** | Very light text/image traffic *(General telecom/eSIM benchmarks; LINE Help Center notes calls/media use mobile data)*. |
| **Facebook — Standard feed (text/photos)** | **0.10 – 0.30 GB/hr** (100–300 MB) | **2 – 4 Mbps** | Rises to **0.50 – 1.0 GB/hr** with continuous autoplay video / Facebook Live *(eSIM/telecom data benchmarks)*. |
| **Instagram — Mixed Feed, Stories & Reels** | **0.30 – 0.70 GB/hr** (300–700 MB) | **4 – 10 Mbps** | Heavy continuous Reels or Live spikes to **1.0 – 1.5 GB/hr** *(eSIM/telecom data benchmarks)*. |
| **TikTok — Continuous short video** | **0.80 – 1.0 GB/hr** (default)<br>**~0.36 GB/hr** (Data Saver) | **4 – 10 Mbps** | Preloads next videos aggressively; biggest hidden data burner for Thai social users *(eSIM/telecom benchmarks; TikTok Data Saver docs)*. |
| **YouTube (mobile) — 480p SD** | **0.30 – 0.80 GB/hr** (avg ~0.5) | **~1.1 Mbps** | *YouTube Help Center (System requirements)* for Mbps; *telecom/eSIM benchmarks* for GB/hr (varies by 30 vs 60 fps). |
| **YouTube (mobile) — 720p HD** | **0.80 – 1.8 GB/hr** (avg ~1.2) | **~2.5 Mbps** | *YouTube Help Center* for Mbps; *telecom/eSIM benchmarks* for GB/hr. |
| **YouTube (mobile) — 1080p Full HD** | **1.5 – 3.0 GB/hr** (avg ~2.0–2.5) | **~5.0 Mbps** | *YouTube Help Center* for Mbps (4K needs ~20 Mbps); *telecom/eSIM benchmarks* for GB/hr. |
| **Netflix — Mobile presets & SD/HD/FHD** | **Mobile Save Data:** ~0.17 GB/hr (1 GB / 6 hrs)<br>**Mobile Auto:** ~0.25 GB/hr (1 GB / 4 hrs)<br>**SD / Medium (480p):** up to **0.70 GB/hr**<br>**HD / High (1080p):** up to **3.0 GB/hr** | **480p / 720p HD:** **3+ Mbps**<br>**1080p Full HD:** **5+ Mbps**<br>*(4K UHD: 15+ Mbps)* | *Netflix Help Center — "Internet connection speed recommendations"* & *"How to control how much data Netflix uses"*. |
| **LINE — Voice & Video Call** | **Voice:** 0.018 – 0.03 GB/hr (18–30 MB)<br>**Video:** **0.30 – 0.50 GB/hr** (300–500 MB) | **Voice:** 0.03 – 0.1 Mbps<br>**Video:** **0.5 – 1.5 Mbps** | *LINE Help Center* (confirms mobile data usage); per-minute figures from independent Thai/Japanese carrier & LINE user measurements (`UNVERIFIED` by LINE directly). |
| **Zoom (1:1 & Group Video)** | **Audio:** 0.03 – 0.07 GB/hr<br>**1:1 SD–720p:** 0.54 – 1.08 GB/hr<br>**Group 720p HD:** **1.35 – 1.98 GB/hr**<br>**1080p HD:** **2.4 – 3.1 GB/hr** | **1:1 720p:** 1.2 / 1.2 Mbps (up/down)<br>**Group 720p:** **2.6 up / 1.8–4.0 down Mbps**<br>**1080p:** 3.8 / 3.8 Mbps | *Zoom Support — "Zoom system requirements: Bandwidth"* & combined up+down calculations *(eSIM/Zoom usage guides)*. |
| **Google Meet** | **Audio:** ~0.05 GB/hr<br>**SD / small group:** 0.40 – 1.0 GB/hr<br>**HD Group (720p/1080p):** **1.0 – 2.2 GB/hr** | **SD:** 0.6 up / 1.0 down Mbps<br>**720p:** **1.8 up / 2.6 down Mbps**<br>**1080p / large group:** 2.6–3.6 up / 3.2–6.0 down Mbps | *Google Workspace Help — "Prepare your network for Meet meetings"* & usage estimates. |
| **Microsoft Teams** | **Audio:** ~0.03 GB/hr<br>**Standard video:** 0.50 – 1.2 GB/hr<br>**HD group video:** **1.5 – 2.0+ GB/hr** | **P2P 720p:** 1.2 Mbps<br>**Group HD:** **1.0 – 2.0 Mbps** (up/down; higher for large gallery) | *Microsoft Learn — "Prepare your organization's network for Microsoft Teams"* & usage estimates. |
| **Online Mobile Games (RoV / PUBG Mobile / Free Fire)** | **Free Fire:** 0.02 – 0.03 GB/hr (20–30 MB)<br>**RoV (Arena of Valor):** 0.02 – 0.04 GB/hr<br>**PUBG Mobile:** 0.03 – 0.045 GB/hr (higher with voice chat) | **Min:** **3 Mbps down / 1 Mbps up**<br>**Recommended headroom:** **10 Mbps** | **Ping matters far more than Mbps:** **< 30 ms** ideal, **30–60 ms** good, **> 100 ms** severe lag. Note: **game patches/map updates** add **2–10+ GB/month** *(Ookla Speedtest gaming guide; gaming bandwidth measurements; `UNVERIFIED` official Garena/Tencent per-hour specs)*. |
| **Music Streaming (Spotify / Apple Music / YouTube Music)** | **Spotify:** 0.043 GB/hr (96 kbps Normal) to 0.144 GB/hr (320 kbps Very High); Lossless ~1 GB/hr<br>**Apple Music:** 0.03 GB/hr (Low) to 0.12 GB/hr (256 kbps AAC); Lossless 0.72–2.9 GB/hr<br>**YouTube Music:** 0.058 GB/hr (128 kbps) to 0.115 GB/hr (256 kbps audio-only); ~0.30+ GB/hr if video plays | **0.2 – 0.5 Mbps** (standard lossy)<br>**1.5 – 3+ Mbps** (Lossless / video) | *Spotify Support ("Audio quality")*; *Apple Support / Engadget Apple Music bitrate guides*; *YouTube Music settings*. |

### 2. Typical Thai Monthly Mobile Data Usage
- **Ericsson Mobility Report (2024–2026 Thailand highlights, via ThaiPR / BrandBuffet):**
  - 2024: **~33 GB / smartphone / month** (vs ~17 GB global average).
  - 2025: **34.4 – 36 GB / smartphone / month** (vs ~22 GB global average).
  - 2026: **~36+ GB / smartphone / month** (forecasting 56–58 GB by ~2030–2031).
- **AIS Financial Disclosures / MD&A (SEC Thailand & AIS Investor Relations, FY2025 & Q3 2026):**
  - FY2025 **Blended VOU:** **34.6 GB / data sub / month** (**Postpaid: 40.0 GB**, **Prepaid: 32.1 GB**).
  - Q3 2026 (9M26) **Blended VOU:** **38.2 GB / data sub / month**.
- **True Corporation:** Mirrors AIS at roughly **30 – 40 GB / user / month** blended *(estimated from industry context; exact True 2026 VOU breakdown is `UNVERIFIED`)*.
- **NBTC Data Catalog & DataReportal Digital Thailand:** ~99 million active mobile connections (>138% population penetration), ~95% internet penetration; mobile broadband is the primary internet connection for most Thai users.

### 3. Suggested Calibration for `web/src/lib/prefs.ts` (`ACTIVITIES`)
Comparing the current provisional rules in `prefs.ts` against the sourced benchmarks above:
- **`social` (LINE / Facebook / IG / TikTok):** Current `15 GB / 5 Mbps` is accurate for light/mixed social + LINE (~0.5–1 hr/day), though heavy TikTok/Reels users (~1.5 hrs/day) burn **35–45 GB/mo**. Suggested: **20–30 GB, 4–6 Mbps** (or `20 GB, 6 Mbps`).
- **`video` (YouTube / Netflix on phone):** Current `60 GB / 15 Mbps` over-specifies speed — both Netflix and YouTube official docs state **5 Mbps** is enough for 1080p Full HD (and 3 Mbps for 720p). Requiring `15 Mbps` wrongly eliminates 6–10 Mbps unlimited plans that stream mobile HD/FHD smoothly. Suggested: **40–60 GB** (~1.5 hrs/day at 720p–1080p), **5–10 Mbps** (e.g., `50 GB, 6 Mbps` or `10 Mbps`).
- **`work` (Zoom / Meet / Teams + browsing):** Current `40 GB / 20 Mbps` has a reasonable quota (1–1.5 hrs/workday of 720p group calls ≈ 30–45 GB/mo), but official Zoom/Meet/Teams HD requirements are **2–6 Mbps** (symmetric). Suggested: **40–50 GB, 10 Mbps** (safe headroom without eliminating solid 10–15 Mbps plans).
- **`gaming` (RoV / PUBG / Free Fire):** Gameplay itself uses **< 3 GB/mo**, while monthly updates/patches add **5–15 GB/mo**, and speed only needs **3–10 Mbps** (ping/stability is what matters). Current `20 GB / 20 Mbps` is high on Mbps; suggested: **15–20 GB, 10 Mbps** (and highlight latency in UI).
- **`home` (Replace home Wi-Fi / hotspot for multiple devices):** **Unlimited** (or ≥ 150–300 GB) and **20–50 Mbps** remains sound (note: consumer 5G Home Wi-Fi tariffs are rare in Thailand, so pair with unlimited/high-quota SIMs + router guidance).
