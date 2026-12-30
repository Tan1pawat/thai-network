import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { placeSource } from '../data'
import type { LatLng, Place } from '../data/types'
import { useT } from '../lib/i18n'
import { replay } from '../lib/motion'
import '../styles/search.css'

interface Props {
  /** name: the chosen place's display name (in the current language). */
  onPick: (p: LatLng, name: string) => void
  locating: boolean
  onLocate: () => void
  autoFocus?: boolean
  /** Hide the GPS button where the screen already offers its own (onboarding step 3). */
  showGps?: boolean
}

const MAX_LEN = 80
const MAX_QUOTE = 24
const DEBOUNCE_MS = 150

type Status = 'idle' | 'pending' | 'done' | 'failed'

export function SearchBox({ onPick, locating, onLocate, autoFocus, showGps = true }: Props) {
  const { lang, t } = useT()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [status, setStatus] = useState<Status>('idle')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Bumped on every new query (and on unmount) so stale responses never land.
  const seqRef = useRef(0)
  const baseId = `search-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const listId = `${baseId}-listbox`
  const optionId = (i: number) => `${baseId}-opt-${i}`

  // Warm the place index while the browser is idle (fallback: timer), so the first search is not a cold fetch.
  useEffect(() => {
    const warm = () => placeSource.prefetch?.()
    const idle = typeof requestIdleCallback === 'function' ? requestIdleCallback(warm, { timeout: 2000 }) : undefined
    const timer = idle === undefined ? setTimeout(warm, 2000) : undefined
    return () => {
      if (idle !== undefined && typeof cancelIdleCallback === 'function') cancelIdleCallback(idle)
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [])

  useEffect(
    () => () => {
      seqRef.current++
      if (timerRef.current !== undefined) clearTimeout(timerRef.current)
    },
    [],
  )

  const cancel = () => {
    seqRef.current++
    if (timerRef.current !== undefined) {
      clearTimeout(timerRef.current)
      timerRef.current = undefined
    }
  }

  const search = (value: string) => {
    const query = value.trim()
    if (!query) {
      setResults([])
      setStatus('idle')
      return
    }
    setResults([])
    setStatus('pending')
    const id = ++seqRef.current
    timerRef.current = setTimeout(() => {
      timerRef.current = undefined
      placeSource
        .search(value)
        .then((r) => {
          if (seqRef.current !== id) return
          setResults(r)
          setStatus('done')
          if (r.length === 0) replay(inputRef.current, 'm-shake')
        })
        .catch(() => {
          if (seqRef.current !== id) return
          setResults([])
          setStatus('failed')
        })
    }, DEBOUNCE_MS)
  }

  const onChange = (raw: string) => {
    const value = raw.slice(0, MAX_LEN)
    setQ(value)
    setOpen(true)
    setActive(-1)
    cancel()
    if (value.trim() === '') {
      setResults([])
      setStatus('idle')
      return
    }
    search(value)
  }

  const clear = () => {
    cancel()
    setQ('')
    setResults([])
    setStatus('idle')
    setActive(-1)
  }

  const choose = (p: Place) => {
    const name = lang === 'en' && p.name_en ? p.name_en : p.name_th
    cancel()
    setQ(name)
    setOpen(false)
    setActive(-1)
    setResults([])
    setStatus('idle')
    onPick({ lat: p.lat, lng: p.lng }, name)
  }

  const trimmed = q.trim()
  const quote = trimmed.slice(0, MAX_QUOTE)
  const popupOpen = open && trimmed !== ''
  const pending = status === 'pending'
  const failed = status === 'failed'
  const showResults = popupOpen && status === 'done' && results.length > 0
  const activeOption = showResults && active >= 0 && active < results.length ? active : -1

  useEffect(() => {
    if (activeOption < 0) return
    document.getElementById(`${baseId}-opt-${activeOption}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeOption, baseId])

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (status !== 'done' || results.length === 0) return
      e.preventDefault()
      if (!open) {
        setOpen(true)
        setActive(e.key === 'ArrowDown' ? 0 : results.length - 1)
        return
      }
      setActive((i) => {
        if (e.key === 'ArrowDown') return i < 0 ? 0 : (i + 1) % results.length
        return i < 0 ? results.length - 1 : (i - 1 + results.length) % results.length
      })
      return
    }
    if (e.key === 'Enter') {
      if (!open || status !== 'done' || results.length === 0) return
      const pick = results[active >= 0 && active < results.length ? active : 0]
      if (pick) {
        e.preventDefault()
        choose(pick)
      }
      return
    }
    if (e.key === 'Escape') {
      if (popupOpen) {
        e.preventDefault()
        setOpen(false)
        setActive(-1)
      } else if (q) {
        e.preventDefault()
        clear()
      }
      return
    }
    if (e.key === 'Tab') {
      setOpen(false)
      setActive(-1)
    }
  }

  return (
    <div
      className={`search${showGps ? '' : ' no-gps'}`}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setOpen(false)
          setActive(-1)
        }
      }}
    >
      <div className="search-row">
        <input
          ref={inputRef}
          className="search-input"
          autoFocus={autoFocus}
          placeholder={t('search.placeholder')}
          value={q}
          maxLength={MAX_LEN}
          role="combobox"
          aria-label={t('search.aria')}
          aria-expanded={popupOpen}
          aria-controls={showResults ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={activeOption >= 0 ? optionId(activeOption) : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => {
            placeSource.prefetch?.()
            if (q.trim() !== '' && results.length > 0) setOpen(true)
          }}
        />
        {showGps && (
          <button type="button" className="gps" onClick={onLocate} aria-label={t('search.gpsAria')} data-live={locating}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="6" />
              <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
            </svg>
          </button>
        )}
      </div>

      {popupOpen && failed && (
        <p className="search-status search-offline" role="status" aria-live="polite">
          {t('search.offline')}
        </p>
      )}

      {popupOpen && pending && (
        <div className="search-status search-loading" role="status" aria-live="polite" aria-busy="true">
          <span className="search-dots" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="search-dot m-fade" style={{ '--i': i } as CSSProperties} />
            ))}
          </span>
          <span>{t('search.loading')}</span>
        </div>
      )}

      {popupOpen && status === 'done' && results.length === 0 && (
        <p className="search-status search-empty" role="status" aria-live="polite">
          {t('search.notFound', { q: quote })}
        </p>
      )}

      {showResults && (
        <ul className="results" id={listId} role="listbox" aria-label={t('search.results')}>
          {results.map((p, i) => (
            <li
              key={p.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'is-active' : undefined}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(p)}
            >
              <span className="result-name">{lang === 'en' && p.name_en ? p.name_en : p.name_th}</span>
              <span className="label result-meta">{p.province}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
