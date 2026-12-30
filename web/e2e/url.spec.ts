import { expect, test } from '@playwright/test'
import { loadPrefs } from '../src/lib/prefs'
import { atParam, parseAt, THAILAND_CENTER } from '../src/lib/url'

// Pure-function checks: no page, no map. Both helpers guard data the app cannot trust
// (a hand-edited localStorage entry, a shared link typed by someone else).

test.describe('parseAt', () => {
  test('no ?at means no pin', () => {
    expect(parseAt('')).toEqual({ kind: 'none' })
    expect(parseAt('?q=abc')).toEqual({ kind: 'none' })
  })

  test('a Bangkok pin inside Thailand is ok', () => {
    expect(parseAt('?at=13.7462,100.5347')).toEqual({ kind: 'ok', lat: 13.7462, lng: 100.5347 })
    expect(parseAt('#at=13.7462,100.5347')).toEqual({ kind: 'ok', lat: 13.7462, lng: 100.5347 })
    // the leading "?" is optional: callers may pass location.search or the raw query
    expect(parseAt('at=13.7462,100.5347')).toEqual({ kind: 'ok', lat: 13.7462, lng: 100.5347 })
  })

  test('the bbox edges count as inside', () => {
    expect(parseAt('?at=5.5,97.3')).toEqual({ kind: 'ok', lat: 5.5, lng: 97.3 })
    expect(parseAt('?at=20.6,105.7')).toEqual({ kind: 'ok', lat: 20.6, lng: 105.7 })
  })

  test('out-of-range or non-numeric coordinates are invalid, not a silent skip', () => {
    expect(parseAt('?at=91,200')).toEqual({ kind: 'invalid', raw: '91,200' })
    expect(parseAt('?at=abc')).toEqual({ kind: 'invalid', raw: 'abc' })
    expect(parseAt('?at=13.7')).toEqual({ kind: 'invalid', raw: '13.7' })
    expect(parseAt('?at=')).toEqual({ kind: 'invalid', raw: '' })
    expect(parseAt('?at=,100.5')).toEqual({ kind: 'invalid', raw: ',100.5' })
    expect(parseAt('?at=NaN,NaN')).toEqual({ kind: 'invalid', raw: 'NaN,NaN' })
    expect(parseAt('?at=-91,100.5')).toEqual({ kind: 'invalid', raw: '-91,100.5' })
    expect(parseAt('?at=13.7,181')).toEqual({ kind: 'invalid', raw: '13.7,181' })
  })

  test('valid coordinates outside Thailand are flagged outside, not ok', () => {
    expect(parseAt('?at=0,0')).toEqual({ kind: 'outside', lat: 0, lng: 0 })
    expect(parseAt('?at=51.5074,-0.1278')).toEqual({ kind: 'outside', lat: 51.5074, lng: -0.1278 })
  })

  test('extra segments are ignored, the first two numbers win', () => {
    expect(parseAt('?at=13.7462,100.5347,9')).toEqual({ kind: 'ok', lat: 13.7462, lng: 100.5347 })
  })
})

test.describe('atParam', () => {
  test('formats with 5 decimals', () => {
    expect(atParam(13.7462, 100.5347)).toBe('13.74620,100.53470')
    expect(atParam(THAILAND_CENTER.lat, THAILAND_CENTER.lng)).toBe('13.75630,100.50180')
  })

  test('round-trips through parseAt', () => {
    const link = `?at=${atParam(THAILAND_CENTER.lat, THAILAND_CENTER.lng)}`
    expect(parseAt(link)).toEqual({ kind: 'ok', lat: 13.7563, lng: 100.5018 })
  })

  test('the fallback centre is in Thailand', () => {
    expect(parseAt(`?at=${atParam(THAILAND_CENTER.lat, THAILAND_CENTER.lng)}`).kind).toBe('ok')
  })
})

test.describe('loadPrefs', () => {
  const KEY = 'signal-th.prefs.v2'
  const store = new Map<string, string>()

  test.beforeEach(() => {
    store.clear()
    // Node has no localStorage: a tiny fake is enough, prefs.ts only uses getItem here
    ;(globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    }
  })

  test.afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage
  })

  const withRaw = (raw: string) => {
    store.set(KEY, raw)
    return loadPrefs()
  }

  test('nothing stored: onboarding', () => {
    expect(loadPrefs()).toBeNull()
  })

  test('a JSON array is not prefs: onboarding', () => {
    expect(withRaw('[]')).toBeNull()
  })

  test('non-object JSON: onboarding', () => {
    expect(withRaw('"x"')).toBeNull()
    expect(withRaw('5')).toBeNull()
    expect(withRaw('null')).toBeNull()
    expect(withRaw('{oops')).toBeNull()
  })

  test('budget only, no usable activity: onboarding', () => {
    expect(withRaw('{"budget":-5}')).toBeNull()
    expect(withRaw('{"uses":{}}')).toBeNull()
  })

  test('unknown activity ids and bad levels are dropped', () => {
    expect(withRaw('{"uses":{"social":2,"bogus":1,"video":9,"calls":"1"},"budget":500}')).toEqual({
      uses: { social: 2 },
      budget: 500,
    })
  })

  test('only bad activities left: onboarding', () => {
    expect(withRaw('{"uses":{"social":3,"nope":1},"budget":500}')).toBeNull()
  })

  test('uses that is not an object: onboarding', () => {
    expect(withRaw('{"uses":[1,2]}')).toBeNull()
    expect(withRaw('{"uses":"social"}')).toBeNull()
  })

  test('home accepts any level', () => {
    expect(withRaw('{"uses":{"home":0},"budget":500}')).toEqual({ uses: { home: 0 }, budget: 500 })
    expect(withRaw('{"uses":{"home":2},"budget":500}')).toEqual({ uses: { home: 2 }, budget: 500 })
  })

  test('budget is clamped to 100–2000 and rounded to 50', () => {
    expect(withRaw('{"uses":{"social":1},"budget":-5}')?.budget).toBe(100)
    expect(withRaw('{"uses":{"social":1},"budget":0}')?.budget).toBe(100)
    expect(withRaw('{"uses":{"social":1},"budget":5000}')?.budget).toBe(2000)
    expect(withRaw('{"uses":{"social":1},"budget":340}')?.budget).toBe(350)
    expect(withRaw('{"uses":{"social":1},"budget":500}')?.budget).toBe(500)
  })

  test('a missing or non-numeric budget falls back to the default', () => {
    expect(withRaw('{"uses":{"social":1}}')?.budget).toBe(500)
    expect(withRaw('{"uses":{"social":1},"budget":"800"}')?.budget).toBe(500)
    expect(withRaw('{"uses":{"social":1},"budget":null}')?.budget).toBe(500)
  })

  test('a well-formed entry loads as saved', () => {
    expect(withRaw('{"uses":{"social":1,"video":2},"budget":800}')).toEqual({
      uses: { social: 1, video: 2 },
      budget: 800,
    })
  })
})
