import { cellToBoundary, cellToLatLng, gridDisk, latLngToCell } from 'h3-js'
import { CARRIER_IDS } from '../../lib/carriers'
import type { SignalSource } from '../source'
import type { CarrierId, CarrierSignal, CellData, CoverageCollection, CoverageProps } from '../types'

// MOCK: fake towers scattered around a few Thai cities, then scored per H3 cell with a
// stand-in for the Milestone 2 formula (tower proximity + tower density). Seeded, so the
// map looks the same on every load. Nothing here is real measurement data.

const RES = 8
const SEED = 520 // Thailand MCC
const NEARBY_M = 1500 // "towers nearby" radius, about k-ring 1–2 at res 8
const MAX_RANGE_M = 6000 // beyond this a carrier has no signal in the cell

interface Hub {
  name: string
  lat: number
  lng: number
  /** gridDisk radius in cells (res 8 cell ≈ 0.9 km across). */
  k: number
  spreadKm: number
  towers: Record<CarrierId, number>
}

const HUBS: Hub[] = [
  { name: 'Bangkok', lat: 13.7563, lng: 100.5018, k: 26, spreadKm: 9, towers: { AIS: 700, TRUE: 640, DTAC: 450, NT: 160 } },
  { name: 'Chiang Mai', lat: 18.7883, lng: 98.9853, k: 13, spreadKm: 5, towers: { AIS: 150, TRUE: 130, DTAC: 85, NT: 30 } },
  { name: 'Khon Kaen', lat: 16.4322, lng: 102.8236, k: 11, spreadKm: 4.5, towers: { AIS: 100, TRUE: 90, DTAC: 55, NT: 24 } },
  { name: 'Phuket', lat: 7.8804, lng: 98.3923, k: 13, spreadKm: 6, towers: { AIS: 140, TRUE: 120, DTAC: 90, NT: 20 } },
  { name: 'Hat Yai', lat: 7.0086, lng: 100.4747, k: 11, spreadKm: 4.5, towers: { AIS: 90, TRUE: 85, DTAC: 48, NT: 18 } },
  { name: 'Pai (rural)', lat: 19.3583, lng: 98.44, k: 9, spreadKm: 3, towers: { AIS: 6, TRUE: 3, DTAC: 1, NT: 0 } },
]

function mulberry32(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gaussian(rng: () => number) {
  const u = Math.max(rng(), 1e-9)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng())
}

/** Equirectangular distance in metres: fine at city scale. */
function distM(aLat: number, aLng: number, bLat: number, bLng: number) {
  const x = ((bLng - aLng) * Math.PI) / 180 * Math.cos(((aLat + bLat) / 2) * Math.PI / 180)
  const y = ((bLat - aLat) * Math.PI) / 180
  return Math.sqrt(x * x + y * y) * 6_371_000
}

const round1 = (n: number) => Math.round(n * 10) / 10

function build() {
  const rng = mulberry32(SEED)
  const cells = new Map<string, CellData>()

  for (const hub of HUBS) {
    const degLat = hub.spreadKm / 111
    const degLng = hub.spreadKm / (111 * Math.cos((hub.lat * Math.PI) / 180))
    const towers = Object.fromEntries(
      CARRIER_IDS.map((c) => [
        c,
        Array.from({ length: hub.towers[c] }, () => [hub.lat + gaussian(rng) * degLat, hub.lng + gaussian(rng) * degLng]),
      ]),
    ) as Record<CarrierId, number[][]>

    for (const h3 of gridDisk(latLngToCell(hub.lat, hub.lng, RES), hub.k)) {
      if (cells.has(h3)) continue
      const [lat, lng] = cellToLatLng(h3)
      const carriers: Partial<Record<CarrierId, CarrierSignal>> = {}
      let best = 0

      for (const c of CARRIER_IDS) {
        let nearest = Infinity
        let nearby = 0
        for (const [tLat, tLng] of towers[c]) {
          const d = distM(lat, lng, tLat, tLng)
          if (d < nearest) nearest = d
          if (d < NEARBY_M) nearby++
        }
        if (nearest > MAX_RANGE_M) continue
        const proximity = Math.exp(-nearest / 1800)
        const density = Math.min(nearby, 6) / 6
        const score = round1(5 * (0.65 * proximity + 0.35 * density))
        carriers[c] = { score, nearest_tower_m: Math.round(nearest), towers_nearby: nearby }
        best = Math.max(best, score)
      }
      if (best === 0) continue

      cells.set(h3, {
        h3_index: h3,
        area_avg_dl_mbps: round1(6 + best * 14 + rng() * 18),
        area_avg_latency_ms: Math.round(72 - best * 9 + rng() * 14),
        carriers,
      })
    }
  }

  const features: CoverageCollection['features'] = []
  for (const cell of cells.values()) {
    const props = { h3: cell.h3_index, best: 'AIS', bestScore: 0 } as CoverageProps
    for (const c of CARRIER_IDS) {
      const s = cell.carriers[c]?.score ?? 0
      props[c] = s
      if (s > props.bestScore) {
        props.best = c
        props.bestScore = s
      }
    }
    const ring = cellToBoundary(cell.h3_index, true)
    features.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } })
  }

  return { cells, coverage: { type: 'FeatureCollection', features } as CoverageCollection }
}

const latency = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function createMockSignalSource(): SignalSource {
  let data: ReturnType<typeof build> | null = null
  const get = () => (data ??= build())
  return {
    resolution: RES,
    mock: true,
    attribution: 'Signal data: MOCK (not real)',
    async getCoverage() {
      await latency(200)
      return { kind: 'geojson', data: get().coverage }
    },
    async getCell(h3) {
      await latency(160)
      return get().cells.get(h3) ?? null
    },
  }
}
