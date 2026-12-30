import type { CarrierId, CellData, Package, PackageCategory } from '../data/types'
import type { Needs } from './prefs'

// Matching: plans that cover the user's data and speed needs within budget (incl. VAT), ranked by
//   45% signal of that network here + 40% price (cheapest candidate = 1) + 15% headroom over the needs.
// No carrier is hidden for a low score (scores are estimates from sparse tower data); low ones are flagged.

export const WEIGHTS = { signal: 0.45, price: 0.4, headroom: 0.15 }
/** Under this, a carrier's estimated signal is flagged as weak. */
export const WEAK_SCORE = 2.5
/** A network this good here makes plans on a weak network a poor choice, however cheap. */
export const STRONG_SCORE = 3.5
/** Networks within this of the best one count as "as good" for the strongest-network suggestion. */
const SAME_BAND = 0.5
/** Used when there is no signal data near the spot at all. */
const NEUTRAL_SCORE = 2.5

export type PlanKind = 'postpaid' | 'prepaid' | 'yearly'
export const KINDS: { id: PlanKind; th: string; en: string }[] = [
  { id: 'postpaid', th: 'รายเดือน', en: 'Postpaid' },
  { id: 'prepaid', th: 'เติมเงิน', en: 'Prepaid' },
  { id: 'yearly', th: 'ซิมรายปี', en: 'Yearly SIM' },
]

/** Mock rows have no billing: yearly sims are prepaid, the rest treated as postpaid. */
export function kindOf(p: Package): PlanKind | null {
  const c: PackageCategory = p.category
  if (c === '5g_home_wifi') return null // no consumer monthly tariffs in Thailand: not offered
  if (c === 'sim_yearly') return 'yearly'
  return (p.billing ?? 'postpaid') === 'prepaid' ? 'prepaid' : 'postpaid'
}

/** What the user really pays a month: price incl. 7% VAT. */
export const priceInclVat = (p: Package) => (p.vat_included === false ? p.price_thb * 1.07 : p.price_thb)

/** Monthly price incl. VAT plus one-off fees spread over the contract (or 12 months). */
export function monthlyCost(p: Package) {
  return priceInclVat(p) + (p.upfront_thb ?? 0) / (p.contract_months || 12)
}

/**
 * Signal of the network a carrier's sims use here. True and dtac run one shared network since the merger
 * (research/business_review.md), so either brand gets the better of the two estimates.
 */
export function networkScore(cell: CellData, c: CarrierId): number | null {
  const s = (id: CarrierId) => cell.carriers[id]?.score
  if (c === 'TRUE' || c === 'DTAC') {
    const v = [s('TRUE'), s('DTAC')].filter((x): x is number => x !== undefined)
    return v.length ? Math.max(...v) : null
  }
  return s(c) ?? null
}

/** Full-speed GB a month; Infinity for unthrottled unlimited. */
export const fullSpeedGb = (p: Package) =>
  p.data_type === 'unlimited' && p.data_gb === undefined ? Infinity : (p.data_gb ?? 0)

/** Enough data: the full-speed quota covers it, or an unlimited plan's speed after the quota still meets the need. */
export function fitsData(p: Package, n: Needs) {
  const unlimited = p.data_type === 'unlimited'
  if (n.gb === 'unlimited') return unlimited && (p.data_gb === undefined || (p.throttle_mbps ?? 0) >= Math.min(n.mbps, 10))
  if (fullSpeedGb(p) >= n.gb) return true
  return unlimited && (p.throttle_mbps ?? 0) >= n.mbps
}

/** No printed top speed ("5G full speed") counts as fast enough. */
export const fitsSpeed = (p: Package, n: Needs) => p.max_speed_mbps === undefined || p.max_speed_mbps >= n.mbps

/** Used when neither the plan nor Ookla gives a speed for this spot. */
const FALLBACK_MBPS = 50

/** Speed to expect here: the plan's cap, but never more than what people measure in this area (Ookla). */
export function expectedMbps(p: Package, cell: CellData) {
  const area = cell.area_avg_dl_mbps ?? null
  if (p.max_speed_mbps === undefined) return area ?? FALLBACK_MBPS
  return area === null ? p.max_speed_mbps : Math.min(p.max_speed_mbps, area)
}

export interface RankedPackage {
  pkg: Package
  kind: PlanKind
  /** Network score used (0–5), null when there is no data near the spot. */
  signal: number | null
  cost: number
  /** 0–1. */
  total: number
  weak: boolean
  /** Weak network at a spot where another network is strong: listed after the others, under its own heading. */
  poor: boolean
}

export interface NearMiss {
  pkg: Package
  kind: PlanKind
  signal: number | null
  cost: number
  /** Why it is shown: costs more than the budget, or gives less than the need. */
  reason: 'budget' | 'needs'
}

export interface RankResult {
  /** Best first, all kinds. */
  ranked: RankedPackage[]
  /** Per tab, set only when that kind has no match. */
  nearMiss: Partial<Record<PlanKind, NearMiss>>
  /** No signal data for any carrier near the spot: ranking uses needs and price only. */
  noSignal: boolean
  /** The strongest network here (with packages) and its score, when it is clearly good (≥ STRONG_SCORE). */
  strongest: { carrier: CarrierId; score: number } | null
  /**
   * Per tab ('any' = all kinds), when the strongest network (or one within SAME_BAND of it) has no match in budget:
   * its cheapest plan that meets the needs, at any price (reason 'budget').
   */
  strongAlt: Partial<Record<PlanKind | 'any', NearMiss>>
}

export function rankFor(packages: Package[], cell: CellData, needs: Needs, budget: number): RankResult {
  const noSignal = Object.keys(cell.carriers).length === 0
  const signalOf = (c: CarrierId) => (noSignal ? null : networkScore(cell, c))

  const usable = packages
    .map((pkg) => ({ pkg, kind: kindOf(pkg), cost: monthlyCost(pkg) }))
    .filter((x): x is { pkg: Package; kind: PlanKind; cost: number } => x.kind !== null)
  const meets = usable.filter((x) => fitsData(x.pkg, needs) && fitsSpeed(x.pkg, needs))
  const candidates = meets.filter((x) => x.cost <= budget * 1.0001)

  const cheapest = Math.min(...candidates.map((x) => x.cost), Infinity)
  const headroom = (p: Package) => {
    const d = needs.gb === 'unlimited' ? 1 : Math.min(fullSpeedGb(p) / needs.gb, 2) / 2
    const s = Math.min(expectedMbps(p, cell) / needs.mbps, 2) / 2
    return (d + s) / 2
  }

  // strongest network among carriers we have packages for
  let strongest: RankResult['strongest'] = null
  for (const c of new Set(usable.map((x) => x.pkg.carrier))) {
    const v = signalOf(c)
    if (v !== null && v >= STRONG_SCORE && (!strongest || v > strongest.score)) strongest = { carrier: c, score: v }
  }
  const poorHere = (signal: number | null) => strongest !== null && (signal ?? 0) < WEAK_SCORE

  const ranked: RankedPackage[] = candidates
    .map(({ pkg, kind, cost }) => {
      const signal = signalOf(pkg.carrier)
      // a carrier with no data near a spot where others have data: treat as weak, not neutral
      const sig = (signal ?? (noSignal ? NEUTRAL_SCORE : 1)) / 5
      const total = WEIGHTS.signal * sig + WEIGHTS.price * (cheapest / cost) + WEIGHTS.headroom * headroom(pkg)
      // no data is not weak signal: only a real low estimate gets the warning
      return { pkg, kind, signal, cost, total, weak: signal !== null && signal < WEAK_SCORE, poor: poorHere(signal) }
    })
    .sort((a, b) => Number(a.poor) - Number(b.poor) || b.total - a.total)

  const nearMiss: Partial<Record<PlanKind, NearMiss>> = {}
  for (const k of ['postpaid', 'prepaid', 'yearly'] as PlanKind[]) {
    if (ranked.some((r) => r.kind === k)) continue
    // over budget but enough: the cheapest one; else within budget: the one closest to the needs
    const over = meets.filter((x) => x.kind === k).sort((a, b) => a.cost - b.cost)[0]
    const closeness = (p: Package) =>
      (needs.gb === 'unlimited' ? (p.data_type === 'unlimited' ? 1 : 0) : Math.min(fullSpeedGb(p) / needs.gb, 1)) +
      Math.min((p.max_speed_mbps ?? needs.mbps) / needs.mbps, 1)
    const under = usable
      .filter((x) => x.kind === k && x.cost <= budget)
      .sort((a, b) => closeness(b.pkg) - closeness(a.pkg) || a.cost - b.cost)[0]
    const pick =
      over && (!under || over.cost - budget <= 300)
        ? { ...over, reason: 'budget' as const }
        : under
          ? { ...under, reason: 'needs' as const }
          : null
    if (pick) nearMiss[k] = { pkg: pick.pkg, kind: k, signal: signalOf(pick.pkg.carrier), cost: pick.cost, reason: pick.reason }
  }

  // the strongest network has nothing in budget (for a tab): show what it would take
  const strongAlt: RankResult['strongAlt'] = {}
  if (strongest) {
    const top = strongest.score
    const onStrong = (x: { pkg: Package }) => (signalOf(x.pkg.carrier) ?? 0) >= top - SAME_BAND
    for (const k of ['any', 'postpaid', 'prepaid', 'yearly'] as const) {
      const ofKind = <T extends { kind: PlanKind }>(x: T) => k === 'any' || x.kind === k
      if (ranked.some((r) => ofKind(r) && onStrong(r))) continue
      const over = meets.filter((x) => ofKind(x) && onStrong(x)).sort((a, b) => a.cost - b.cost)[0]
      if (over) {
        strongAlt[k] = { pkg: over.pkg, kind: over.kind, signal: signalOf(over.pkg.carrier), cost: over.cost, reason: 'budget' }
      }
    }
  }

  return { ranked, nearMiss, noSignal, strongest, strongAlt }
}
