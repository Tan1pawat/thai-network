import { latLngToCell } from 'h3-js'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { CarrierFilter, Legend } from './components/CarrierFilter'
import { CompareCard, type CellState } from './components/CompareCard'
import { Onboarding, type Step } from './components/Onboarding'
import { PackagePanel } from './components/PackagePanel'
import { SearchBox } from './components/SearchBox'
import { IS_MOCK, packageSource, signalSource } from './data'
import type { CoverageSpec, LatLng } from './data/types'
import type { CarrierView } from './lib/carriers'
import { emptyCell, resolveArea, type AreaSignal } from './lib/area'
import { glide } from './lib/motion'
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Prefs } from './lib/prefs'
import './App.css'

// maplibre is most of the bundle: load it as its own chunk so the side panel paints first.
const MapView = lazy(() => import('./components/MapView').then((m) => ({ default: m.MapView })))

type Tab = 'signal' | 'packages'
type OnbState = { step: Step; editing: boolean } | null

const params = new URLSearchParams(location.search)
const sharedLink = params.has('at')
// ?start always opens the onboarding flow (to try it again or demo it).
const forceStart = params.has('start')
const savedPrefs = forceStart ? null : loadPrefs()

export default function App() {
  const mapRef = useRef<MapRef>(null)
  const reqId = useRef(0)
  const [coverage, setCoverage] = useState<CoverageSpec | null>(null)
  const [view, setView] = useState<CarrierView>('BEST')
  const [prefs, setPrefs] = useState<Prefs | null>(savedPrefs)
  // First visit: the onboarding flow. Returning users (and shared ?at= links) go straight in.
  const [onb, setOnb] = useState<OnbState>(savedPrefs || sharedLink ? null : { step: 0, editing: false })
  const [tab, setTab] = useState<Tab>(savedPrefs && !sharedLink ? 'packages' : 'signal')
  const [pin, setPin] = useState<LatLng | null>(null)
  const [cell, setCell] = useState<CellState>({ status: 'idle' })
  const [area, setArea] = useState<AreaSignal | null>(null)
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
    setArea(null)
    signalSource.getCell(h3).then((data) => {
      if (id === reqId.current) setCell({ status: 'ready', h3, data })
    })
    // packages need a value for every carrier: fill gaps from nearby hexagons
    resolveArea(signalSource, h3)
      // data files unreachable: still recommend, on needs and price alone (the panel says there is no signal data)
      .catch((): AreaSignal => ({ cell: emptyCell(h3), carrierKm: {}, speedKm: null, regional: [] }))
      .then((a) => {
        if (id === reqId.current) setArea(a)
      })
    if (fly) {
      // keep the pin clear of the side panel (left on desktop, bottom sheet on phones)
      const wide = window.innerWidth > 720
      const padding = wide ? { left: 440, top: 0, right: 0, bottom: 0 } : { left: 0, top: 0, right: 0, bottom: window.innerHeight * 0.58 }
      mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 13.5, duration: 1100, easing: glide, padding })
    }
  }

  const locate = () =>
    new Promise<boolean>((resolve) => {
      if (!navigator.geolocation) {
        setNotice('This browser has no GPS access.')
        return resolve(false)
      }
      setLocating(true)
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false)
          pick({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true)
          resolve(true)
        },
        (err) => {
          setLocating(false)
          setNotice(err.code === err.PERMISSION_DENIED ? 'Location permission denied.' : 'Could not get your location.')
          resolve(false)
        },
        { enableHighAccuracy: true, timeout: 10_000 },
      )
    })

  const finishOnboarding = (p: Prefs, where: 'map' | null) => {
    setPrefs(p)
    savePrefs(p)
    setOnb(null)
    setTab('packages')
    if (where === 'map') setNotice('แตะบนแผนที่ตรงจุดที่จะใช้เน็ต')
  }

  const openTab = (t: Tab) => {
    // Packages need the user's answers: ask them first if they skipped the flow.
    if (t === 'packages' && !prefs) setOnb({ step: 1, editing: false })
    else setTab(t)
  }

  // Shareable links: ?at=13.7462,100.5347 opens with a pin there. Runs once the map exists.
  const openFromUrl = () => {
    const at = new URLSearchParams(location.search).get('at')
    const [lat, lng] = (at ?? '').split(',').map(Number)
    if (at && Number.isFinite(lat) && Number.isFinite(lng)) pick({ lat, lng }, true)
  }


  return (
    <div className="app">
      <Suspense fallback={null}>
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
      </Suspense>

      <aside className="side panel" data-tab={tab}>
        <header className="brand dotgrid">
          <h1 className="brand-word">SIGNAL·TH</h1>
          <span className="label">Thailand signal &amp; ISP advisor{IS_MOCK && ' · mock data'}</span>
        </header>

        <SearchBox onPick={(p) => pick(p, true)} locating={locating} onLocate={locate} />
        {notice && <p className="label notice">{notice}</p>}

        <div className="tabs" role="tablist">
          {(['signal', 'packages'] as const).map((t) => (
            <button key={t} role="tab" className="chip" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => openTab(t)}>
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
            <PackagePanel
              area={area}
              loading={cell.status !== 'idle' && area === null}
              prefs={prefs ?? DEFAULT_PREFS}
              onEdit={(step) => setOnb({ step, editing: true })}
            />
          )}
        </div>

        <footer className="label foot">
          {IS_MOCK
            ? 'Mock data: invented towers, not real.'
            : `Scores are estimates from crowd-sourced tower positions (OpenCelliD, MLS 2020–24), not measurements. ${packageSource.mock ? 'Packages are still mock.' : ''}`}
        </footer>
      </aside>

      {onb && (
        <Onboarding
          initial={prefs ?? DEFAULT_PREFS}
          startStep={onb.step}
          editing={onb.editing}
          locating={locating}
          onLocate={locate}
          onPlace={(p) => pick(p, true)}
          onDone={finishOnboarding}
          onSkip={() => setOnb(null)}
        />
      )}
    </div>
  )
}
