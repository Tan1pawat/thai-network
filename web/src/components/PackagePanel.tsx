import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { packageSource } from '../data'
import type { CarrierId, CellData, Package } from '../data/types'
import type { AreaSignal } from '../lib/area'
import { CARRIER_IDS, CARRIERS } from '../lib/carriers'
import { useT, type DictKey, type Lang } from '../lib/i18n'
import { useCountUp } from '../lib/motion'
import { ACTIVITIES, HOUR_LABELS, HOUR_LABELS_EN, needsOf, needText, type Needs, type Prefs } from '../lib/prefs'
import {
  expectedMbps,
  fullSpeedGb,
  KINDS,
  priceInclVat,
  rankFor,
  WEIGHTS,
  type NearMiss,
  type PlanKind,
} from '../lib/rank'
import '../styles/packages.css'
import type { Step } from './Onboarding'

const TOP = 3
/** Carriers with packages in the catalogue. */
const SOLD = CARRIER_IDS.filter((c) => c !== 'NT')
type Tab = 'best' | PlanKind
const TABS: Tab[] = ['best', ...KINDS.map((k) => k.id)]
type TFn = (key: DictKey, vars?: Record<string, string | number>) => string

const SUB_BRAND_RE = /\b(finn(\s*mobile)?|gomo|penguin|line\s*mobile|nu\s*mobile|my\s+by\s+nt)\b/i
const NEUTRAL_SCORE = 2.5

/** 0.128 → '128 kbps', 20 → '20 Mbps', 1000 → '1 Gbps'. */
const mbps = (v: number) => (v < 1 ? `${Math.round(v * 1000)}\u00a0kbps` : v >= 1000 ? `${v / 1000}\u00a0Gbps` : `${v}\u00a0Mbps`)

/** Sub-brands / MVNOs whose display name differs from their underlying network (`pkg.carrier`). */
function usesOtherBrand(p: Package): boolean {
  if (SUB_BRAND_RE.test(p.name)) return true
  if (p.source_url) {
    try {
      const u = new URL(p.source_url)
      if (/finnmobile\.io/i.test(u.hostname) || /\/gomo\b/i.test(u.pathname)) return true
    } catch {
      // ignore invalid URL
    }
  }
  return false
}

const hasSlowThrottle = (p: Package) =>
  p.data_type === 'unlimited' &&
  p.data_gb !== undefined &&
  p.throttle_mbps !== undefined &&
  p.throttle_mbps > 0 &&
  p.throttle_mbps < 1

function dataText(p: Package, t: TFn) {
  if (p.data_type === 'capped') return `${p.data_gb} GB`
  if (p.data_gb === undefined) return t('pkg.unlimited')
  const after =
    p.throttle_mbps === undefined
      ? ''
      : p.throttle_mbps === 0
        ? t('pkg.thenStop')
        : t('pkg.thenSpeed', { speed: mbps(p.throttle_mbps) })
  return t('pkg.fullSpeed', { gb: p.data_gb, after })
}

const speedText = (p: Package, t: TFn) =>
  p.max_speed_mbps === undefined ? t('pkg.speedFull') : t('pkg.speedMax', { speed: mbps(p.max_speed_mbps) })

/** Terms that change what you really pay: promotion end, contract, one-off fees. */
function termsList(p: Package, t: TFn): string[] {
  const out: string[] = []
  if (p.price_regular_thb) {
    out.push(t('pkg.afterPromo', { price: p.price_regular_thb.toLocaleString(), date: p.promo_ends ? ` (${p.promo_ends})` : '' }))
  }
  if (p.price_total_thb) {
    if (p.category === 'sim_yearly' && p.vat_included === false) {
      out.push(t('pkg.exVatYear', { price: Math.round(p.price_total_thb).toLocaleString() }))
    } else if (p.category !== 'sim_yearly') {
      out.push(t('pkg.oneOffYear', { price: p.price_total_thb.toLocaleString() }))
    }
  }
  if (p.contract_months) out.push(t('pkg.contract', { months: p.contract_months }))
  if (p.upfront_thb) out.push(t('pkg.upfront', { price: p.upfront_thb.toLocaleString() }))
  if (p.carrier === 'TRUE' || p.carrier === 'DTAC') out.push(t('pkg.networkShared'))
  return out
}

const kindLabel = (k: PlanKind, lang: Lang) => {
  const found = KINDS.find((x) => x.id === k)
  return found ? (lang === 'en' ? found.en : found.th) : k
}

function usesText(p: Prefs, lang: Lang, t: TFn) {
  const hours = lang === 'en' ? HOUR_LABELS_EN : HOUR_LABELS
  return (
    ACTIVITIES.filter((a) => p.uses[a.id] !== undefined)
      .map((a) => `${lang === 'en' ? a.en : a.th.split(' / ')[0]}${a.id === 'home' ? '' : ` ${hours[p.uses[a.id]!]}`}`)
      .join(', ') || t('pkg.notSelected')
  )
}

interface Row {
  pkg: Package
  kind: PlanKind
  signal: number | null
  cost: number
  total: number
  weak?: boolean
  poor?: boolean
}

interface ScorePart {
  ratio: number
  pts: number
  max: number
}

interface ScoreBreakdown {
  signal: ScorePart
  price: ScorePart
  headroom: ScorePart
}

function scoreParts(r: Row, cell: CellData, needs: Needs, cheapest: number, noSignal: boolean): ScoreBreakdown {
  const sigRatio = Math.max(0, Math.min(1, (r.signal ?? (noSignal ? NEUTRAL_SCORE : 1)) / 5))
  const priceRatio = cheapest > 0 && Number.isFinite(cheapest) ? Math.max(0, Math.min(1, cheapest / r.cost)) : 0
  const d = needs.gb === 'unlimited' ? 1 : Math.min(fullSpeedGb(r.pkg) / needs.gb, 2) / 2
  const s = Math.min(expectedMbps(r.pkg, cell) / needs.mbps, 2) / 2
  const hrRatio = Math.max(0, Math.min(1, (d + s) / 2))
  return {
    signal: { ratio: sigRatio, pts: Math.round(WEIGHTS.signal * sigRatio * 100), max: Math.round(WEIGHTS.signal * 100) },
    price: { ratio: priceRatio, pts: Math.round(WEIGHTS.price * priceRatio * 100), max: Math.round(WEIGHTS.price * 100) },
    headroom: { ratio: hrRatio, pts: Math.round(WEIGHTS.headroom * hrRatio * 100), max: Math.round(WEIGHTS.headroom * 100) },
  }
}

interface Props {
  area: AreaSignal | null
  loading: boolean
  prefs: Prefs
  onEdit: (step: Step) => void
}

export function PackagePanel({ area, loading, prefs, onEdit }: Props) {
  const { lang, t } = useT()
  const [all, setAll] = useState<Package[]>([])
  const [pkgsLoaded, setPkgsLoaded] = useState(false)
  const [tab, setTab] = useState<Tab>('best')
  const [showAll, setShowAll] = useState(false)
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})

  useEffect(() => {
    let active = true
    packageSource.list().then((rows) => {
      if (!active) return
      setAll(rows)
      setPkgsLoaded(true)
    })
    return () => {
      active = false
    }
  }, [])

  const needs = useMemo(() => needsOf(prefs), [prefs])
  const rankCell = useMemo(() => {
    if (!area) return null
    // values copied from 30+ km away say nothing about this spot: when that is all there is, rank on needs and price
    const onlyFar = SOLD.every((c) => area.regional.includes(c) || area.carrierKm[c] === undefined)
    return onlyFar ? { ...area.cell, carriers: {} } : area.cell
  }, [area])

  const result = useMemo(() => {
    if (!rankCell || !pkgsLoaded) return null
    return rankFor(all, rankCell, needs, prefs.budget)
  }, [all, pkgsLoaded, rankCell, needs, prefs.budget])

  const cheapest = useMemo(
    () => (result && result.ranked.length > 0 ? Math.min(...result.ranked.map((r) => r.cost)) : Infinity),
    [result],
  )

  // 'best' = the top plan of each kind, so one tab compares monthly vs prepaid vs yearly at a glance
  const list = result
    ? tab === 'best'
      ? KINDS.map((k) => result.ranked.find((r) => r.kind === k.id))
          .filter((r) => r !== undefined)
          .sort((a, b) => Number(a.poor) - Number(b.poor) || b.total - a.total)
      : result.ranked.filter((r) => r.kind === tab)
    : []
  const shown = showAll ? list : list.slice(0, TOP)
  const count = (k: PlanKind) => result?.ranked.filter((r) => r.kind === k).length ?? 0
  const miss = result ? (tab === 'best' ? Object.values(result.nearMiss)[0] : result.nearMiss[tab]) : undefined
  const alt = result?.strongAlt[tab === 'best' ? 'any' : tab]
  const firstPoor = shown.findIndex((r) => r.poor)

  const selectTab = (next: Tab, focus = false) => {
    setTab(next)
    setShowAll(false)
    if (focus) tabRefs.current[next]?.focus()
  }

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = TABS.length - 1
    if (nextIdx !== null) {
      e.preventDefault()
      selectTab(TABS[nextIdx], true)
    }
  }

  const isBusy = loading || (area !== null && !pkgsLoaded)
  const listKey = `${tab}-${showAll}-${area?.cell.h3_index ?? ''}-${shown.map((r) => r.pkg.id).join(',')}`

  return (
    <div className="tile card">
      <div className="filter">
        <button type="button" className="chip pref m-press" onClick={() => onEdit(1)}>
          {usesText(prefs, lang, t)} → {needText(needs, lang)}
        </button>
        <button type="button" className="chip pref m-press" onClick={() => onEdit(2)}>
          {t('pkg.budgetChip', { budget: prefs.budget })}
        </button>
      </div>

      {isBusy ? (
        <PackageSkeleton label={t('pkg.loading')} />
      ) : !area || !result || !rankCell ? (
        <p className="hint">{t('pkg.pickPrompt')}</p>
      ) : (
        <>
          <div className="tabs pkg-tabs" role="tablist" aria-label={t('pkg.tabsAria')}>
            {TABS.map((k, idx) => (
              <button
                key={k}
                ref={(el) => {
                  tabRefs.current[k] = el
                }}
                id={`pkg-tab-${k}`}
                type="button"
                role="tab"
                className="chip m-press"
                aria-selected={tab === k}
                aria-controls={`pkg-tabpanel-${k}`}
                tabIndex={tab === k ? 0 : -1}
                onClick={() => selectTab(k)}
                onKeyDown={(e) => onTabKeyDown(e, idx)}
              >
                {k === 'best' ? t('pkg.tabBest') : `${kindLabel(k, lang)} ${count(k)}`}
              </button>
            ))}
          </div>

          <p className="pkg-count" role="status" aria-live="polite">
            {list.length > 0 ? t('pkg.foundCount', { count: list.length }) : t('pkg.foundNone')}
          </p>

          <div id={`pkg-tabpanel-${tab}`} key={tab} role="tabpanel" aria-labelledby={`pkg-tab-${tab}`} className="pkg-panel m-fade">
            <AreaNote area={area} noSignal={result.noSignal} />

            {alt && result.strongest && alt.pkg.id !== miss?.pkg.id && (
              <StrongAlt alt={alt} strongest={result.strongest} budget={prefs.budget} area={area} kind={tab === 'best' ? null : tab} />
            )}

            {list.length === 0 ? (
              <NoMatch nearMiss={miss} budget={prefs.budget} area={area} />
            ) : (
              <>
                <ol className="pkgs" key={listKey}>
                  {shown.map((r, i) => (
                    <Fragment key={r.pkg.id}>
                      {i === firstPoor && (
                        <li className="pkg-divider">{i === 0 ? t('pkg.poorOnly') : t('pkg.poorAfter')}</li>
                      )}
                      <PackageRow
                        r={r}
                        rank={i + 1}
                        index={i}
                        budget={prefs.budget}
                        area={area}
                        breakdown={scoreParts(r, rankCell, needs, cheapest, result.noSignal)}
                      />
                    </Fragment>
                  ))}
                </ol>
                {tab === 'best' && <p className="label onb-note">{t('pkg.bestNote')}</p>}
                {tab !== 'best' && list.length > TOP && (
                  <button type="button" className="chip m-press" onClick={() => setShowAll((s) => !s)}>
                    {showAll ? t('pkg.showTop', { count: TOP }) : t('pkg.showAll', { count: list.length })}
                  </button>
                )}
              </>
            )}

            <p className="label onb-note">
              {packageSource.mock ? t('pkg.mockNote') : t('pkg.sourceNote', { updated: packageSource.updated ?? '' })}
              {' · '}
              {t('pkg.scoreNote')}
            </p>
          </div>
        </>
      )}
    </div>
  )
}

function PackageSkeleton({ label }: { label: string }) {
  return (
    <div className="pkg-skel-wrap" aria-busy="true" aria-label={label}>
      <p className="hint">{label}</p>
      {[0, 1, 2].map((i) => (
        <div key={i} className="pkg-skel m-scan" aria-hidden="true">
          <span className="pkg-skel-bar rank" />
          <div className="pkg-skel-lines">
            <span className="pkg-skel-bar title" />
            <span className="pkg-skel-bar mid" />
            <span className="pkg-skel-bar short" />
          </div>
          <span className="pkg-skel-bar price" />
        </div>
      ))}
    </div>
  )
}

function AreaNote({ area, noSignal }: { area: AreaSignal; noSignal: boolean }) {
  const { t } = useT()
  const kms = SOLD.map((c) => area.carrierKm[c]).filter((k): k is number => k !== undefined)
  const none = SOLD.filter((c) => area.carrierKm[c] === undefined)
  const far = Math.max(0, ...kms)
  const nearestFar = Math.min(...SOLD.filter((c) => area.regional.includes(c)).map((c) => area.carrierKm[c] ?? Infinity))
  if (!noSignal && far === 0 && none.length === 0) return null
  return (
    <p className="hint incomplete">
      {noSignal
        ? t('pkg.areaNoSignal', {
            nearest: Number.isFinite(nearestFar) ? t('pkg.areaNearest', { km: Math.round(nearestFar) }) : '',
          })
        : area.regional.length > 0
          ? t('pkg.areaRegional')
          : t('pkg.areaNearby', { km: Math.round(far) })}
      {none.length > 0 && t('pkg.areaMissing', { carriers: none.map((c: CarrierId) => CARRIERS[c].label).join(', ') })}
    </p>
  )
}

function PriceDigits({ value }: { value: number }) {
  const animated = useCountUp(value, 600)
  const display = Math.round(animated).toLocaleString()
  const final = Math.round(value).toLocaleString()
  return (
    <span className="digits">
      <span className="sr-only">{final}</span>
      <span aria-hidden="true">{display}</span>
    </span>
  )
}

function BreakdownRow({ label, part }: { label: string; part: ScorePart }) {
  return (
    <li className="pkg-bar-row">
      <span className="pkg-bar-label">{label}</span>
      <span className="pkg-bar-track" aria-hidden="true">
        <span className="pkg-bar-fill" style={{ '--ratio': part.ratio } as CSSProperties} />
      </span>
      <span className="pkg-bar-val">
        {part.pts}/{part.max}
      </span>
    </li>
  )
}

function PackageRow({
  r,
  rank,
  index,
  budget,
  area,
  pts = true,
  breakdown,
}: {
  r: Row
  rank: number
  index: number
  budget: number
  area: AreaSignal
  pts?: boolean
  breakdown?: ScoreBreakdown
}) {
  const { lang, t } = useT()
  const [open, setOpen] = useState(false)
  const [scoreInfoOpen, setScoreInfoOpen] = useState(false)

  const { pkg, signal, total } = r
  const priceIncl = priceInclVat(pkg)
  const monthlyRounded = Math.round(priceIncl)
  const left = Math.round(budget - priceIncl)
  const terms = termsList(pkg, t)
  const km = area.carrierKm[pkg.carrier]
  const isYearly = pkg.category === 'sim_yearly' && pkg.price_total_thb !== undefined
  const totalYearlyIncl = isYearly
    ? pkg.vat_included === false
      ? Math.round(pkg.price_total_thb! * 1.07)
      : Math.round(pkg.price_total_thb!)
    : null
  const showNetBadge = usesOtherBrand(pkg)
  const slowWarn = hasSlowThrottle(pkg)
  const weakWarn = Boolean(r.weak && !area.regional.includes(pkg.carrier))
  const detailId = `pkg-detail-${pkg.id}-${pts ? 'r' : 'a'}`
  const tipId = `pkg-tip-${pkg.id}`
  const scoreVal = Math.round(total * 100)

  return (
    <li
      className="pkg m-rise"
      data-open={open}
      style={{ '--c': CARRIERS[pkg.carrier].color, '--i': Math.min(index, 8) } as CSSProperties}
    >
      <button
        type="button"
        className="pkg-toggle m-press"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="pkg-rank label">{String(rank).padStart(2, '0')}</span>
        <span className="pkg-head-row">
          <span className="pkg-name">{pkg.name}</span>
          {showNetBadge && <span className="pkg-net-badge">{t('pkg.usesNetwork', { carrier: CARRIERS[pkg.carrier].label })}</span>}
        </span>
        <span className="pkg-price">
          <span className="pkg-price-num">
            <PriceDigits value={monthlyRounded} />
            <span className="pkg-price-unit">{t('pkg.perMonth')}</span>
          </span>
          {pkg.vat_included === false && (
            <span className="pkg-exvat">{t('pkg.exVat', { price: Math.round(pkg.price_thb).toLocaleString() })}</span>
          )}
        </span>
        <span className="pkg-body">
          <span className="pkg-why">
            {signal === null || area.regional.includes(pkg.carrier)
              ? t('pkg.rowNoTower', { carrier: CARRIERS[pkg.carrier].label })
              : t('pkg.rowSignal', {
                  carrier: CARRIERS[pkg.carrier].label,
                  score: signal.toFixed(1),
                  dist: km ? t('pkg.rowDist', { km }) : '',
                })}
            {' · '}
            {left > 0 ? t('pkg.underBudget', { amount: left }) : left < 0 ? t('pkg.overBudget', { amount: -left }) : t('pkg.exactBudget')}
          </span>
          <span className="pkg-spec">
            {kindLabel(r.kind, lang)} · {speedText(pkg, t)} · {dataText(pkg, t)}
          </span>
          {isYearly && totalYearlyIncl !== null && (
            <span className="pkg-yearly">
              {t('pkg.yearlySummary', {
                monthly: monthlyRounded.toLocaleString(),
                total: totalYearlyIncl.toLocaleString(),
              })}
            </span>
          )}
          {slowWarn && <span className="pkg-warn">{t('pkg.throttleWarn')}</span>}
          {weakWarn && <span className="pkg-warn">{t('pkg.weakWarn')}</span>}
          <span className="pkg-expand-cue">
            <span>{open ? t('pkg.expandLess') : t('pkg.expandMore')}</span>
            <span className="pkg-chevron pkg-chevron-char" aria-hidden="true">{open ? '▴' : '▾'}</span>
          </span>
        </span>
      </button>

      {pts && (
        <div className="pkg-foot">
          <button
            type="button"
            className="pkg-pts-btn m-press"
            aria-expanded={scoreInfoOpen}
            aria-controls={tipId}
            aria-label={`${t('pkg.pts', { pts: scoreVal })} · ${t('pkg.scoreInfoAria', { name: pkg.name })}`}
            onClick={() => setScoreInfoOpen((v) => !v)}
          >
            <span>{t('pkg.pts', { pts: scoreVal })}</span>
            <span className="pkg-info-icon" aria-hidden="true">i</span>
          </button>
        </div>
      )}

      {pts && scoreInfoOpen && (
        <p id={tipId} className="pkg-score-tip m-fade">
          {t('pkg.scoreNote')}
        </p>
      )}

      {open && (
        <div id={detailId} className="pkg-detail">
          {breakdown && (
            <div className="pkg-detail-section">
              <span className="pkg-detail-title">{t('pkg.whyRank')}</span>
              <ul className="pkg-breakdown">
                <BreakdownRow
                  label={
                    signal === null || area.regional.includes(pkg.carrier)
                      ? `${t('pkg.scoreSignal')} (${t('pkg.signalNoData')})`
                      : `${t('pkg.scoreSignal')} (${signal.toFixed(1)}/5)`
                  }
                  part={breakdown.signal}
                />
                <BreakdownRow label={t('pkg.scorePrice')} part={breakdown.price} />
                <BreakdownRow label={t('pkg.scoreHeadroom')} part={breakdown.headroom} />
              </ul>
            </div>
          )}

          <div className="pkg-detail-section">
            <span className="pkg-detail-title">{t('pkg.termsTitle')}</span>
            {terms.length > 0 ? (
              <ul className="pkg-terms">
                {terms.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            ) : (
              <p className="pkg-checked">{t('pkg.noExtraTerms')}</p>
            )}
          </div>

          {pkg.source_url && (
            <div className="pkg-cta-row">
              <a className="pkg-cta m-press" href={pkg.source_url} target="_blank" rel="noreferrer">
                {t('pkg.carrierSite')} ↗
              </a>
              {pkg.checked_at && <span className="pkg-checked">{t('pkg.checkedShort', { date: pkg.checked_at })}</span>}
            </div>
          )}
        </div>
      )}
    </li>
  )
}

function StrongAlt({
  alt,
  strongest,
  budget,
  area,
  kind,
}: {
  alt: NearMiss
  strongest: { carrier: CarrierId; score: number }
  budget: number
  area: AreaSignal
  kind: PlanKind | null
}) {
  const { lang, t } = useT()
  const name = CARRIERS[strongest.carrier].label
  const net = strongest.carrier === 'TRUE' || strongest.carrier === 'DTAC' ? 'True/dtac' : name
  const kindPart = kind ? (lang === 'en' ? ` ${kindLabel(kind, lang)}` : kindLabel(kind, lang)) : ''
  return (
    <div className="nomatch strong-alt">
      <p className="hint">{t('pkg.strongAlt', { net, score: strongest.score.toFixed(1), kind: kindPart, budget })}</p>
      <ol className="pkgs">
        <PackageRow r={{ ...alt, total: 0 }} rank={1} index={0} budget={budget} area={area} pts={false} />
      </ol>
    </div>
  )
}

function NoMatch({ nearMiss, budget, area }: { nearMiss: NearMiss | undefined; budget: number; area: AreaSignal }) {
  const { t } = useT()
  if (!nearMiss) return <p className="hint">{t('pkg.noPlans')}</p>
  return (
    <div className="nomatch">
      <p className="hint">
        {nearMiss.reason === 'budget'
          ? t('pkg.noMatchBudget', { budget, extra: Math.ceil(nearMiss.cost - budget) })
          : t('pkg.noMatchNeeds')}
      </p>
      <ol className="pkgs">
        <PackageRow r={{ ...nearMiss, total: 0 }} rank={1} index={0} budget={budget} area={area} pts={false} />
      </ol>
    </div>
  )
}
