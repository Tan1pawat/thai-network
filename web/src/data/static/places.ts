import type { PlaceSource } from '../source'
import type { Place } from '../types'
import { ALIASES } from './aliases'

// Offline place search over GeoNames (CC BY 4.0), exported by `uv run tnm-places` to public/data/places.json.
// Loaded on the first search; queries never leave the browser.

type Row = [th: string, en: string, province: number, lat: number, lng: number, kind: string, extra: string]

/**
 * Equally good matches: towns first. A province or district point is the middle of a big area (often forest or
 * mountains), so its signal says little about where people are; the town of the same name is what users mean.
 */
const KIND_RANK: Record<string, number> = { เมือง: 0, ตำบล: 1, เกาะ: 1, อำเภอ: 2, จังหวัด: 3 }
const MAX = 8
/** Longer queries are cut, not rejected: people paste addresses, and past a point the tail only adds noise. */
const MAX_QUERY = 80

const norm = (s: string) => s.toLowerCase().replace(/[\s\-.]/g, '')
const ADMIN_PREFIX = /^(จังหวัด|อำเภอ|ตำบล|เขต|แขวง|สนามบิน|ท่าอากาศยาน)/

/**
 * Places people mean when they type a short, common name. Ties between equally good matches go to these first:
 * name length alone made "ปะตง" (จันทบุรี) beat "ป่าตอง" for "Patong".
 */
const WELL_KNOWN = new Set(
  [
    'ป่าตอง', 'Patong', 'Patong Beach', 'ภูเก็ต', 'Phuket',
    'เชียงใหม่', 'Chiang Mai', 'พัทยา', 'Pattaya', 'Phatthaya',
    'หัวหิน', 'Hua Hin', 'กระบี่', 'Krabi', 'อ่าวนาง', 'Ao Nang',
    'เกาะสมุย', 'Ko Samui', 'สมุย', 'หาดใหญ่', 'Hat Yai',
    'ขอนแก่น', 'Khon Kaen', 'อุดรธานี', 'Udon Thani',
    'นครราชสีมา', 'Korat', 'โคราช', 'เชียงราย', 'Chiang Rai',
    'สุวรรณภูมิ', 'Suvarnabhumi', 'ดอนเมือง', 'Don Mueang',
    'อยุธยา', 'Ayutthaya', 'เกาะช้าง', 'Ko Chang', 'ปาย', 'Pai',
    'เขาใหญ่', 'Khao Yai', 'เกาะพะงัน', 'Ko Pha Ngan',
  ].map(norm),
)

interface Province {
  /** Normalised Thai and English names of the province. */
  keys: string[]
  /** Row of the province's main town (the town that carries the province name, else the one nearest its capital). */
  town: number
}

/** Bangkok is the one province whose GeoNames names are not the names people type. */
const bangkokExtras = ['กรุงเทพมหานคร', 'กรุงเทพ', 'bangkok', 'krungthep', 'กทม', 'bkk']

const buildProvinces = (provinces: string[], rows: Row[]): Province[] => {
  const out: Province[] = provinces.map((name) => ({
    keys: [norm(name.replace(ADMIN_PREFIX, '')), norm(name)],
    town: -1,
  }))
  const capital = provinces.map(() => ({ lat: Number.NaN, lng: Number.NaN }))

  // English province names come from the province row GeoNames exports for each province ("Changwat Chiang Mai").
  for (const r of rows) {
    if (r[5] !== 'จังหวัด' || !out[r[2]]) continue
    const en = norm(r[1].replace(/^changwat\s+/i, '').replace(/\s+province$/i, ''))
    if (en) out[r[2]].keys.push(en)
    capital[r[2]] = { lat: r[3], lng: r[4] }
  }
  const bkk = provinces.findIndex((n) => n.includes('กรุงเทพ'))
  if (bkk >= 0) out[bkk].keys.push(...bangkokExtras.map(norm))

  for (let p = 0; p < provinces.length; p++) {
    const base = norm(provinces[p].replace(ADMIN_PREFIX, ''))
    let town = -1
    let near = -1
    let nearDist = Infinity
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      if (r[2] !== p || r[5] !== 'เมือง') continue
      const t = norm(r[0])
      if (t === base || t === `เมือง${base}`) {
        town = i
        break
      }
      // no town carries the province name (Bangkok, abbreviated provinces): take the town nearest the capital
      const { lat, lng } = capital[p]
      const d = Number.isNaN(lat) ? 0 : (r[3] - lat) ** 2 + (r[4] - lng) ** 2
      if (d < nearDist) {
        near = i
        nearDist = d
      }
    }
    if (town < 0 && near >= 0) town = near
    if (town < 0) {
      // provinces with no town row at all: the province point itself stands in for the main town
      for (let i = 0; i < rows.length; i++) if (rows[i][2] === p) { town = i; break }
    }
    out[p].town = town
  }
  return out
}

interface Candidate {
  place: Place
  /** 0 exact, 1 prefix, 2 substring. */
  tier: number
  /** 0 for a curated alias (people mean it), 1 for a GeoNames row. */
  alias: number
  /** 0 the matched province's main town, 1 another place in that province, 2 elsewhere. */
  prov: number
  kind: number
  /** 0 when the name is on the well-known list. */
  boost: number
  len: number
}

export function createStaticPlaceSource(base = `${import.meta.env.BASE_URL}data`): PlaceSource {
  let index: Promise<{ provinces: string[]; rows: Row[]; keys: string[][]; meta: Province[] }> | null = null
  const load = () =>
    (index ??= fetch(`${base}/places.json`)
      .then((r) => (r.ok ? r.json() : { provinces: [], places: [] }))
      .then((d: { provinces: string[]; places: Row[] }) => ({
        provinces: d.provinces,
        rows: d.places,
        // what a query is matched against: Thai name, English name, other names; plus the Thai name without its
        // admin prefix, so "บางรัก" ranks "เขตบางรัก" as a prefix match
        keys: d.places.map((p) => [p[0].replace(ADMIN_PREFIX, ''), p[0], p[1], p[6]].map(norm)),
        meta: buildProvinces(d.provinces, d.places),
      }))
      .catch((e) => {
        index = null
        throw e
      }))

  /** Bangkok is split into เขต (districts) and แขวง (subdistricts); "อำเภอ/ตำบล" there reads wrong. */
  const label = (kind: string, province: string) => {
    if (province.includes('กรุงเทพ')) {
      if (kind === 'อำเภอ' || kind === 'เมือง') return `เขต · ${province}`
      if (kind === 'ตำบล') return `แขวง · ${province}`
    }
    return `${kind} · ${province}`
  }

  return {
    prefetch() {
      // Warm the index (public/data/places.json) while the user is still deciding what to type.
      void load().catch(() => {})
    },

    async search(query) {
      const q = norm(query.trim().slice(0, MAX_QUERY))
      // spaces, dashes, punctuation and emoji carry no name: nothing to search for, and no fetch either
      if (!q || !/[\p{L}\p{N}]/u.test(q)) return []
      const { provinces, rows, keys, meta } = await load()

      const provHits = new Set<number>()
      for (let p = 0; p < meta.length; p++) if (meta[p].keys.includes(q)) provHits.add(p)

      const cands: Candidate[] = []

      for (let i = 0; i < rows.length; i++) {
        const k = keys[i]
        let tier = -1
        if (k[0] === q || k[1] === q || k[2] === q) tier = 0
        else if (k[0].startsWith(q) || k[1].startsWith(q) || k[2].startsWith(q)) tier = 1
        else if (k.some((s) => s.includes(q))) tier = 2
        if (tier < 0) continue
        const [th, en, p, lat, lng, kind] = rows[i]
        const name = th || en
        cands.push({
          place: { id: `gn${i}`, name_th: name, name_en: en, province: label(kind, provinces[p] ?? ''), lat, lng },
          tier,
          alias: 1,
          prov: provHits.has(p) ? (meta[p].town === i ? 0 : 1) : 2,
          kind: KIND_RANK[kind] ?? 2,
          boost: WELL_KNOWN.has(norm(name)) || WELL_KNOWN.has(norm(en)) ? 0 : 1,
          len: name.length,
        })
      }

      for (let a = 0; a < ALIASES.length; a++) {
        const al = ALIASES[a]
        const k = [al.th, al.en, ...al.alt].map(norm).filter(Boolean)
        let tier = -1
        if (k.includes(q)) tier = 0
        else if (k.some((s) => s.startsWith(q))) tier = 1
        else if (k.some((s) => s.includes(q))) tier = 2
        if (tier < 0) continue
        cands.push({
          place: { id: `al${a}`, name_th: al.th, name_en: al.en, province: `ย่าน · ${al.province}`, lat: al.lat, lng: al.lng },
          tier,
          alias: 0,
          prov: 2,
          kind: 0,
          boost: 0,
          len: al.th.length,
        })
      }

      cands.sort(
        (a, b) =>
          a.tier - b.tier ||
          a.alias - b.alias ||
          a.prov - b.prov ||
          a.kind - b.kind ||
          a.boost - b.boost ||
          a.len - b.len,
      )

      // the same place can arrive twice (a GeoNames row and a curated alias): keep the better-ranked one
      const seen = new Set<string>()
      const out: Place[] = []
      for (const c of cands) {
        const key = `${norm(c.place.name_th)}|${norm(c.place.province.replace(/^[^·]*·\s*/, ''))}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push(c.place)
        if (out.length === MAX) break
      }
      return out
    },
  }
}
