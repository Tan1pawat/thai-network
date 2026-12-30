import type { CarrierId, CellData, CoverageSpec, Package, Place } from './types'

// The app only talks to these interfaces. Today they are backed by mocks (./mock);
// swap the implementations in ./index.ts when the pipeline produces real files.

export interface SignalSource {
  /** H3 resolution the data is stored at. */
  readonly resolution: number
  /** True for invented data. */
  readonly mock: boolean
  /** Credit line for the map. */
  readonly attribution: string
  /** Hexagons to paint on the map. */
  getCoverage(): Promise<CoverageSpec>
  /** Details for one hexagon. Real data: fetched from a JSON shard keyed by the H3 parent cell. */
  getCell(h3: string): Promise<CellData | null>
  /** Coarse fallback for a res-5 cell: per carrier (and 'dl' = area Mbps) [value, km to where it came from]. */
  getRegion?(res5: string): Promise<Region | null>
}

export type Region = Partial<Record<CarrierId | 'dl', [number, number]>>

export interface PlaceSource {
  search(query: string): Promise<Place[]>
  /** Start loading the index early (on focus / idle) without caring about the result. */
  prefetch?(): void
}

export interface PackageSource {
  /** true for the invented catalogue. */
  mock: boolean
  /** YYYY-MM-DD the real catalogue was last researched. */
  updated?: string
  list(): Promise<Package[]>
}
