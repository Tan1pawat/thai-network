import { latLngToCell } from 'h3-js'
import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { CarrierFilter, Legend } from './components/CarrierFilter'
import { CompareCard, type CellState } from './components/CompareCard'
import { Intro } from './components/Intro'
import { Onboarding, type Step } from './components/Onboarding'
import { PackagePanel } from './components/PackagePanel'
import { SearchBox } from './components/SearchBox'
import { IS_MOCK, packageSource, signalSource } from './data'
import type { CoverageSpec, LatLng } from './data/types'
import type { CarrierView } from './lib/carriers'
import { resolveArea, type AreaSignal } from './lib/area'
import { LangToggle, useT, type DictKey } from './lib/i18n'
import { glide } from './lib/motion'
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Prefs } from './lib/prefs'
import { atParam, linkFrom } from './lib/url'
import './App.css'
import './styles/shell.css'
import './styles/behaviour.css'

// maplibre is most of the bundle: load it as its own chunk so the side panel paints first.
const MapView = lazy(() => import('./components/MapView').then((m) => ({ default: m.MapView })))

type Tab = 'signal' | 'packages'
type OnbState = { step: Step; editing: boolean } | null
type PickSource = 'map' | 'search' | 'gps' | 'link'
type PlaceLabel = { kind: 'search'; name: string } | { kind: 'gps' } | { kind: 'map' }

const params = new URLSearchParams(location.search)
const atLink = linkFrom(location)
// Only a valid ?at= link opens the app directly. A broken or out-of-country link is treated as no link,
// with a notice instead of a crash or a pin in the sea.
const sharedLink = atLink.kind === 'ok'
// ?start always opens the onboarding flow (to try it again or demo it), even with saved answers or ?at=.
const forceStart = params.has('start')
const savedPrefs = forceStart ? null : loadPrefs()
const initialNotice: DictKey | null =
  atLink.kind === 'invalid' ? 'url.invalid' : atLink.kind === 'outside' ? 'url.outside' : null
const initialPin: LatLng | null = atLink.kind === 'ok' ? { lat: atLink.lat, lng: atLink.lng } : null
const initialH3: string | null = initialPin ? latLngToCell(initialPin.lat, initialPin.lng, signalSource.resolution) : null

export default function App() {
  const { t } = useT()
  const mapRef = useRef<MapRef>(null)
  const sideRef = useRef<HTMLElement>(null)
  const sheetTopRef = useRef<HTMLDivElement>(null)
  const reqId = useRef(0)
  const lastPick = useRef<{ p: LatLng; source: PickSource; label: PlaceLabel } | null>(
    initialPin ? { p: initialPin, source: 'link', label: { kind: 'map' } } : null,
  )
  const dataErrorRef = useRef(false)
  const toastTimer = useRef<number | null>(null)
  const mapReady = useRef(false)
  const wantFly = useRef(initialPin !== null)
  const openerRef = useRef<HTMLElement | null>(null)
  const focusOnCloseRef = useRef<'tab' | 'opener' | null>(null)
  const [coverage, setCoverage] = useState<CoverageSpec | null>(null)
  const [view, setView] = useState<CarrierView>('BEST')
  const [prefs, setPrefs] = useState<Prefs | null>(savedPrefs)
  // First visit: the onboarding flow. Returning users (and valid ?at= links) go straight in, unless ?start.
  const [onb, setOnb] = useState<OnbState>(forceStart || (!savedPrefs && !sharedLink) ? { step: 0, editing: false } : null)
  const [tab, setTab] = useState<Tab>(savedPrefs && !sharedLink ? 'packages' : 'signal')
  const [pin, setPin] = useState<LatLng | null>(initialPin)
  const [place, setPlace] = useState<PlaceLabel | null>(initialPin ? { kind: 'map' } : null)
  const [cell, setCell] = useState<CellState>(initialH3 ? { status: 'loading', h3: initialH3 } : { status: 'idle' })
  const [area, setArea] = useState<AreaSignal | null>(null)
  const [dataError, setDataError] = useState(false)
  const [locating, setLocating] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const [collapsed, setCollapsed] = useState(false)
  const [isPhone, setIsPhone] = useState(
    () => typeof matchMedia === 'function' && matchMedia('(max-width: 720px)').matches,
  )
  const [notice, setNotice] = useState<DictKey | null>(initialNotice)
  const [toast, setToast] = useState<DictKey | null>(null)

  useEffect(() => {
    signalSource
      .getCoverage()
      .then(setCoverage)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia('(max-width: 720px)')
    const onChange = () => setIsPhone(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Phone sheet: measure the always-visible top (handle + search + place chip) so collapsing can
  // slide the rest off-screen with a transform, whatever the text size or content.
  useEffect(() => {
    const top = sheetTopRef.current
    const side = sideRef.current
    if (!top || !side) return
    const update = () => {
      side.style.setProperty('--sheet-peek', `${Math.round(top.offsetTop + top.offsetHeight + 8)}px`)
    }
    update()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    ro?.observe(top)
    ro?.observe(side)
    window.addEventListener('resize', update)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    [],
  )

  const showToast = (key: DictKey) => {
    setToast(key)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3500)
  }

  const flyTo = (p: LatLng) => {
    if (!mapReady.current) {
      wantFly.current = true
      return
    }
    // keep the pin clear of the side panel (left on desktop, bottom sheet on phones)
    const wide = window.innerWidth > 720
    const padding = wide ? { left: 440, top: 0, right: 0, bottom: 0 } : { left: 0, top: 0, right: 0, bottom: window.innerHeight * 0.58 }
    mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 13.5, duration: 1100, easing: glide, padding })
  }

  const loadCell = (h3: string, id: number) => {
    signalSource
      .getCell(h3)
      .then((data) => {
        if (id === reqId.current) setCell({ status: 'ready', h3, data })
      })
      .catch(() => {
        if (id !== reqId.current) return
        // A failed fetch is an error, not "no tower data".
        dataErrorRef.current = true
        setDataError(true)
        setCell({ status: 'ready', h3, data: null })
      })
    // packages need a value for every carrier: fill gaps from nearby hexagons
    resolveArea(signalSource, h3)
      .then((a) => {
        if (id === reqId.current) setArea(a)
      })
      .catch(() => {
        if (id !== reqId.current) return
        dataErrorRef.current = true
        setDataError(true)
        setArea(null)
      })
  }

  const pick = (p: LatLng, fly = false, source: PickSource = 'map', labelOverride?: PlaceLabel) => {
    setPin(p)
    setNotice(null)
    setToast(null)
    dataErrorRef.current = false
    setDataError(false)

    let label: PlaceLabel
    if (labelOverride) label = labelOverride
    else if (source === 'gps') label = { kind: 'gps' }
    else label = { kind: 'map' }
    setPlace(label)
    lastPick.current = { p, source, label }

    // Shareable URL: always exactly #at=lat,lng (no other params, and never sent to the server).
    history.replaceState(history.state, '', `${location.pathname}#at=${atParam(p.lat, p.lng)}`)

    const h3 = latLngToCell(p.lat, p.lng, signalSource.resolution)
    const id = ++reqId.current
    setCell({ status: 'loading', h3 })
    setArea(null)

    loadCell(h3, id)

    if (fly) flyTo(p)
  }
  const pickRef = useRef(pick)
  useEffect(() => {
    pickRef.current = pick
  })

  // A link pasted into a tab that already shows the app only changes the hash: no reload, so follow it here.
  useEffect(() => {
    const onHash = () => {
      const link = linkFrom({ hash: location.hash, search: '' })
      if (link.kind === 'ok') pickRef.current({ lat: link.lat, lng: link.lng }, true, 'link')
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Shareable links: a valid #at=13.7462,100.5347 starts with initial state pinned above;
  // fetch its signal data here without waiting for map tiles (keep ?start intact until a user pick).
  useEffect(() => {
    if (!initialPin || !initialH3) return
    if (!forceStart) history.replaceState(history.state, '', `${location.pathname}#at=${atParam(initialPin.lat, initialPin.lng)}`)
    const id = ++reqId.current
    loadCell(initialH3, id)
  }, [])

  // Back online: retry the last pick automatically if its data had failed, so the panel recovers.
  useEffect(() => {
    const goOnline = () => {
      setOnline(true)
      const lp = lastPick.current
      if (lp && dataErrorRef.current) pickRef.current(lp.p, false, lp.source, lp.label)
    }
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  const retry = () => {
    const lp = lastPick.current
    if (lp) pick(lp.p, false, lp.source, lp.label)
  }

  const locate = () =>
    new Promise<boolean>((resolve) => {
      if (!navigator.geolocation) {
        setNotice('gps.unsupported')
        return resolve(false)
      }
      setLocating(true)
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false)
          pick({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true, 'gps')
          resolve(true)
        },
        (err) => {
          setLocating(false)
          setNotice(err.code === err.PERMISSION_DENIED ? 'gps.denied' : 'gps.failed')
          resolve(false)
        },
        { enableHighAccuracy: true, timeout: 10_000 },
      )
    })

  const openOnboarding = (next: OnbState) => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setOnb(next)
  }

  const finishOnboarding = (p: Prefs, where: 'map' | null) => {
    focusOnCloseRef.current = onb?.editing ? 'opener' : 'tab'
    setPrefs(p)
    savePrefs(p)
    setOnb(null)
    setTab('packages')
    if (where === 'map') setNotice('notice.tapMap')
  }

  const skipOnboarding = () => {
    focusOnCloseRef.current = 'opener'
    setOnb(null)
  }

  useEffect(() => {
    if (onb !== null || focusOnCloseRef.current === null) return
    const mode = focusOnCloseRef.current
    focusOnCloseRef.current = null
    const opener = openerRef.current
    openerRef.current = null
    const target =
      mode === 'opener' && opener && opener.isConnected && !opener.closest('[inert]')
        ? opener
        : document.getElementById(`tab-${tab}`)
    if (target && !target.closest('[inert]')) {
      target.focus({ preventScroll: true })
    }
  }, [onb, tab])

  const openTab = (t: Tab) => {
    // Packages need the user's answers: ask them first if they skipped the flow.
    if (t === 'packages' && !prefs) openOnboarding({ step: 1, editing: false })
    else setTab(t)
  }

  const onTabKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const order: Tab[] = ['signal', 'packages']
    const i = order.indexOf(tab)
    let next: Tab | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = order[(i + 1) % order.length]
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = order[(i - 1 + order.length) % order.length]
    else if (e.key === 'Home') next = order[0]
    else if (e.key === 'End') next = order[order.length - 1]
    if (!next) return
    e.preventDefault()
    if (next === tab) return
    if (next === 'packages' && !prefs) {
      openTab(next)
      return
    }
    openTab(next)
    requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus())
  }

  // Once the map is ready, fly to the last pick if it asked for it (e.g. ?at= or a search before tiles loaded).
  const onMapLoad = () => {
    mapReady.current = true
    const lp = lastPick.current
    if (lp && wantFly.current) {
      wantFly.current = false
      flyTo(lp.p)
    }
  }

  const sharePlace = () => {
    if (!pin) return
    const url = `${location.origin}${location.pathname}#at=${atParam(pin.lat, pin.lng)}`
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(url)
        showToast('place.copied')
        return
      } catch {
        // clipboard API unavailable or denied: fall back to a temporary selection
      }
      try {
        const ta = document.createElement('textarea')
        ta.value = url
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        ta.remove()
        showToast(ok ? 'place.copied' : 'place.copyFailed')
      } catch {
        showToast('place.copyFailed')
      }
    }
    if (typeof navigator.share === 'function') {
      navigator.share({ title: 'SIGNAL·TH', url }).catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        void copy()
      })
    } else void copy()
  }

  const placeLabel = place
    ? place.kind === 'search'
      ? place.name
      : place.kind === 'gps'
        ? t('place.gps')
        : t('place.map')
    : null
  const phoneSheetCollapsed = collapsed && isPhone
  const flash = notice ?? toast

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
          onPick={(p) => pick(p, false, 'map')}
          onLoad={onMapLoad}
        />
      </Suspense>

      <aside
        id="side-panel"
        className="side panel"
        data-tab={tab}
        data-sheet={phoneSheetCollapsed ? 'collapsed' : 'expanded'}
        ref={sideRef}
      >
        <div className="sheet-top" ref={sheetTopRef}>
          <button
            type="button"
            className="sheet-handle m-press"
            aria-expanded={!phoneSheetCollapsed}
            aria-controls="side-panel"
            aria-label={t('sheet.handle')}
            onClick={() => setCollapsed((c) => !c)}
          >
            <span className="sheet-grip" aria-hidden="true" />
          </button>

          <header className="brand dotgrid">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h1 className="brand-word">SIGNAL·TH</h1>
              <LangToggle />
            </div>
            <span className="label">
              {t('brand.tagline')}
              {IS_MOCK && t('brand.mock')}
            </span>
          </header>

          <SearchBox onPick={(p, name) => pick(p, true, 'search', { kind: 'search', name })} locating={locating} onLocate={locate} />

          {(placeLabel || !online) && (
            <div className="place-row">
              {placeLabel && (
                <span className="chip place-chip" title={placeLabel}>
                  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                    <path
                      d="M8 1.5A4.5 4.5 0 0 0 3.5 6c0 3.2 4.5 8.5 4.5 8.5S12.5 9.2 12.5 6A4.5 4.5 0 0 0 8 1.5Zm0 6.1a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2Z"
                      fill="currentColor"
                    />
                  </svg>
                  <span className="place-name">{placeLabel}</span>
                </span>
              )}
              {placeLabel && (
                <button type="button" className="chip share m-press" onClick={sharePlace}>
                  <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M8 10V2m0 0L5.2 4.8M8 2l2.8 2.8M2.5 9v3.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9" />
                  </svg>
                  {t('place.share')}
                </button>
              )}
              {!online && (
                <span className="chip offline-chip" role="status">
                  <span className="offline-dot" aria-hidden="true" />
                  {t('shell.offline')}
                </span>
              )}
            </div>
          )}
        </div>

        <div
          className="tabs"
          role="tablist"
          aria-label={t('tab.listAria')}
          onKeyDown={onTabKey}
          inert={phoneSheetCollapsed || undefined}
        >
          {(['signal', 'packages'] as const).map((k) => (
            <button
              key={k}
              id={`tab-${k}`}
              type="button"
              role="tab"
              className="chip m-press"
              aria-selected={tab === k}
              aria-controls="side-tabpanel"
              tabIndex={tab === k ? 0 : -1}
              onClick={() => openTab(k)}
            >
              {k === 'signal' ? t('tab.signal') : t('tab.packages')}
            </button>
          ))}
        </div>

        <div
          id="side-tabpanel"
          className="side-body"
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          tabIndex={0}
          inert={phoneSheetCollapsed || undefined}
        >
          {dataError ? (
            <div className="tile card error-card" role="alert">
              <p className="hint error-line">
                <span>{t('shell.loadFailed')}</span>
                <span aria-hidden="true">·</span>
                <button type="button" className="chip retry m-press" onClick={retry}>
                  {t('shell.retry')}
                </button>
              </p>
            </div>
          ) : tab === 'signal' ? (
            <>
              <CompareCard state={cell} />
              <section className="tile card">
                <span className="label">{t('map.layer')}</span>
                <CarrierFilter value={view} onChange={setView} />
                <Legend view={view} />
              </section>
            </>
          ) : (
            <PackagePanel
              area={area}
              loading={cell.status !== 'idle' && area === null}
              prefs={prefs ?? DEFAULT_PREFS}
              onEdit={(step) => openOnboarding({ step, editing: true })}
            />
          )}
        </div>

        <footer className="label foot" inert={phoneSheetCollapsed || undefined}>
          {IS_MOCK ? t('foot.mock') : `${t('foot.real')}${packageSource.mock ? t('foot.realMockPkgs') : ''}`}{' '}
          <a href="/about.html">{t('foot.sources')}</a>
        </footer>
      </aside>

      {flash && (
        <p className="label notice toast m-fade" role="status">
          {t(flash)}
        </p>
      )}

      {onb && (
        <Onboarding
          initial={prefs ?? DEFAULT_PREFS}
          startStep={onb.step}
          editing={onb.editing}
          locating={locating}
          onLocate={locate}
          onPlace={(p, name) => pick(p, true, 'search', { kind: 'search', name })}
          onDone={finishOnboarding}
          onSkip={skipOnboarding}
        />
      )}
      <Intro />
    </div>
  )
}
