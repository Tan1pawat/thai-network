import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { packageSource } from '../data'
import type { CellData, Package, Usage } from '../data/types'
import { CARRIERS } from '../lib/carriers'
import { MIN_SCORE, rankPackages } from '../lib/rank'

const USAGES: { id: Usage | null; label: string }[] = [
  { id: null, label: 'Any' },
  { id: 'streaming', label: 'Stream' },
  { id: 'work_from_home', label: 'WFH' },
  { id: 'gaming', label: 'Game' },
]

const CATEGORY: Record<Package['category'], string> = {
  sim_monthly: 'Sim · monthly',
  sim_yearly: 'Sim · yearly',
  '5g_home_wifi': '5G Home Wi-Fi',
}

export function PackagePanel({ cell }: { cell: CellData | null }) {
  const [all, setAll] = useState<Package[]>([])
  const [budget, setBudget] = useState(600)
  const [usage, setUsage] = useState<Usage | null>(null)

  useEffect(() => {
    packageSource.list().then(setAll)
  }, [])

  const result = useMemo(() => (cell ? rankPackages(all, cell, { budget, usage }) : null), [all, cell, budget, usage])

  return (
    <div className="tile card">
      <div className="card-head">
        <span className="label">Budget / month</span>
        <span>
          <span className="digits">{budget}</span>
          <span className="unit">THB</span>
        </span>
      </div>
      <input
        className="range"
        type="range"
        min={100}
        max={1500}
        step={50}
        value={budget}
        onChange={(e) => setBudget(Number(e.target.value))}
        aria-label="Budget per month in baht"
      />
      <div className="filter">
        {USAGES.map((u) => (
          <button key={u.label} className="chip" aria-pressed={usage === u.id} onClick={() => setUsage(u.id)}>
            {u.label}
          </button>
        ))}
      </div>

      {!result ? (
        <p className="hint">Drop a pin inside the covered area first: packages are matched to the signal there.</p>
      ) : (
        <>
          {result.gated.length > 0 && (
            <p className="label gated">
              Hidden · signal under {MIN_SCORE.toFixed(1)}: {result.gated.map((c) => CARRIERS[c].label).join(', ')}
            </p>
          )}
          {result.ranked.length === 0 ? (
            <p className="hint">Nothing fits this budget and usage here.</p>
          ) : (
            <ol className="pkgs">
              {result.ranked.map(({ pkg, signal, total }, i) => (
                <li key={pkg.id} className="pkg" style={{ '--c': CARRIERS[pkg.carrier].color } as CSSProperties}>
                  <span className="pkg-rank label">{String(i + 1).padStart(2, '0')}</span>
                  <span className="pkg-main">
                    <span className="pkg-name">{pkg.name}</span>
                    <span className="label">
                      {CARRIERS[pkg.carrier].label} · {CATEGORY[pkg.category]} · {pkg.max_speed_mbps} Mbps ·{' '}
                      {pkg.data_type === 'unlimited' ? 'unlimited' : `${pkg.data_gb} GB`} · signal {signal.toFixed(1)}
                    </span>
                  </span>
                  <span className="pkg-price">
                    <span className="digits">{pkg.price_thb}</span>
                    <span className="label">{Math.round(total * 100)} pts</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  )
}
