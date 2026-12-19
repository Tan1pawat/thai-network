// Dev-only harness (not imported by the app, so not in the build): run the real matching for many spots.
// Used from a headless browser against `pnpm dev`: import('/src/dev/coverageCheck.ts').then(m => m.check(points)).
import { latLngToCell } from 'h3-js'
import { packageSource, signalSource } from '../data'
import { resolveArea } from '../lib/area'
import { needsOf, type Prefs } from '../lib/prefs'
import { rankFor } from '../lib/rank'

const PROFILES: Record<string, Prefs> = {
  light: { uses: { social: 0 }, budget: 300 },
  typical: { uses: { social: 1, video: 0 }, budget: 500 },
  heavy: { uses: { social: 2, video: 1, calls: 0 }, budget: 800 },
  home: { uses: { home: 1 }, budget: 1200 },
}

export async function check(points: [number, number][]) {
  const pkgs = await packageSource.list()
  const out = []
  for (const [lat, lng] of points) {
    const area = await resolveArea(signalSource, latLngToCell(lat, lng, signalSource.resolution))
    const row: Record<string, unknown> = {
      lat,
      lng,
      carriers: Object.keys(area.cell.carriers).length,
      maxKm: Math.max(0, ...(['AIS', 'TRUE', 'DTAC'] as const).map((c) => area.carrierKm[c] ?? 999)),
      km: area.carrierKm,
      sig: Object.fromEntries(Object.entries(area.cell.carriers).map(([k, v]) => [k, +v!.score.toFixed(1)])),
      speedKm: area.speedKm,
    }
    for (const [name, p] of Object.entries(PROFILES)) {
      const r = rankFor(pkgs, area.cell, needsOf(p), p.budget)
      row[name] = r.ranked.length
      row[`${name}Top`] = r.ranked[0] ? `${r.ranked[0].pkg.carrier} ${r.ranked[0].pkg.name}` : `miss:${Object.keys(r.nearMiss).join('/')}`
      row.noSignal = r.noSignal
    }
    out.push(row)
  }
  return out
}

export async function explain(lat: number, lng: number, profile: keyof typeof PROFILES, n = 6) {
  const pkgs = await packageSource.list()
  const area = await resolveArea(signalSource, latLngToCell(lat, lng, signalSource.resolution))
  const p = PROFILES[profile]
  const r = rankFor(pkgs, area.cell, needsOf(p), p.budget)
  return {
    needs: needsOf(p),
    signal: Object.fromEntries(Object.entries(area.cell.carriers).map(([k, v]) => [k, +v!.score.toFixed(2)])),
    km: area.carrierKm,
    top: r.ranked.slice(0, n).map((x) => `${x.pkg.carrier} ${x.kind} ${x.pkg.name} cost ${x.cost.toFixed(0)} sig ${x.signal?.toFixed(2)} total ${x.total.toFixed(3)}`),
    aisBest: r.ranked.find((x) => x.pkg.carrier === 'AIS')?.pkg.name,
    aisRank: r.ranked.findIndex((x) => x.pkg.carrier === 'AIS'),
    count: r.ranked.length,
  }
}
