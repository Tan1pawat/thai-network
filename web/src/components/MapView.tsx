import { cellToBoundary } from 'h3-js'
import type { FillLayerSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { forwardRef, useMemo } from 'react'
import Map, { Layer, Marker, Source, type MapRef } from 'react-map-gl/maplibre'
import type { CoverageSpec, LatLng } from '../data/types'
import { CARRIER_IDS, CARRIERS, type CarrierView } from '../lib/carriers'
import '../lib/maplibre'

// OpenFreeMap: free, no key, no view limit.
const BASE_STYLE = 'https://tiles.openfreemap.org/styles/dark'
const LINE_PAINT = { 'line-color': '#000000', 'line-width': 0.6, 'line-opacity': 0.5 }

interface Props {
  coverage: CoverageSpec | null
  attribution: string
  view: CarrierView
  pin: LatLng | null
  selectedH3: string | null
  onPick: (p: LatLng) => void
  onLoad?: () => void
}

export const MapView = forwardRef<MapRef, Props>(function MapView({ coverage, attribution, view, pin, selectedH3, onPick, onLoad }, ref) {
  // Hexagons with a score take the carrier color, stronger with the score. Hexagons with no tower
  // data but with Ookla speed tests (people do get a signal there) are a faint grey.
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
        ['interpolate', ['linear'], score, 0, 0.04, 1, 0.1, 5, 0.72],
        ['==', ['coalesce', ['get', 'ook'], 0], 1],
        0.14,
        0,
      ],
    } as unknown as FillLayerSpecification['paint']
  }, [view])

  const selected = useMemo<GeoJSON.Feature<GeoJSON.Polygon> | null>(() => {
    if (!selectedH3) return null
    const ring = cellToBoundary(selectedH3, true)
    return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } }
  }, [selectedH3])

  return (
    <Map
      ref={ref}
      initialViewState={{ longitude: 100.5018, latitude: 13.7563, zoom: 10.5 }}
      minZoom={4.5}
      // Keep the camera around Thailand (set here: react-map-gl's maxBounds type lags maplibre 6).
      onLoad={(e) => {
        e.target.setMaxBounds([95.5, 4.5, 107.5, 21.5])
        onLoad?.()
      }}
      mapStyle={BASE_STYLE}
      onClick={(e) => onPick({ lat: e.lngLat.lat, lng: e.lngLat.lng })}
      attributionControl={{ compact: true, customAttribution: attribution }}
      cursor="crosshair"
      style={{ position: 'absolute', inset: 0 }}
    >
      {coverage?.kind === 'geojson' && (
        <Source id="coverage" type="geojson" data={coverage.data}>
          <Layer id="coverage-fill" type="fill" paint={fillPaint} />
          <Layer id="coverage-line" type="line" minzoom={11} paint={LINE_PAINT} />
        </Source>
      )}
      {coverage?.kind === 'vector' && (
        <Source id="coverage" type="vector" url={coverage.url}>
          <Layer id="coverage-fill" type="fill" source-layer={coverage.sourceLayer} paint={fillPaint} />
          <Layer id="coverage-line" type="line" source-layer={coverage.sourceLayer} minzoom={11} paint={LINE_PAINT} />
        </Source>
      )}
      {selected && (
        <Source id="selected" type="geojson" data={selected}>
          <Layer id="selected-line" type="line" paint={{ 'line-color': '#F2F2F2', 'line-width': 2 }} />
        </Source>
      )}
      {pin && (
        <Marker longitude={pin.lng} latitude={pin.lat} anchor="center">
          <span className="pin" />
        </Marker>
      )}
    </Map>
  )
})
