import { CARRIER_IDS, CARRIERS, type CarrierView } from '../lib/carriers'
import { useT } from '../lib/i18n'
import '../styles/signal.css'

interface Props {
  value: CarrierView
  onChange: (v: CarrierView) => void
}

export function CarrierFilter({ value, onChange }: Props) {
  const { t } = useT()
  return (
    <div className="filter layers" role="group" aria-label={t('map.layer')}>
      <button className="chip m-press" aria-pressed={value === 'BEST'} onClick={() => onChange('BEST')}>
        {t('map.best')}
      </button>
      {CARRIER_IDS.map((id) => (
        <button key={id} className="chip m-press" aria-pressed={value === id} onClick={() => onChange(id)}>
          <span className="swatch" style={{ background: CARRIERS[id].color }} />
          {CARRIERS[id].label}
        </button>
      ))}
    </div>
  )
}

/** 4 discrete carrier swatches for "best", or 0 → 5 opacity ramp for a single carrier, plus grey "speed tests only". */
export function Legend({ view }: { view: CarrierView }) {
  const { t } = useT()
  return (
    <div className="legend-wrap">
      {view === 'BEST' ? (
        <div className="legend-best" role="group" aria-label={t('legend.best')}>
          <span className="label">{t('legend.best')}</span>
          <div className="legend-swatches">
            {CARRIER_IDS.map((id) => (
              <span key={id} className="legend-swatch-item">
                <span className="swatch" style={{ background: CARRIERS[id].color }} />
                {CARRIERS[id].label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="legend">
          <span className="label">0</span>
          <span
            className="legend-bar"
            style={{
              background: `linear-gradient(90deg, color-mix(in srgb, ${CARRIERS[view].color} 10%, transparent), ${CARRIERS[view].color})`,
            }}
          />
          <span className="label">5</span>
        </div>
      )}
      <div className="legend">
        <span className="swatch legend-grey" />
        <span className="label">{t('legend.ooklaOnly')}</span>
      </div>
    </div>
  )
}
