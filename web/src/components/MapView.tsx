import { cellToBoundary, latLngToCell } from 'h3-js'
import type { FillLayerSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Map, {
  AttributionControl,
  Layer,
  Marker,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre'
import type { CoverageSpec, LatLng } from '../data/types'
import { CARRIER_IDS, CARRIERS, type CarrierView } from '../lib/carriers'
import { useT } from '../lib/i18n'
import '../lib/maplibre'
import { glide, prefersReducedMotion } from '../lib/motion'
import '../styles/signal.css'

// OpenFreeMap: free, no key, no view limit.
const BASE_STYLE = 'https://tiles.openfreemap.org/styles/dark'
const LINE_PAINT = { 'line-color': '#000000', 'line-width': 0.6, 'line-opacity': 0.4 }
const SELECTED_LINE_PAINT = { 'line-color': '#F2F2F2', 'line-width': 2 }
const HOVER_LINE_PAINT = { 'line-color': '#F2F2F2', 'line-width': 1.25, 'line-opacity': 0.55 }
const EMPTY_IMAGE = new Uint8Array(4)

const handledMaps = new WeakSet<object>()

function collapseAttribution(map: { getContainer: () => HTMLElement }) {
  const attrib = map.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')
  if (!attrib) return
  attrib.classList.remove('maplibregl-compact-show')
  attrib.removeAttribute('open')
}

function attachMissingImageHandler(mapRef: MapRef | null) {
  const map = mapRef?.getMap()
  if (!map || handledMaps.has(map)) return
  handledMaps.add(map)
  const addEmpty = (id: string) => {
    if (!id || map.hasImage(id)) return
    map.addImage(id, { width: 1, height: 1, data: EMPTY_IMAGE })
  }
  if (typeof map.setMissingStyleImageResolver === 'function') {
    map.setMissingStyleImageResolver(addEmpty)
  }
  map.on('styleimagemissing', (e) => addEmpty(e.id))
}

function partialRing(ring: [number, number][], progress: number): [number, number][] {
  if (progress >= 1 || ring.length < 2) return ring
  const clamped = Math.max(0.02, progress)
  const segments = ring.length - 1
  const scaled = clamped * segments
  const full = Math.floor(scaled)
  const frac = scaled - full
  const out = ring.slice(0, full + 1)
  if (full < segments) {
    const [x1, y1] = ring[full]
    const [x2, y2] = ring[full + 1]
    out.push([x1 + (x2 - x1) * frac, y1 + (y2 - y1) * frac])
  }
  return out
}

interface HoverState {
  h3: string
  x: number
  y: number
  carrier: string | null
  color: string | null
  score: number | null
}

interface Props {
  coverage: CoverageSpec | null
  attribution: string
  view: CarrierView
  pin: LatLng | null
  selectedH3: string | null
  onPick: (p: LatLng) => void
  onLoad?: () => void
}

export const MapView = forwardRef<MapRef, Props>(function MapView(
  { coverage, attribution, view, pin, selectedH3, onPick, onLoad },
  ref,
) {
  const { t } = useT()
  const [labelLayerId, setLabelLayerId] = useState<string | undefined>(undefined)
  const [isPhone, setIsPhone] = useState(() =>
    typeof matchMedia === 'function' ? matchMedia('(max-width: 720px)').matches : false,
  )
  const [canHover, setCanHover] = useState(() =>
    typeof matchMedia === 'function' ? matchMedia('(hover: hover) and (pointer: fine)').matches : false,
  )
  const [hover, setHover] = useState<HoverState | null>(null)
  const [stroke, setStroke] = useState<{ h3: string | null; progress: number }>({ h3: null, progress: 1 })
  const lastHoverAt = useRef(0)
  const canvasCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const phoneMq = matchMedia('(max-width: 720px)')
    const hoverMq = matchMedia('(hover: hover) and (pointer: fine)')
    const onPhone = () => setIsPhone(phoneMq.matches)
    const onHover = () => setCanHover(hoverMq.matches)
    phoneMq.addEventListener('change', onPhone)
    hoverMq.addEventListener('change', onHover)
    return () => {
      phoneMq.removeEventListener('change', onPhone)
      hoverMq.removeEventListener('change', onHover)
    }
  }, [])

  // Draw/stroke the selected hexagon outline in smoothly when a new cell is picked.
  useEffect(() => {
    if (!selectedH3 || prefersReducedMotion()) return
    const duration = 450
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setStroke({ h3: selectedH3, progress: glide(p) })
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [selectedH3])

  const strokeProgress =
    !selectedH3 || prefersReducedMotion()
      ? 1
      : stroke.h3 === selectedH3
        ? stroke.progress
        : 0.02

  const setMergedRef = useCallback(
    (node: MapRef | null) => {
      attachMissingImageHandler(node)
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )

  // Hexagons with a score take the carrier color, kept transparent enough (max 0.42) so street names stay clear.
  const fillPaint = useMemo(() => {
    const score = ['coalesce', view === 'BEST' ? ['get', 'bestScore'] : ['get', view], 0]
    const carrierColor =
      view === 'BEST'
        ? ['match', ['get', 'best'], ...CARRIER_IDS.flatMap((id) => [id, CARRIERS[id].color]), '#8C8C8C']
        : CARRIERS[view].color
    return {
      'fill-color': ['case', ['>', score, 0], carrierColor, '#8C8C8C'],
      'fill-opacity': [
        'case',
        ['>', score, 0],
        ['interpolate', ['linear'], score, 0, 0.04, 1, 0.1, 5, 0.42],
        ['==', ['coalesce', ['get', 'ook'], 0], 1],
        0.12,
        0,
      ],
    } as unknown as FillLayerSpecification['paint']
  }, [view])

  const selectedRing = useMemo<[number, number][] | null>(() => {
    if (!selectedH3) return null
    return cellToBoundary(selectedH3, true) as [number, number][]
  }, [selectedH3])

  const selectedLine = useMemo<GeoJSON.Feature<GeoJSON.LineString> | null>(() => {
    if (!selectedRing) return null
    return {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: partialRing(selectedRing, strokeProgress) },
    }
  }, [selectedRing, strokeProgress])

  const hoverLine = useMemo<GeoJSON.Feature<GeoJSON.LineString> | null>(() => {
    if (!hover || hover.h3 === selectedH3) return null
    const ring = cellToBoundary(hover.h3, true) as [number, number][]
    return {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: ring },
    }
  }, [hover, selectedH3])

  const handleMouseMove = useCallback(
    (e: MapLayerMouseEvent) => {
      if (!canHover) return
      const orig = e.originalEvent
      if (orig && 'pointerType' in orig && (orig as PointerEvent).pointerType === 'touch') return
      if (orig && 'buttons' in orig && orig.buttons !== 0) return
      const now = performance.now()
      if (now - lastHoverAt.current < 45) return
      lastHoverAt.current = now

      const feature = e.features?.[0]
      if (!feature) {
        setHover(null)
        return
      }
      const props = feature.properties as Record<string, unknown> | undefined
      const h3 = typeof props?.h3 === 'string' ? props.h3 : latLngToCell(e.lngLat.lat, e.lngLat.lng, 8)
      const rawBest = typeof props?.best === 'string' ? props.best : ''
      const bestScore = Number(props?.bestScore ?? 0)
      const viewScore = view === 'BEST' ? bestScore : Number(props?.[view] ?? 0)
      const activeId = view === 'BEST' ? (CARRIER_IDS.includes(rawBest as never) ? rawBest : null) : view
      const hasScore = viewScore > 0 && activeId !== null

      setHover({
        h3,
        x: orig.clientX,
        y: orig.clientY,
        carrier: hasScore ? CARRIERS[activeId as keyof typeof CARRIERS].label : null,
        color: hasScore ? CARRIERS[activeId as keyof typeof CARRIERS].color : null,
        score: hasScore ? viewScore : null,
      })
    },
    [canHover, view],
  )

  const clearHover = useCallback(() => {
    lastHoverAt.current = 0
    setHover(null)
  }, [])

  useEffect(() => () => canvasCleanupRef.current?.(), [])

  return (
    <>
      <Map
        ref={setMergedRef}
        initialViewState={{ longitude: 100.5018, latitude: 13.7563, zoom: 10.5 }}
        minZoom={4.5}
        // Keep the camera around Thailand (set here: react-map-gl's maxBounds type lags maplibre 6).
        onLoad={(e) => {
          const map = e.target
          attachMissingImageHandler({ getMap: () => map } as MapRef)
          map.setMaxBounds([95.5, 4.5, 107.5, 21.5])
          // The credits must be readable first; MapLibre folds them itself as soon as the map is dragged.
          if (matchMedia('(max-width: 720px)').matches) setTimeout(() => collapseAttribution(map), 5000)
          const firstSymbol = map.getStyle()?.layers.find((l) => l.type === 'symbol')?.id
          if (firstSymbol) setLabelLayerId(firstSymbol)
          canvasCleanupRef.current?.()
          const canvas = map.getCanvas()
          canvas.addEventListener('mouseleave', clearHover)
          canvas.addEventListener('pointerleave', clearHover)
          canvasCleanupRef.current = () => {
            canvas.removeEventListener('mouseleave', clearHover)
            canvas.removeEventListener('pointerleave', clearHover)
          }
          onLoad?.()
        }}
        onStyleData={(e) => {
          attachMissingImageHandler({ getMap: () => e.target } as MapRef)
        }}
        mapStyle={BASE_STYLE}
        interactiveLayerIds={coverage ? ['coverage-fill'] : undefined}
        onClick={(e) => onPick({ lat: e.lngLat.lat, lng: e.lngLat.lng })}
        onDragStart={clearHover}
        onMoveStart={clearHover}
        onMouseMove={canHover ? handleMouseMove : undefined}
        onMouseOut={canHover ? clearHover : undefined}
        onMouseLeave={canHover ? clearHover : undefined}
        attributionControl={false}
        cursor="crosshair"
        style={{ position: 'absolute', inset: 0 }}
      >
        <AttributionControl
          compact
          position={isPhone ? 'top-right' : 'bottom-right'}
          customAttribution={attribution}
        />
        {coverage?.kind === 'geojson' && (
          <Source id="coverage" type="geojson" data={coverage.data}>
            <Layer id="coverage-fill" type="fill" beforeId={labelLayerId} paint={fillPaint} />
            <Layer id="coverage-line" type="line" beforeId={labelLayerId} minzoom={11} paint={LINE_PAINT} />
          </Source>
        )}
        {coverage?.kind === 'vector' && (
          <Source id="coverage" type="vector" url={coverage.url}>
            <Layer
              id="coverage-fill"
              type="fill"
              source-layer={coverage.sourceLayer}
              beforeId={labelLayerId}
              paint={fillPaint}
            />
            <Layer
              id="coverage-line"
              type="line"
              source-layer={coverage.sourceLayer}
              beforeId={labelLayerId}
              minzoom={11}
              paint={LINE_PAINT}
            />
          </Source>
        )}
        {hoverLine && (
          <Source id="hover" type="geojson" data={hoverLine}>
            <Layer id="hover-line" type="line" paint={HOVER_LINE_PAINT} />
          </Source>
        )}
        {selectedLine && (
          <Source id="selected" type="geojson" data={selectedLine}>
            <Layer id="selected-line" type="line" paint={SELECTED_LINE_PAINT} />
          </Source>
        )}
        {pin && (
          <Marker longitude={pin.lng} latitude={pin.lat} anchor="center">
            <span key={`${pin.lat},${pin.lng}`} className="pin-wrap">
              <span className="pin-ripple" aria-hidden="true" />
              <span className="pin pin-drop" />
            </span>
          </Marker>
        )}
      </Map>
      {canHover && hover && (
        <div
          className="map-tooltip"
          aria-hidden="true"
          style={{ transform: `translate3d(${Math.round(hover.x + 14)}px, ${Math.round(hover.y - 30)}px, 0)` }}
        >
          {hover.carrier && hover.score !== null ? (
            <>
              <span className="swatch" style={{ background: hover.color ?? 'var(--grey)' }} />
              <span className="map-tooltip-name">{hover.carrier}</span>
              <span className="map-tooltip-score">{hover.score.toFixed(1)}</span>
            </>
          ) : (
            <span className="map-tooltip-none">{t('cell.tooltipNoTower')}</span>
          )}
        </div>
      )}
    </>
  )
})
