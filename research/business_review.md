# Business & Product Review — Thailand Signal & ISP Advisor

Date: 2026-12-12  
Scope: License compliance, Thai telecom market structure, competitors, onboarding/product assessment, legal risks, and prioritized actions.  
Note: Search results hide raw URLs; sources are named by organization and document title. Items not directly verified against primary legal/registry text are marked `UNVERIFIED`.

---

## 1. Data Licenses & Monetization Limits

| Source | License | Commercial use? | Key duties |
| :--- | :--- | :--- | :--- |
| **Ookla Open Data** | CC BY-NC-SA 4.0 *(Ookla Open Data GitHub README)* | **No** | Attribution + ShareAlike (`CC BY-NC-SA 4.0`) + strictly NonCommercial. |
| **OpenCelliD** | CC BY-SA 4.0 *(OpenCelliD / Unwired Labs license page)* | **Yes** | Visible attribution + indicate changes + ShareAlike (`CC BY-SA 4.0`) on derived datasets. |
| **OpenFreeMap / OSM / MapLibre** | ODbL (OSM data), MIT (styles), BSD-3 (MapLibre) *(OpenFreeMap docs; OpenStreetMap Foundation ODbL)* | **Yes** | Display `OpenFreeMap © OpenMapTiles Data from OpenStreetMap` (automatic in MapLibre default control). |

### What may and may not be done
- **With Ookla Open Data included (current build):** **No monetization is allowed.** Under *Creative Commons BY-NC-SA 4.0 legal code (Section 1(k))*, "NonCommercial" means *"not primarily intended for or directed towards commercial advantage or monetary compensation."* Display ads (e.g., AdSense), carrier/Shopee affiliate links, paid/pro features, sponsorships, and selling exported data all violate the NC clause *(Creative Commons NC interpretation; Ookla Open Data terms)*.
- **Commercial path:** Either **remove Ookla Open Data completely** from the pipeline and exported files before adding ads/affiliates/paid features, or buy a commercial *Ookla Speedtest Intelligence* license *(Ookla Open Data GitHub README)*.
- **With OpenCelliD only:** Ads, affiliate links, paid features, and even selling access to the service are permitted under *Creative Commons BY-SA 4.0 legal code*, **provided** you meet attribution and ShareAlike duties.

### Attribution & ShareAlike on exported hexagon scores
- **License conflict warning:** Combining `CC BY-SA 4.0` (OpenCelliD) and `CC BY-NC-SA 4.0` (Ookla) into a single derived formula (**Adaptation**) is **legally incompatible** *(Creative Commons license compatibility guidelines)*. Keeping them as separate, unmixed fields (`carriers` vs `area_avg_dl_mbps`) in one JSON shard acts as a **Collection**, which is allowed **only for non-commercial use** (the NC clause infects the entire collection).
- **ShareAlike scope:** Exported `coverage.pmtiles` and `cells/<res5>.json` shards derived from OpenCelliD are adapted databases, so those exported files must be offered under **CC BY-SA 4.0** (or **CC BY-NC-SA 4.0** for the Ookla speed fields if kept in a non-commercial build), with no DRM/technical blocks preventing reuse *(Creative Commons BY-SA 4.0 legal code; OpenCelliD license guide)*. Your frontend React/TypeScript source code does not have to be CC BY-SA.
- **Required on-screen credits:** Place visible credits next to the map and in an About/Data drawer:
  - OpenCelliD: *"Cell tower data from OpenCelliD (CC BY-SA 4.0); modified into H3 hexagon signal estimates."*
  - Ookla (while used non-commercially): *"Based on analysis by Ookla of Speedtest Intelligence® open data (CC BY-NC-SA 4.0); aggregated to H3 hexagons."*
  - Base map: *"OpenFreeMap © OpenMapTiles Data from OpenStreetMap (ODbL)."*

---

## 2. Thai Market: True–dtac Merger, NT Transition & MNC Mapping

### Should the app show TRUE and DTAC separately?
- **Network reality:** True Corporation and dtac merged in Feb/Mar 2023 and announced **100% completion of their "One Network" (Single Grid) integration in late 2025** *(True Corporation press releases; Developing Telecoms; Light Reading)*. Both brands now share unified towers and pooled spectrum (700 / 2300 / 2600 MHz + 2025 auction spectrum), while remaining **two separate retail brands** with different packages and pricing.
- **Implication for the app:**
  - **Signal score:** **Combine True + dtac towers into one radio network score (`True / dtac`)**, or show the merged score for both brands. Scoring `TRUE` (2,577 OpenCelliD sites) and `DTAC` (1,080 sites, 0 5G rows) separately currently tells users dtac has worse signal and no 5G — which is factually wrong after Single Grid completion.
  - **Packages:** **Keep True and dtac separate** in package cards and filters, because retail plans, pricing, and perks still differ by brand.

### NT (National Telecom) spectrum shift — major data caveat
- NT's legacy **850 MHz, 2100 MHz, and 2300 MHz** spectrum rights expired on **August 3–4, 2025** *(Bangkok Post; NT official migration notices)*.
- NT (`my by NT`) migrated mobile customers onto **700 MHz** (licensed until March 2036) plus **nationwide roaming / network sharing with AIS (AWN)** *(NT press releases; Bangkok Post; Light Reading)*.
- **Implication:** Most of OpenCelliD's 386 NT sites (`520-00`, `520-15`, `520-47`) are legacy pre-expiry 850/2100 MHz towers. Scoring NT from those old sites misrepresents actual 2026 `my by NT` coverage (which largely tracks 700 MHz + AIS AWN roaming). Label NT signal estimates with a prominent caveat until calibrated with 2026 field data.

### Thailand MCC `520` MNC Mapping
*(Sources: ITU E.212 / Wikipedia "Mobile network codes in ITU region 5xx"; MCC-MNC Lookup registries; CellMapper Thailand logs)*

| MNC | Operator / Brand | Role & Recommendation |
| :--- | :--- | :--- |
| `520-00` | CAT Telecom / NT (`my by CAT`) / historical TrueMove H 850 MHz sharing | Legacy 850 MHz (expired Aug 2025). Verify whether active 2026 OpenCelliD rows are stale (`UNVERIFIED`). |
| `520-01` | AIS (legacy GSM/UMTS 900) | Map to `AIS` (legacy). |
| `520-03` | AWN (AIS primary 3G/4G/5G) | Map to `AIS` (primary). |
| `520-04` | Real Future (TrueMove H primary 3G/4G/5G) | Map to `TRUE` (or merged `TRUE/DTAC` radio grid). |
| `520-05` | DTN (dtac TriNet primary 3G/4G/5G) | Map to `DTAC` (or merged `TRUE/DTAC` radio grid). |
| `520-09` | **Royal Thai Police** (private government LTE Band 26 network) | **Keep excluded** (non-commercial public safety network). |
| `520-15` | TOT / NT Mobile (legacy UMTS 2100) | Legacy NT (2100 MHz expired Aug 2025); keep caveat on NT. |
| `520-18` | Total Access Communication (legacy dtac) | Map to `DTAC` / merged `TRUE/DTAC` (legacy). |
| `520-19` | **Unassigned / reserved** in ITU/NBTC public lists; occasionally logged in CellMapper/OpenCelliD as legacy/merger or virtual network artifact | **Keep excluded** (`UNVERIFIED` — no confirmed public commercial carrier assignment in ITU/NBTC lists). |
| `520-23` | DPC (AIS legacy GSM 1800, inactive) | Exclude or legacy `AIS`. |
| `520-47` | TOT / NT Mobile (secondary NT code) | Map to `NT` (check if active on 700 MHz, `UNVERIFIED`). |
| `520-99` | True Move Co. (legacy GSM 1800) | Legacy `TRUE`. |

---

## 3. Competitors & Differentiation

| Competitor | What it does well | Gap / weakness |
| :--- | :--- | :--- |
| **nPerf** *(nPerf coverage & bitrate maps)* | Best free interactive street-level carrier coverage & speed maps in Thailand (2G/3G/4G/5G per carrier). | No package database, no budget/usage matching, cluttered ad-heavy UI. |
| **Opensignal** *(Opensignal Thailand Mobile Network Experience reports & app)* | Strongest independent experience metrics (video, 5G availability, consistency) + in-app maps. | National/regional awards; no local Thai package matching or VAT-normalized pricing. |
| **Ookla Speedtest Maps** *(Ookla Speedtest app)* | Huge test volume, 5G coverage overlays, brand trust. | No Thai package comparison; carrier-level maps sit inside app/enterprise tools. |
| **CellMapper** *(CellMapper crowd map)* | Exact eNodeB/gNodeB towers, bands (n28/n41/n78), real sector polygons. | Hardcore RF enthusiast UX; zero consumer guidance or plans. |
| **Carrier maps** *(AIS / True / dtac / my by NT)* | Official 5G/700 MHz claims. | Optimistic marketing polygons; never compares rivals. |
| **NBTC `ProCheck`** *(NBTC official promo comparison app/web)* | Official tariff database covering mobile & fixed broadband. | No location/signal awareness; dated UX; real-time completeness in 2026 is `UNVERIFIED`. |
| **CheckRaka, Priceza, Pantip, Reddit** *(Thai review/forum portals)* | Real deal hunting, hidden MNP/"win-back" promos, annual *Sim Thep* tips. | Fragmented text threads; no map, no structured FUP/VAT comparison, high search effort. |

### What makes this app worth using?
- **Do NOT try to out-map nPerf or CellMapper on raw RF accuracy** — OpenCelliD cannot beat their active crowdsourced drive-test maps.
- **Win on the decision bridge:** *"At my exact condo/house/office, which carrier actually works well, and what is the cheapest plan (incl. 7% VAT, FUP, and real speed cap) that fits how I use data?"* Nobody in Thailand combines **spot-level signal + transparent VAT-included & FUP-aware package comparison** in one clean 30-second flow.

---

## 4. Product & Onboarding Review + First Users

### Is the new onboarding → spot-ranked packages flow a sound product?
**The UX concept is sound** — starting with 4 concrete questions (device/billing → activities → budget → location) gives regular users an immediate answer instead of dumping them onto a technical hex map, and privacy messaging ("coordinates stay in your browser") is a strong trust signal.

**However, four product/data issues must be fixed before launch or users will distrust the recommendations:**
1. **"5G Home Wi-Fi" is a dead-end category in Thailand right now:** Onboarding gives "เน็ตบ้าน 5G" (5G Home Wi-Fi) equal billing with "Phone SIM" and caps the budget slider at 1,500 THB/month. Yet Task 1 showed Thai carriers **do not sell consumer monthly 5G Home Wi-Fi tariffs** (AIS sells 6,490–9,490 THB CPE routers + prepaid/yearly SIMs; True/dtac 5G FWA is 1,299–1,799 THB excl. VAT SME-only on 24-month contracts; NT has none). Fix: reframe the home option as **"No-fiber home internet (SIM + 4G/5G Router)"** and match high-quota/unlimited SIMs + yearly SIMs (or hide "Home 5G" until residential fiber/router-SIM bundles are modeled properly).
2. **Hard signal gate (`score < 3.0`) + OpenCelliD bias produces false exclusions:** OpenCelliD is 58% AIS, has 0 5G rows for dtac/NT, and leaves 34% of Ookla test hexagons with no tower within 6 km (e.g., True Nimman = 0.7). Hard-dropping a carrier below `3.0` will falsely disqualify True/dtac/NT in suburbs and upcountry and make the app look biased toward AIS. Fix: **pool True + dtac towers**, soften the gate when tower data is sparse (show *"low tower data — verify on-site"* instead of hiding the carrier), and display confidence/tower-count clearly.
3. **Value ranking formula (`max_speed_mbps / monthlyCost`) breaks on real Thai plans:** Postpaid 5G plans advertise `1,000 Mbps` (theoretical peak) even on small 20 GB quotas, while high-value prepaid/Fixxy/yearly plans advertise `15–20 Mbps` (actual cap) with 60–100 GB or unlimited data. Dividing advertised speed by baht gives a 20 GB 1Gbps plan ~50× the value score of a 70 GB 20 Mbps plan at the exact same price. Fix: score value using **usable speed capped at user need (or log scale) + data headroom + post-FUP speed**, not raw `max_speed_mbps / baht`.
4. **Package maintenance bottleneck:** Carrier sites heavily use JS/apps/images and rotate promos monthly. Without an automated or community-flagged freshness workflow, stale prices destroy trust faster than imperfect signal scores.

### Who should the first users be?
- **Best beachhead segments (high pain, fixed location, price-sensitive):**
  1. **Renters & condo/dorm/house movers** checking which carrier works in a specific building/soi before signing a 12-month postpaid or buying a SIM router (especially new housing estates/condos before fiber is wired).
  2. **Upcountry & suburban remote workers / WFH users** looking for a reliable backup SIM or router-SIM setup where one carrier has a dead zone.
  3. **MNP switchers ("ย้ายค่าย") and *Sim Thep* (yearly SIM) buyers** on Pantip / Facebook groups who already compare VAT, FUP, and real value before switching.
- **Not ideal as first users:** Short-term international tourists (they buy 7–15 day airport eSIMs for nationwide travel, not single-spot monthly Thai plans).
- **Best early distribution & calibration loop:** Share in Thai condo/housing groups, Pantip (`มาบุญครอง`), and `r/Thailand` with an opt-in anonymous "Log your actual speed at this hex" button to collect M4 calibration data from real users in suburbs/upcountry.

---

## 5. Legal & Regulatory Risks (Thailand)

1. **Accuracy claims & defamation (High risk if wording is careless):**
   - Defamation in Thailand is a **criminal offense** under *Thai Criminal Code Sections 326 & 328* (publication online carries up to 2 years prison and/or 200,000 THB fine); honest, fact-based public commentary is protected as fair comment under *Section 329* *(Thai Criminal Code; Siam Legal / Thailand Law Online summaries)*.
   - *Computer Crime Act B.E. 2550 (amended B.E. 2560) Section 14(1)* targets false/forged computer data causing public or commercial damage (separate from ordinary defamation after the 2017 amendment, though still invoked in disputes) *(CCA B.E. 2560; law firm summaries)*.
   - *Consumer Protection Act B.E. 2522 Section 22* prohibits misleading or unsubstantiated comparative claims *(OCPB / Thailand CPA summaries)*.
   - **Mitigation:** Always frame outputs as **"Estimated score from open tower data (not measured signal)"**, keep the **"no tower data" ≠ "no signal"** wording everywhere, never say a carrier has "bad/dead signal", show sample size/last-updated dates, and link directly to the carrier's official page for final terms.
2. **Carrier trademarks & logos (Medium risk):**
   - *Thailand Trademark Act B.E. 2534* has **no broad US-style nominative fair use safe harbor** (only narrow good-faith description exceptions under *Section 47*), and graphic logos are also protected under Thai *Copyright Act* *(Chulalongkorn / LawPlus legal summaries)*.
   - **Mitigation:** **Never display official carrier logos** without written permission. Use plain text carrier names (`AIS`, `True`, `dtac`, `NT`) and generic/approximate accent colors only, plus a clear *"Independent tool — not affiliated with AIS, True, dtac, or NT"* disclaimer.
3. **Scraping carrier prices (Medium–High risk if bypassing blocks):**
   - *Computer Crime Act Sections 5 & 7* criminalize accessing computer systems or data protected by **specific technical access measures** (logins, tokens, CAPTCHAs, anti-bot walls) *(CCA B.E. 2550; ICJ / legal commentaries)*.
   - **Mitigation:** Never bypass logins, CAPTCHAs, or anti-bot protections; read only public pages respectfully (low frequency, honoring `robots.txt`) or curate manually from public promo pages / NBTC `ProCheck`.
4. **NBTC rules (Low risk for pure information site):**
   - Under the *Telecommunications Business Act B.E. 2544*, an NBTC license is required to provide or resell telecom services — a pure third-party comparison/information site that does not resell SIMs or operate telecom infrastructure generally does not need a telecom license *(TBA B.E. 2544 legal summaries; `UNVERIFIED` against NBTC internal advisories for affiliate SIM referral sites)*.
   - If later acting as a paid SIM reseller or agent, verify NBTC & SIM-registration KYC rules first.
5. **PDPA if collecting user speed tests (Manageable — design for true anonymity):**
   - Under *Thailand Personal Data Protection Act B.E. 2562 (Section 6)*, precise GPS coordinates, IP addresses, and device IDs that can single out a person are **Personal Data**, triggering privacy notice, consent, data-subject rights, and **cross-border transfer rules (Sections 28–29)** if stored on foreign servers like Cloudflare R2/D1 *(PDPA B.E. 2562; PDPC / DLA Piper / Baker McKenzie summaries)*.
   - **Key exemption:** Truly **anonymized** data (irreversibly impossible to identify a person) falls **outside PDPA scope** *(PDPA / PDPC guidance)*.
   - **Mitigation:** If adding a "Log my speed test" form: (a) convert GPS → **H3 res-8 hex (~0.73 km²) in the browser** and never transmit raw lat/lng; (b) strip/do not store client IP, user-agent fingerprints, cookies, or account IDs; (c) still show a plain-language privacy notice and keep a simple abuse rate-limit at the edge without logging IPs to the database.

---

## 6. Recommendations (Most Important First)

1. **Decide commercial vs non-commercial now — and decouple Ookla if monetizing:** Remove Ookla Open Data from exported shards/PMTiles before adding any ad, affiliate link, or paid feature (or budget for a commercial Ookla license). Add mandatory OpenCelliD (`CC BY-SA 4.0`), OSM (`ODbL`), and (if non-commercial) Ookla (`CC BY-NC-SA 4.0`) attributions immediately.
2. **Merge True + dtac for signal scoring, keep brands separate for packages:** Combine `520-04/99` and `520-05/18` into one unified radio score reflecting True Corporation's completed "One Network" Single Grid; keep `520-09` (Royal Thai Police) and `520-19` (unassigned) excluded; add a clear stale-data disclaimer on NT after its Aug 2025 spectrum expiry.
3. **Fix the ranking formula and soft-gate missing tower data:** Replace raw `max_speed_mbps / monthlyCost` with a cap-and-quota-aware value score (so 1 Gbps headline speeds don't crush 15–20 Mbps high-quota/yearly SIMs), and stop hiding carriers with sparse OpenCelliD coverage behind a hard `< 3.0` gate.
4. **Fix the "5G Home Wi-Fi" onboarding dead end:** Either reframe it as *"Home internet via SIM + 4G/5G Router"* (matching unlimited/yearly SIMs + noting router cost) or clearly flag that True/dtac/AIS 5G FWA plans are SME-only 24-month contracts above 1,299 THB excl. VAT.
5. **Protect legally before public launch:** Keep plain-text carrier names (no logos), add clear *"estimated from open tower data; not affiliated with carriers"* disclaimers, never scrape behind technical barriers, and if adding user speed-test logging, quantize GPS to H3 res-8 client-side with zero IP/device storage to stay outside PDPA personal-data scope.
6. **Launch to condo/house movers & WFH groups first, paired with field calibration:** Target Thai movers and Pantip/remote-work communities, collect anonymous hex-level field checks to calibrate OpenCelliD weights (especially suburbs/upcountry like Chiang Mai), and build a simple stale-price report button on package cards.
