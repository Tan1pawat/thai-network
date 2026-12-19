import { useEffect, useState } from 'react'
import { placeSource } from '../data'
import type { LatLng, Place } from '../data/types'

interface Props {
  onPick: (p: LatLng) => void
  locating: boolean
  onLocate: () => void
  autoFocus?: boolean
}

export function SearchBox({ onPick, locating, onLocate, autoFocus }: Props) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let live = true
    const t = setTimeout(() => placeSource.search(q).then((r) => live && setResults(r)), 150)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q])

  const choose = (p: Place) => {
    setQ(p.name_th)
    setOpen(false)
    onPick({ lat: p.lat, lng: p.lng })
  }

  return (
    <div className="search">
      <div className="search-row">
        <input
          className="search-input"
          autoFocus={autoFocus}
          placeholder="Search place · ค้นหาสถานที่"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onKeyDown={(e) => e.key === 'Enter' && open && results[0] && choose(results[0])}
          aria-label="Search place"
        />
        <button className="gps" onClick={onLocate} aria-label="Use my location" data-live={locating}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="6" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
          </svg>
        </button>
      </div>
      {open && results.length > 0 && (
        <ul className="results">
          {results.map((p) => (
            <li key={p.id}>
              <button onClick={() => choose(p)}>
                <span>{p.name_th}</span>
                <span className="label">
                  {p.name_en} · {p.province}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
