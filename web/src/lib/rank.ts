import type { CarrierId, CellData, Package, Usage } from '../data/types'

// Phase 2 matching (plan section 5.2): signal gate → budget filter → 50/50 composite rank.

export const MIN_SCORE = 3.0

export interface RankOptions {
  budget: number
  usage: Usage | null
  minScore?: number
}

export interface RankedPackage {
  pkg: Package
  signal: number
  /** Speed per baht, scaled 0–1 against the best candidate. */
  value: number
  /** 0–1. */
  total: number
}

export function rankPackages(packages: Package[], cell: CellData, opts: RankOptions) {
  const minScore = opts.minScore ?? MIN_SCORE
  const signalOf = (c: CarrierId) => cell.carriers[c]?.score ?? 0
  const gated = (Object.keys(cell.carriers) as CarrierId[]).filter((c) => signalOf(c) < minScore)

  const candidates = packages.filter(
    (p) =>
      signalOf(p.carrier) >= minScore &&
      p.price_thb <= opts.budget &&
      (opts.usage === null || p.tags.includes(opts.usage)),
  )
  const perBaht = (p: Package) => p.max_speed_mbps / p.price_thb
  const bestPerBaht = Math.max(...candidates.map(perBaht), Number.EPSILON)

  const ranked: RankedPackage[] = candidates
    .map((pkg) => {
      const signal = signalOf(pkg.carrier)
      const value = perBaht(pkg) / bestPerBaht
      return { pkg, signal, value, total: 0.5 * (signal / 5) + 0.5 * value }
    })
    .sort((a, b) => b.total - a.total)

  return { ranked, gated }
}
