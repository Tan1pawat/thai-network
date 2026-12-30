import { useEffect, useRef } from 'react'
import type { CarrierId, CellData } from '../data/types'
import { IS_MOCK } from '../data'
import { CARRIER_IDS, CARRIERS } from '../lib/carriers'
import { useT } from '../lib/i18n'
import { replay, useCountUp } from '../lib/motion'
import '../styles/signal.css'
import { DotMeter } from './DotMeter'

export type CellState =
  | { status: 'idle' }
  | { status: 'loading'; h3: string }
  | { status: 'ready'; h3: string; data: CellData | null }

function AnimatedNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const animated = useCountUp(value, 600)
  return (
    <>
      <span className="sr-only">{value.toFixed(decimals)}</span>
      <span aria-hidden="true">{animated.toFixed(decimals)}</span>
    </>
  )
}

function joinNames(names: string[], andWord: string): string {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]} ${andWord} ${names[1]}`
  return `${names.slice(0, -1).join(', ')} ${andWord} ${names[names.length - 1]}`
}

export function CompareCard({ state }: { state: CellState }) {
  const { t } = useT()
  const verdictRef = useRef<HTMLParagraphElement>(null)
  const prevVerdictKeyRef = useRef<string | null>(null)

  const cell = state.status === 'ready' ? state.data : null
  const rows = cell ? [...CARRIER_IDS].sort((a, b) => (cell.carriers[b]?.score ?? -1) - (cell.carriers[a]?.score ?? -1)) : []
  const present = cell ? rows.filter((id) => cell.carriers[id] !== undefined) : []
  const topScore = cell && present.length > 0 ? cell.carriers[present[0]]!.score : null
  const topText = topScore !== null ? topScore.toFixed(1) : null
  const leaders =
    cell && topText !== null ? present.filter((id) => cell.carriers[id]!.score.toFixed(1) === topText) : []

  let verdictText: string | null = null
  let verdictColor: string | null = null
  if (leaders.length === 1 && topText !== null) {
    verdictText = t('cell.verdictOne', { carrier: CARRIERS[leaders[0]].label, score: topText })
    verdictColor = CARRIERS[leaders[0]].color
  } else if (leaders.length === CARRIER_IDS.length && topText !== null) {
    verdictText = t('cell.verdictAllTie', { score: topText })
  } else if (leaders.length > 1 && topText !== null) {
    const names = leaders.map((id) => CARRIERS[id].label)
    verdictText = t('cell.verdictTie', { carriers: joinNames(names, t('cell.and')), score: topText })
  }

  const verdictKey = state.status === 'ready' && verdictText ? `${state.h3}|${verdictText}` : null
  useEffect(() => {
    if (verdictKey === null) {
      prevVerdictKeyRef.current = null
      return
    }
    if (prevVerdictKeyRef.current !== null && prevVerdictKeyRef.current !== verdictKey) {
      replay(verdictRef.current, 'm-dots')
    }
    prevVerdictKeyRef.current = verdictKey
  }, [verdictKey])

  if (state.status === 'idle') {
    return (
      <div className="tile card signal-card empty">
        <p className="label">{t('cell.idleTitle')}</p>
        <p className="hint">{t('cell.idleHint')}</p>
      </div>
    )
  }

  const h3Foot = (
    <p className="signal-h3-foot" aria-hidden="true">
      {t('cell.h3Foot', { id: state.h3 })}
    </p>
  )

  if (state.status === 'loading') {
    return (
      <div className="tile card signal-card m-scan" aria-busy="true">
        <p className="label signal-loading">{t('cell.loading')}</p>
        {h3Foot}
      </div>
    )
  }

  if (!cell) {
    return (
      <div className="tile card signal-card">
        <p className="digits off">{t('cell.noData')}</p>
        <p className="hint">{IS_MOCK ? t('cell.noDataMock') : t('cell.noDataHint')}</p>
        {h3Foot}
      </div>
    )
  }

  return (
    <div className="tile card signal-card">
      {verdictText && (
        <p ref={verdictRef} className="signal-verdict m-dots">
          {verdictColor && <span className="signal-verdict-dot" style={{ background: verdictColor }} aria-hidden="true" />}
          <span>{verdictText}</span>
        </p>
      )}
      <div className="signal-area">
        {cell.area_avg_dl_mbps !== null ? (
          <>
            <div className="signal-metrics">
              <div className="signal-metric">
                <span className="signal-metric-val">
                  <span className="digits">
                    <AnimatedNumber value={cell.area_avg_dl_mbps} decimals={0} />
                  </span>
                  <span className="unit">Mbps</span>
                </span>
                <span className="signal-metric-label">{t('cell.downloadLabel')}</span>
              </div>
              <div className="signal-metric">
                <span className="signal-metric-val">
                  <span className="digits">
                    {cell.area_avg_latency_ms !== null ? (
                      <AnimatedNumber value={cell.area_avg_latency_ms} decimals={0} />
                    ) : (
                      '–'
                    )}
                  </span>
                  <span className="unit">ms</span>
                </span>
                <span className="signal-metric-label">{t('cell.latencyLabel')}</span>
              </div>
            </div>
            <span className="label area-note">
              {cell.area_tests ? t('cell.areaAvgTests', { count: cell.area_tests }) : t('cell.areaAvg')}
            </span>
          </>
        ) : (
          <>
            <span className="digits off">– –</span>
            <span className="label area-note">{t('cell.areaTooFew')}</span>
          </>
        )}
      </div>
      {present.length === 0 && <p className="hint">{t('cell.speedOnlyHint')}</p>}
      <ul key={state.h3} className="rows">
        {rows.map((id) => (
          <CarrierRow key={id} id={id} cell={cell} />
        ))}
      </ul>
      {h3Foot}
    </div>
  )
}

function CarrierRow({ id, cell }: { id: CarrierId; cell: CellData }) {
  const { t } = useT()
  const c = CARRIERS[id]
  const s = cell.carriers[id]

  const fmtDist = (m: number) =>
    m >= 1000 ? `${(m / 1000).toFixed(1)} ${t('unit.km')}` : `${m} ${t('unit.m')}`

  const fmtDistFull = (m: number) =>
    m >= 1000
      ? t('cell.distKmFull', { value: (m / 1000).toFixed(1) })
      : t('cell.distMeterFull', { value: m })

  const ariaLabel = s
    ? t('cell.rowAria', {
        carrier: c.label,
        score: s.score.toFixed(1),
        dist: fmtDistFull(s.nearest_tower_m),
        towers: t('cell.rowAriaTowers', { count: s.towers_nearby }),
        fiveG: s.has_5g ? t('cell.rowAria5g') : '',
      })
    : t('cell.rowAriaNoTower', { carrier: c.label })

  return (
    <li className="row" data-off={!s} aria-label={ariaLabel}>
      <span className="row-name" aria-hidden="true">
        <span className="swatch" style={{ background: s ? c.color : 'var(--mute)' }} />
        {c.label}
      </span>
      {s ? (
        <>
          <span className="dotmeter-area" aria-hidden="true">
            <DotMeter score={s.score} color={c.color} />
          </span>
          <span className="digits row-score" aria-hidden="true">
            <AnimatedNumber value={s.score} decimals={1} />
          </span>
          <span className="label row-meta" aria-hidden="true">
            {fmtDist(s.nearest_tower_m)} · {t('cell.towers', { count: s.towers_nearby })}
            {s.has_5g && <b className="badge5g">5G</b>}
          </span>
        </>
      ) : (
        <span className="label row-meta none" aria-hidden="true">
          {t('cell.noTowerData')}
        </span>
      )}
    </li>
  )
}
