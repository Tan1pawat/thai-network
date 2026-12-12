import type { CarrierId, CellData } from '../data/types'
import { IS_MOCK } from '../data'
import { CARRIER_IDS, CARRIERS } from '../lib/carriers'
import { DotMeter } from './DotMeter'

export type CellState =
  | { status: 'idle' }
  | { status: 'loading'; h3: string }
  | { status: 'ready'; h3: string; data: CellData | null }

export function CompareCard({ state }: { state: CellState }) {
  if (state.status === 'idle') {
    return (
      <div className="tile card empty">
        <p className="label">No pin yet</p>
        <p className="hint">Tap the map, search a place, or use GPS to compare carriers at that spot.</p>
      </div>
    )
  }

  const head = (
    <div className="card-head">
      <span className="label">H3 · res 8</span>
      <span className="label h3">{state.h3}</span>
    </div>
  )

  if (state.status === 'loading') {
    return (
      <div className="tile card" aria-busy="true">
        {head}
        <p className="label blink">Reading cell…</p>
      </div>
    )
  }

  const cell = state.data
  if (!cell) {
    return (
      <div className="tile card">
        {head}
        <p className="digits off">NO DATA</p>
        <p className="hint">
          {IS_MOCK
            ? 'This mock only covers Bangkok, Chiang Mai, Khon Kaen, Phuket, Hat Yai and Pai.'
            : 'No known tower within 6 km and no speed tests here. That does not mean there is no signal: the open data is just missing.'}
        </p>
      </div>
    )
  }

  const rows = [...CARRIER_IDS].sort((a, b) => (cell.carriers[b]?.score ?? -1) - (cell.carriers[a]?.score ?? -1))

  return (
    <div className="tile card">
      {head}
      <div className="area">
        {cell.area_avg_dl_mbps !== null ? (
          <>
            <div>
              <span className="digits">{cell.area_avg_dl_mbps.toFixed(0)}</span>
              <span className="unit">Mbps ↓</span>
            </div>
            <div>
              <span className="digits">{cell.area_avg_latency_ms ?? '–'}</span>
              <span className="unit">ms</span>
            </div>
            <span className="label area-note">
              Area avg · all carriers{cell.area_tests ? ` · ${cell.area_tests} tests` : ''}
            </span>
          </>
        ) : (
          <>
            <span className="digits off">– –</span>
            <span className="label area-note">Area speed · too few speed tests here</span>
          </>
        )}
      </div>
      {Object.keys(cell.carriers).length === 0 && (
        <p className="hint">People run speed tests here, but no tower of any carrier is in the open data yet.</p>
      )}
      <ul className="rows">
        {rows.map((id) => (
          <CarrierRow key={id} id={id} cell={cell} />
        ))}
      </ul>
    </div>
  )
}

function CarrierRow({ id, cell }: { id: CarrierId; cell: CellData }) {
  const c = CARRIERS[id]
  const s = cell.carriers[id]
  return (
    <li className="row" data-off={!s}>
      <span className="row-name">
        <span className="swatch" style={{ background: s ? c.color : 'var(--mute)' }} />
        {c.label}
      </span>
      {s ? (
        <>
          <DotMeter score={s.score} color={c.color} />
          <span className="digits row-score">{s.score.toFixed(1)}</span>
          <span className="label row-meta">
            {fmtDist(s.nearest_tower_m)} · {s.towers_nearby} twr
            {s.has_5g && <b className="badge5g">5G</b>}
          </span>
        </>
      ) : (
        <span className="label row-meta none">No tower data</span>
      )}
    </li>
  )
}

const fmtDist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`)
