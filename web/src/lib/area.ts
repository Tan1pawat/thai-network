import { cellToLatLng, cellToParent, greatCircleDistance, gridDisk, gridRingUnsafe } from 'h3-js'
import type { SignalSource } from '../data/source'
import type { CarrierId, CarrierSignal, CellData } from '../data/types'
import { CARRIER_IDS } from './carriers'

// Signal for a spot, filled in from nearby hexagons when the spot itself has no data.
// Each carrier is looked up separately: the nearest ring that has it wins.

/** How far the hexagon search looks, in km. Past this the coarse regional file (res 5, nearest data ≤ 200 km) is used. */
export const MAX_KM = 30
const REGION_RES = 5
/** Approximate centre-to-centre distance of H3 res-8 cells, in km. */
const RING_KM = 0.8

export interface AreaSignal {
  /** Merged view: exact cell values where present, nearby values otherwise (scores already reduced by distance). */
  cell: CellData
  /** km to where each carrier's value came from; 0 = this hexagon. Missing = nothing within MAX_KM. */
  carrierKm: Partial<Record<CarrierId, number>>
  /** km to the area speed used, null when none. */
  speedKm: number | null
  /** Carriers whose value comes from the coarse regional file (more than MAX_KM away). */
  regional: CarrierId[]
}

/**
 * A score measured km away says less about this spot: full value up to 3 km, 50% at MAX_KM, 30% from 200 km.
 * (Scores already include towers up to 6 km away, so nearby fallbacks stay meaningful for a few km.)
 */
export function distanceFactor(km: number) {
  if (km <= 3) return 1
  if (km <= MAX_KM) return 1 - (0.5 * (km - 3)) / (MAX_KM - 3)
  return Math.max(0.3, 0.5 - (0.2 * (km - MAX_KM)) / (200 - MAX_KM))
}

function ring(h3: string, k: number): string[] {
  try {
    return gridRingUnsafe(h3, k)
  } catch {
    // pentagon nearby (never in Thailand, but be safe): ring = disk(k) minus disk(k-1)
    const inner = new Set(gridDisk(h3, k - 1))
    return gridDisk(h3, k).filter((c) => !inner.has(c))
  }
}

export const emptyCell = (h3: string): CellData => ({
  h3_index: h3,
  area_avg_dl_mbps: null,
  area_avg_latency_ms: null,
  area_tests: null,
  carriers: {},
})

export async function resolveArea(source: SignalSource, h3: string, maxKm = MAX_KM): Promise<AreaSignal> {
  const exact = await source.getCell(h3)
  const carriers: Partial<Record<CarrierId, CarrierSignal>> = { ...(exact?.carriers ?? {}) }
  const carrierKm: Partial<Record<CarrierId, number>> = {}
  for (const c of Object.keys(carriers) as CarrierId[]) carrierKm[c] = 0
  let speed = exact?.area_avg_dl_mbps ?? null
  let latency = exact?.area_avg_latency_ms ?? null
  let speedKm: number | null = speed === null ? null : 0
  const origin = cellToLatLng(h3)

  const maxK = Math.ceil(maxKm / RING_KM)
  for (let k = 1; k <= maxK; k++) {
    const missing = CARRIER_IDS.filter((c) => !(c in carriers))
    if (missing.length === 0 && speed !== null) break
    const cells = (await Promise.all(ring(h3, k).map((c) => source.getCell(c)))).filter((c): c is CellData => !!c)
    if (cells.length === 0) continue
    const km = (c: CellData) => greatCircleDistance(origin, cellToLatLng(c.h3_index), 'km')

    for (const id of missing) {
      // best score in this ring for that carrier
      let best: { s: CarrierSignal; km: number } | null = null
      for (const c of cells) {
        const s = c.carriers[id]
        if (s && (!best || s.score > best.s.score)) best = { s, km: km(c) }
      }
      if (best) {
        carriers[id] = { ...best.s, score: best.s.score * distanceFactor(best.km) }
        carrierKm[id] = Math.round(best.km * 10) / 10
      }
    }
    if (speed === null) {
      const withSpeed = cells.filter((c) => c.area_avg_dl_mbps !== null)
      if (withSpeed.length > 0) {
        const tests = (c: CellData) => c.area_tests ?? 1
        const total = withSpeed.reduce((s, c) => s + tests(c), 0)
        speed = withSpeed.reduce((s, c) => s + (c.area_avg_dl_mbps ?? 0) * tests(c), 0) / total
        const lat = withSpeed.filter((c) => c.area_avg_latency_ms !== null)
        latency = lat.length ? lat.reduce((s, c) => s + (c.area_avg_latency_ms ?? 0), 0) / lat.length : null
        speedKm = Math.round(Math.min(...withSpeed.map(km)) * 10) / 10
      }
    }
  }

  // still missing: the coarse regional fill
  const regional: CarrierId[] = []
  const region = source.getRegion ? await source.getRegion(cellToParent(h3, REGION_RES)) : null
  if (region) {
    for (const id of CARRIER_IDS) {
      const r = region[id]
      if (id in carriers || !r) continue
      const km = Math.max(r[1], MAX_KM)
      carriers[id] = { score: r[0] * distanceFactor(km), nearest_tower_m: km * 1000, towers_nearby: 0, has_5g: false }
      carrierKm[id] = km
      regional.push(id)
    }
    if (speed === null && region.dl) {
      speed = region.dl[0]
      speedKm = region.dl[1]
    }
  }

  return {
    regional,
    cell: { h3_index: h3, area_avg_dl_mbps: speed, area_avg_latency_ms: latency, area_tests: exact?.area_tests ?? null, carriers },
    carrierKm,
    speedKm,
  }
}
