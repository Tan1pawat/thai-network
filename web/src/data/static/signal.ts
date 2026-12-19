import { cellToParent } from 'h3-js'
import type { Region, SignalSource } from '../source'
import type { CellData } from '../types'

// Real data exported by the pipeline (`uv run tnm-export` → web/public/data):
//   coverage.pmtiles   hexagons for the map
//   cells/<res5>.json  details per hexagon, one file per H3 res-5 parent
const RES = 8
const SHARD_RES = 5

export function createStaticSignalSource(base = `${import.meta.env.BASE_URL}data`): SignalSource {
  const shards = new Map<string, Promise<Record<string, CellData>>>()
  let regional: Promise<Record<string, Region>> | null = null

  const shard = (id: string) => {
    let p = shards.get(id)
    if (!p) {
      p = fetch(`${base}/cells/${id}.json`).then((r) => {
        // No shard = no data anywhere in this area. Static hosts answer a missing file with 404,
        // or with index.html (SPA fallback): both mean "empty".
        if (r.status === 404 || !r.headers.get('content-type')?.includes('json')) return {}
        if (!r.ok) throw new Error(`shard ${id}: HTTP ${r.status}`)
        return r.json()
      })
      // a failed fetch should be retried next time, not cached
      p.catch(() => shards.delete(id))
      shards.set(id, p)
    }
    return p
  }

  return {
    resolution: RES,
    mock: false,
    attribution: 'Towers: OpenCelliD (CC BY-SA 4.0) + Mozilla Location Service archive (CC0) · Speeds: Ookla Open Data (CC BY-NC-SA 4.0) · Places: GeoNames (CC BY 4.0) · Scores are estimates',
    async getCoverage() {
      return { kind: 'vector', url: `pmtiles://${location.origin}${base}/coverage.pmtiles`, sourceLayer: 'coverage' }
    },
    async getCell(h3) {
      const cells = await shard(cellToParent(h3, SHARD_RES))
      return cells[h3] ?? null
    },
    async getRegion(res5) {
      regional ??= fetch(`${base}/regional.json`).then((r) => (r.ok ? r.json() : {}))
      regional.catch(() => (regional = null))
      return (await regional)[res5] ?? null
    },
  }
}
