import type { CellData, CoverageSpec, Package, Place } from './types'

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
}

export interface PlaceSource {
  search(query: string): Promise<Place[]>
}

export interface PackageSource {
  list(): Promise<Package[]>
}
