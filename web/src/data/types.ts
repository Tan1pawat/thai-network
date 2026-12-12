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

export interface Package {
  id: string
  carrier: CarrierId
  name: string
  category: PackageCategory
  price_thb: number
  max_speed_mbps: number
  data_type: 'unlimited' | 'capped'
  data_gb?: number
  tags: Usage[]
}
