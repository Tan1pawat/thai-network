// Shapes shared by the mock and, later, the real static data (pipeline output).
// Matches the per-cell example in the project plan (section 4, Milestone 2).

export type CarrierId = 'AIS' | 'TRUE' | 'DTAC' | 'NT'

export interface LatLng {
  lat: number
  lng: number
}

export interface CarrierSignal {
  /** Estimated Signal Score, 0–5. */
  score: number
  nearest_tower_m: number
  towers_nearby: number
  /** A 5G (NR) site of this carrier within 1.5 km. */
  has_5g?: boolean
}

export interface CellData {
  h3_index: string
  /** Ookla, all carriers mixed. null when there are too few speed tests nearby. */
  area_avg_dl_mbps: number | null
  area_avg_latency_ms: number | null
  area_tests?: number | null
  /** A carrier is missing when no tower of it is known in range: "no tower data", not "no signal". */
  carriers: Partial<Record<CarrierId, CarrierSignal>>
}

/** Per-hexagon properties drawn on the map (0 = no tower data). */
export type CoverageProps = Record<CarrierId, number> & {
  h3: string
  best: CarrierId | ''
  bestScore: number
  /** 1 when Ookla has speed tests here (people do get a signal). */
  ook?: number
}

export type CoverageCollection = GeoJSON.FeatureCollection<GeoJSON.Polygon, CoverageProps>

/** How the map gets its hexagons: in-memory GeoJSON (mock) or a PMTiles vector source (real). */
export type CoverageSpec =
  | { kind: 'geojson'; data: CoverageCollection }
  | { kind: 'vector'; url: string; sourceLayer: string }

export interface Place {
  id: string
  name_th: string
  name_en: string
  province: string
  lat: number
  lng: number
}

export type PackageCategory = 'sim_monthly' | 'sim_yearly' | '5g_home_wifi'
export type Usage = 'streaming' | 'work_from_home' | 'gaming'

// Real catalogue: research/packages.json (agy), checked by research/check-packages.mjs, then
// pipeline `tnm-verify-packages` → src/data/packages.verified.json (what the app uses).
// Field meanings for whoever fills it in: research/packages.schema.json.
export interface Package {
  id: string
  carrier: CarrierId
  name: string
  category: PackageCategory
  billing?: 'prepaid' | 'postpaid'
  /** Per month, as the carrier prints it. For a yearly sim: total price / 12 (price_total_thb holds the real total). */
  price_thb: number
  /** false: price_thb is before 7% VAT (usual for postpaid). Absent = included. */
  vat_included?: boolean
  price_total_thb?: number
  /** Price after the promotion ends, per month. Absent when there is no promotion. */
  price_regular_thb?: number
  promo_ends?: string
  contract_months?: number
  /** Absent when the carrier prints no number ("5G full speed"). */
  max_speed_mbps?: number
  data_type: 'unlimited' | 'capped'
  /** capped: the quota. unlimited: full-speed quota before throttling (FUP), absent if none. */
  data_gb?: number
  /** Speed after the quota runs out. 0 = data stops. */
  throttle_mbps?: number
  has_5g?: boolean
  /** One-off fees, e.g. router or installation, in baht. */
  upfront_thb?: number
  tags: Usage[]
  source_url?: string
  /** YYYY-MM-DD: the day someone saw this offer on source_url. */
  checked_at?: string
  notes?: string
}
