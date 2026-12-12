import { latLngToCell } from 'h3-js'
import { useEffect, useRef, useState } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { CarrierFilter, Legend } from './components/CarrierFilter'
import { CompareCard, type CellState } from './components/CompareCard'
import { MapView } from './components/MapView'
import { PackagePanel } from './components/PackagePanel'
import { SearchBox } from './components/SearchBox'
import { IS_MOCK, signalSource } from './data'
import type { CoverageSpec, LatLng } from './data/types'
import type { CarrierView } from './lib/carriers'
import { glide } from './lib/motion'
import './App.css'

type Tab = 'signal' | 'packages'

export default function App() {
  const mapRef = useRef<MapRef>(null)
  const reqId = useRef(0)
  const [coverage, setCoverage] = useState<CoverageSpec | null>(null)
  const [view, setView] = useState<CarrierView>('BEST')
  const [tab, setTab] = useState<Tab>('signal')
  const [pin, setPin] = useState<LatLng | null>(null)
  const [cell, setCell] = useState<CellState>({ status: 'idle' })
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    signalSource.getCoverage().then(setCoverage)
  }, [])

  const pick = (p: LatLng, fly = false) => {
    setPin(p)
    setNotice(null)
    const h3 = latLngToCell(p.lat, p.lng, signalSource.resolution)
    const id = ++reqId.current
    setCell({ status: 'loading', h3 })
    signalSource.getCell(h3).then((data) => {
      if (id === reqId.current) setCell({ status: 'ready', h3, data })
    })
    if (fly) {
      // keep the pin clear of the side panel (left on desktop, bottom sheet on phones)
      const wide = window.innerWidth > 720
      const padding = wide ? { left: 440, top: 0, right: 0, bottom: 0 } : { left: 0, top: 0, right: 0, bottom: window.innerHeight * 0.58 }
      mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 13.5, duration: 1100, easing: glide, padding })
    }
  }

  const locate = () => {
    if (!navigator.geolocation) return setNotice('This browser has no GPS access.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        pick({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true)
      },
      (err) => {
        setLocating(false)
        setNotice(err.code === err.PERMISSION_DENIED ? 'Location permission denied.' : 'Could not get your location.')
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  // Shareable links: ?at=13.7462,100.5347 opens with a pin there. Runs once the map exists.
  const openFromUrl = () => {
    const at = new URLSearchParams(location.search).get('at')
    const [lat, lng] = (at ?? '').split(',').map(Number)
    if (at && Number.isFinite(lat) && Number.isFinite(lng)) pick({ lat, lng }, true)
  }

  const cellData = cell.status === 'ready' ? cell.data : null

  return (
    <div className="app">
      <MapView
        ref={mapRef}
        coverage={coverage}
        attribution={signalSource.attribution}
        view={view}
        pin={pin}
        selectedH3={cell.status === 'idle' ? null : cell.h3}
        onPick={(p) => pick(p)}
        onLoad={openFromUrl}
      />

      <aside className="side panel">
        <header className="brand dotgrid">
          <h1 className="brand-word">SIGNAL·TH</h1>
          <span className="label">Thailand signal &amp; ISP advisor{IS_MOCK && ' · mock data'}</span>
        </header>

        <SearchBox onPick={(p) => pick(p, true)} locating={locating} onLocate={locate} />
        {notice && <p className="label notice">{notice}</p>}

        <div className="tabs" role="tablist">
          {(['signal', 'packages'] as const).map((t) => (
            <button key={t} role="tab" className="chip" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === 'signal' ? 'Signal' : 'Packages'}
            </button>
          ))}
        </div>

        <div className="side-body">
          {tab === 'signal' ? (
            <>
              <CompareCard state={cell} />
              <section className="tile card">
                <span className="label">Map layer</span>
                <CarrierFilter value={view} onChange={setView} />
                <Legend view={view} />
              </section>
            </>
          ) : (
            <PackagePanel cell={cellData} />
          )}
        </div>

        <footer className="label foot">
          {IS_MOCK
            ? 'Mock data: invented towers, not real.'
            : 'Scores are estimates from crowd-sourced tower positions (OpenCelliD), not measurements. Packages and search are still mock.'}
        </footer>
      </aside>
    </div>
  )
}
