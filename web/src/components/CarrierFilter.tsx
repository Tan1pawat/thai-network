import { CARRIER_IDS, CARRIERS, type CarrierView } from '../lib/carriers'

interface Props {
  value: CarrierView
  onChange: (v: CarrierView) => void
}

export function CarrierFilter({ value, onChange }: Props) {
  return (
    <div className="filter layers" role="group" aria-label="Map layer">
      <button className="chip" aria-pressed={value === 'BEST'} onClick={() => onChange('BEST')}>
        Best
      </button>
      {CARRIER_IDS.map((id) => (
        <button key={id} className="chip" aria-pressed={value === id} onClick={() => onChange(id)}>
          <span className="swatch" style={{ background: CARRIERS[id].color }} />
          {CARRIERS[id].label}
        </button>
      ))}
    </div>
  )
}

/** Opacity ramp of the current layer, 0 → 5, plus the grey "speed tests only" swatch. */
export function Legend({ view }: { view: CarrierView }) {
  const stops =
    view === 'BEST'
      ? CARRIER_IDS.map((id) => CARRIERS[id].color).join(', ')
      : `color-mix(in srgb, ${CARRIERS[view].color} 10%, transparent), ${CARRIERS[view].color}`
  return (
    <div className="legend-wrap">
      <div className="legend">
        <span className="label">{view === 'BEST' ? 'Best carrier' : '0'}</span>
        <span className="legend-bar" style={{ background: `linear-gradient(90deg, ${stops})` }} />
        <span className="label">{view === 'BEST' ? '' : '5'}</span>
      </div>
      <div className="legend">
        <span className="swatch legend-grey" />
        <span className="label">Speed tests, no tower data</span>
      </div>
    </div>
  )
}
