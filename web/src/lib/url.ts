// Shareable links: `#at=lat,lng` opens the app with a pin there. The spot sits after the `#` because browsers never
// send that part to a server: with `?at=` a reload or a shared link would put exact coordinates in the host's logs.
// Old `?at=` links still open. Parsing lives here (pure, no DOM) so the UI and the tests share one definition.

export type AtLink =
  | { kind: 'none' }
  | { kind: 'ok'; lat: number; lng: number }
  | { kind: 'invalid'; raw: string }
  | { kind: 'outside'; lat: number; lng: number }

/** Fallback view when a link points outside Thailand or there is no link at all. */
export const THAILAND_CENTER = { lat: 13.7563, lng: 100.5018 }

/** Thailand's bounding box: a pin inside it can be resolved to a coverage cell. */
const BBOX = { minLat: 5.5, maxLat: 20.6, minLng: 97.3, maxLng: 105.7 }

/** Strict number parsing: `Number('')` is 0 and `Number('  ')` is 0, which must not become a valid pin. */
function num(s: string): number {
  const t = s.trim()
  return t === '' ? Number.NaN : Number(t)
}

/**
 * Reads `at=lat,lng` from a hash or search string (with or without the leading `#` or `?`).
 * Takes the first two comma-separated numbers; anything else is a broken link, not a silent default.
 */
export function parseAt(search: string): AtLink {
  const at = new URLSearchParams(search.replace(/^#/, '')).get('at')
  if (at === null) return { kind: 'none' }

  const parts = at.split(',')
  if (parts.length < 2) return { kind: 'invalid', raw: at }
  const lat = num(parts[0])
  const lng = num(parts[1])
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { kind: 'invalid', raw: at }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return { kind: 'invalid', raw: at }
  if (lat < BBOX.minLat || lat > BBOX.maxLat || lng < BBOX.minLng || lng > BBOX.maxLng) {
    return { kind: 'outside', lat, lng }
  }
  return { kind: 'ok', lat, lng }
}

/** The link in the address bar: the part after `#` first, then the older `?at=` form. */
export function linkFrom(loc: { hash: string; search: string }): AtLink {
  const fromHash = parseAt(loc.hash)
  return fromHash.kind === 'none' ? parseAt(loc.search) : fromHash
}

/** Inverse of `parseAt` for the part we generate: `13.74620,100.53470` (5 decimals ≈ 1 m). */
export function atParam(lat: number, lng: number): string {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`
}
