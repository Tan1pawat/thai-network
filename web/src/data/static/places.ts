import type { PlaceSource } from '../source'
import type { Place } from '../types'

// Offline place search over GeoNames (CC BY 4.0), exported by `uv run tnm-places` to public/data/places.json.
// Loaded on the first search; queries never leave the browser.

type Row = [th: string, en: string, province: number, lat: number, lng: number, kind: string, extra: string]

/**
 * Equally good matches: towns first. A province or district point is the middle of a big area (often forest or
 * mountains), so its signal says little about where people are; the town of the same name is what users mean.
 */
const KIND_RANK: Record<string, number> = { เมือง: 0, ตำบล: 1, เกาะ: 1, อำเภอ: 2, จังหวัด: 3 }
const MAX = 8

const norm = (s: string) => s.toLowerCase().replace(/[\s\-.]/g, '')

export function createStaticPlaceSource(base = `${import.meta.env.BASE_URL}data`): PlaceSource {
  let index: Promise<{ provinces: string[]; rows: Row[]; keys: string[][] }> | null = null
  const load = () =>
    (index ??= fetch(`${base}/places.json`)
      .then((r) => (r.ok ? r.json() : { provinces: [], places: [] }))
      .then((d: { provinces: string[]; places: Row[] }) => ({
        provinces: d.provinces,
        rows: d.places,
        // what a query is matched against: Thai name, English name, other names; plus the Thai name without its
        // admin prefix, so "บางรัก" ranks "เขตบางรัก" as a prefix match
        keys: d.places.map((p) => [p[0].replace(/^(จังหวัด|อำเภอ|ตำบล|เขต|แขวง|สนามบิน|ท่าอากาศยาน)/, ''), p[0], p[1], p[6]].map(norm)),
      }))
      .catch((e) => {
        index = null
        throw e
      }))

  return {
    async search(query) {
      const q = norm(query)
      if (!q) return []
      const { provinces, rows, keys } = await load()
      const hits: { i: number; score: number }[] = []
      for (let i = 0; i < rows.length; i++) {
        const k = keys[i]
        let score = -1
        if (k[0] === q || k[1] === q || k[2] === q) score = 0
        else if (k[0].startsWith(q) || k[1].startsWith(q) || k[2].startsWith(q)) score = 1
        else if (k.some((s) => s.includes(q))) score = 2
        if (score >= 0) hits.push({ i, score: score * 10 + (KIND_RANK[rows[i][5]] ?? 2) })
      }
      hits.sort((a, b) => a.score - b.score || rows[a.i][0].length - rows[b.i][0].length)
      return hits.slice(0, MAX).map(({ i }): Place => {
        const [th, en, p, lat, lng, kind] = rows[i]
        return { id: `gn${i}`, name_th: th || en, name_en: en, province: `${kind} · ${provinces[p] ?? ''}`, lat, lng }
      })
    },
  }
}
