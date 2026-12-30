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
        // A server error is not "no data": it must show as an error and be tried again.
        if (r.status === 404) return {}
        if (!r.ok) throw new Error(`shard ${id}: HTTP ${r.status}`)
        if (!r.headers.get('content-type')?.includes('json')) return {}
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
    // each licence asks for a link to the source and to the licence, next to the map
    attribution: [
      'Cell tower data from <a href="https://opencellid.org" target="_blank" rel="noopener">OpenCellID</a>', '<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>',
      'Speeds: <a href="https://www.ookla.com/ookla-for-good/open-data" target="_blank" rel="noopener">Ookla Open Data</a>', '<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>',
      'Places: <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>', '<a href="/about.html">Changes and full credits</a>',
    ].join(' · '),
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
