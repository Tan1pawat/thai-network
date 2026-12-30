import { type CSSProperties, useEffect, useRef, useState } from 'react'
import type { LatLng } from '../data/types'
import { LangToggle, useT } from '../lib/i18n'
import { prefersReducedMotion, replay, useCountUp } from '../lib/motion'
import {
  ACTIVITIES,
  BUDGET_PRESETS,
  HOUR_LABELS,
  HOUR_LABELS_EN,
  needsOf,
  needText,
  THAI_AVG_GB,
  type Activity,
  type Level,
  type Prefs,
} from '../lib/prefs'
import { SearchBox } from './SearchBox'
import '../styles/landing.css'
import '../styles/onboarding.css'

// First-visit flow: 0 landing → 1 usage → 2 budget → 3 where. Three questions, nothing else:
// plan types (postpaid / prepaid / yearly) are tabs in the results.
// Opened again from a result chip, it shows one step and saves straight back.

export type Step = 0 | 1 | 2 | 3
const LAST: Step = 3

interface Props {
  initial: Prefs
  startStep: Step
  /** Opened from the results to change one answer. */
  editing: boolean
  locating: boolean
  /** Ask the browser for GPS. Resolves false when denied or failed. */
  onLocate: () => Promise<boolean>
  onPlace: (p: LatLng, name: string) => void
  /** where: 'map' = the user will tap the map; null = keep the current pin. */
  onDone: (prefs: Prefs, where: 'map' | null) => void
  onSkip: () => void
}

const EST_DOTS = 8
const UNLIMITED_GB_SCALE = 150

function isFocusable(el: HTMLElement): boolean {
  return el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden'
}

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(isFocusable)
}

export function Onboarding({ initial, startStep, editing, locating, onLocate, onPlace, onDone, onSkip }: Props) {
  const { lang, t } = useT()
  const [step, setStep] = useState<Step>(startStep)
  const [dir, setDir] = useState<1 | -1>(1)
  const [exiting, setExiting] = useState(false)
  const [prefs, setPrefs] = useState<Prefs>(initial)
  const [budgetMs, setBudgetMs] = useState(0)
  const [searching, setSearching] = useState(false)
  const [gpsError, setGpsError] = useState(false)

  const dialogRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  const exitTimerRef = useRef<number | null>(null)
  const depthRef = useRef(0)
  const prevStepRef = useRef<Step>(startStep)
  const fromPopRef = useRef(false)
  const onSkipRef = useRef(onSkip)

  useEffect(() => {
    onSkipRef.current = onSkip
  }, [onSkip])

  // Keep background inert while the dialog is open (including lazily mounted children like MapView).
  useEffect(() => {
    const initialDialog = dialogRef.current ?? document.querySelector<HTMLElement>('.onb[role="dialog"]')
    const app = initialDialog?.closest('.app')
    if (!app) return
    const added = new Set<HTMLElement>()
    const markSiblings = () => {
      const currentDialog = dialogRef.current ?? document.querySelector<HTMLElement>('.onb[role="dialog"]')
      for (const child of Array.from(app.children)) {
        // the intro overlay stays clickable: a tap anywhere skips it
        if (child !== currentDialog && child instanceof HTMLElement && !child.classList.contains('intro') && !child.hasAttribute('inert')) {
          child.setAttribute('inert', '')
          added.add(child)
        }
      }
    }
    markSiblings()
    const obs = new MutationObserver(markSiblings)
    obs.observe(app, { childList: true })
    return () => {
      obs.disconnect()
      for (const el of added) el.removeAttribute('inert')
    }
  }, [])

  // Keyboard trap (Tab / Shift+Tab) and Escape = skip/cancel.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onSkipRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const dialog = dialogRef.current ?? document.querySelector<HTMLElement>('.onb[role="dialog"]')
      if (!dialog) return
      const focusables = getFocusableElements(dialog)
      if (focusables.length === 0) {
        e.preventDefault()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (!active || !dialog.contains(active)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
        return
      }
      const activeIdx = focusables.indexOf(active)
      if (activeIdx === -1) {
        // Focus is on a programmatic target like the step heading (tabindex="-1").
        e.preventDefault()
        if (e.shiftKey) {
          last.focus()
        } else {
          const after = focusables.find((el) => Boolean(active.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))
          ;(after ?? first).focus()
        }
      } else if (e.shiftKey && activeIdx === 0) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && activeIdx === focusables.length - 1) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  // Browser history: push per step and handle Back/Forward while keeping answers.
  useEffect(() => {
    if (editing) return
    const current = (window.history.state ?? {}) as Record<string, unknown>
    window.history.replaceState({ ...current, onbStep: startStep, onbDepth: 0 }, '')
    const onPop = (e: PopStateEvent) => {
      const state = e.state as { onbStep?: unknown; onbDepth?: unknown } | null
      if (!state || typeof state.onbStep !== 'number') return
      const target = state.onbStep
      if (target < 0 || target > LAST) return
      depthRef.current = typeof state.onbDepth === 'number' ? state.onbDepth : 0
      const nextStep = target as Step
      if (nextStep === prevStepRef.current) return
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current)
        exitTimerRef.current = null
      }
      setExiting(false)
      fromPopRef.current = true
      setDir(nextStep === 0 ? 1 : nextStep < prevStepRef.current ? -1 : 1)
      setStep(nextStep)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [editing, startStep])

  // Push history when moving to a new step & move focus to the step heading.
  useEffect(() => {
    if (prevStepRef.current !== step) {
      prevStepRef.current = step
      if (fromPopRef.current) {
        fromPopRef.current = false
      } else if (!editing) {
        const nextDepth = depthRef.current + 1
        depthRef.current = nextDepth
        const current = (window.history.state ?? {}) as Record<string, unknown>
        window.history.pushState({ ...current, onbStep: step, onbDepth: nextDepth }, '')
      }
    }
    const target = headingRef.current ?? document.querySelector<HTMLElement>('.onb[role="dialog"] .onb-title')
    if (target) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
    }
  }, [step, editing])

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current)
    }
  }, [])

  const goToStep = (target: Step, nextDir: 1 | -1) => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current)
      exitTimerRef.current = null
    }
    if (prefersReducedMotion() || step === 0 || target === 0) {
      setExiting(false)
      setDir(nextDir)
      setStep(target)
      return
    }
    setExiting(true)
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null
      setExiting(false)
      setDir(nextDir)
      setStep(target)
    }, 150)
  }

  const setLevel = (a: Activity, l: Level | undefined) =>
    setPrefs((p) => {
      const uses = { ...p.uses }
      if (l === undefined) delete uses[a]
      else uses[a] = l
      return { ...p, uses }
    })

  const needs = needsOf(prefs)
  const picked = Object.keys(prefs.uses).length
  const hourLabels = lang === 'en' ? HOUR_LABELS_EN : HOUR_LABELS
  const targetGb = needs.gb === 'unlimited' ? UNLIMITED_GB_SCALE : needs.gb
  const animGb = useCountUp(targetGb, 400)
  const animBudget = useCountUp(prefs.budget, budgetMs)
  const litDots = needs.gb === 'unlimited' ? EST_DOTS : Math.max(1, Math.min(EST_DOTS, Math.round((needs.gb / UNLIMITED_GB_SCALE) * EST_DOTS)))

  const next = () => {
    if (step === 1 && picked === 0) {
      replay(actionsRef.current, 'm-shake')
      return
    }
    if (editing) {
      onDone(prefs, null)
    } else {
      goToStep(Math.min(LAST, step + 1) as Step, 1)
    }
  }

  const back = () => {
    if (editing) {
      onSkip()
      return
    }
    const prev = Math.max(0, step - 1) as Step
    if (prev === step) return
    // Keep dir = 1 when returning to landing so landing → step 1 slides forward.
    const nextDir: 1 | -1 = prev === 0 ? 1 : -1
    if (depthRef.current > 0) {
      fromPopRef.current = true
      window.history.back()
      goToStep(prev, nextDir)
    } else {
      goToStep(prev, nextDir)
    }
  }

  const useGps = async () => {
    setGpsError(false)
    if (await onLocate()) onDone(prefs, null)
    else setGpsError(true)
  }

  if (step === 0)
    return (
      <div className="onb" role="dialog" aria-modal="true" aria-label={t('onb.dialogAria')}>
        <div className="onb-card panel landing">
          <div className="landing-top m-fade" style={{ '--i': 0 } as CSSProperties}>
            <span className="landing-carriers-top">
              <i aria-hidden="true" />
              AIS · True · dtac · NT
            </span>
            <LangToggle />
          </div>

          <header className="landing-brand dotgrid m-rise" style={{ '--i': 1 } as CSSProperties}>
            <h1 className="brand-word m-dots">SIGNAL·TH</h1>
            <span className="label">{t('brand.tagline')}</span>
          </header>

          <div className="landing-hero m-rise" style={{ '--i': 2 } as CSSProperties} aria-hidden="true">
            <svg className="landing-hex" viewBox="-86 -78 172 156" fill="none">
              {[
                [0, 0, 0, 0.92],
                [-32.9, 0, 1, 0.64],
                [-16.5, 28.5, 1, 0.44],
                [-16.5, -28.5, 1, 0.72],
                [16.5, 28.5, 1, 0.54],
                [16.5, -28.5, 1, 0.36],
                [32.9, 0, 1, 0.78],
                [-65.8, 0, 2, 0.24],
                [-49.4, 28.5, 2, 0.16],
                [-32.9, 57, 2, 0.2],
                [-49.4, -28.5, 2, 0.34],
                [0, 57, 2, 0.26],
                [-32.9, -57, 2, 0.46],
                [32.9, 57, 2, 0.18],
                [0, -57, 2, 0.3],
                [49.4, 28.5, 2, 0.38],
                [32.9, -57, 2, 0.14],
                [49.4, -28.5, 2, 0.28],
                [65.8, 0, 2, 0.22],
              ].map(([x, y, ring, op], idx) => (
                <g key={idx} transform={`translate(${x} ${y})`}>
                  <g
                    className="landing-hex-cell"
                    style={{ '--ring': ring, '--k': idx % 6 } as CSSProperties}
                  >
                    <polygon
                      points="13.4,-7.7 13.4,7.7 0,15.5 -13.4,7.7 -13.4,-7.7 0,-15.5"
                      fill="var(--fg)"
                      fillOpacity={op * 0.85}
                      stroke="var(--fg)"
                      strokeOpacity={ring === 0 ? 1 : 0.28}
                      strokeWidth={ring === 0 ? 1.5 : 0.8}
                    />
                  </g>
                </g>
              ))}
              <g className="landing-hex-pin">
                <circle cx="0" cy="0" r="6" fill="var(--bg)" stroke="var(--fg)" strokeWidth="2.5" />
                <circle cx="0" cy="0" r="2.2" fill="var(--fg)" />
              </g>
            </svg>

            <div className="landing-meters">
              <span className="landing-meters-head">{t('onb.carriersLabel')}</span>
              {[
                ['AIS', 4],
                ['True', 4],
                ['dtac', 4],
                ['NT', 4],
              ].map(([name, lit], row) => (
                <div key={name} className="landing-meter-row">
                  <span className="landing-meter-name">{name}</span>
                  <span className="landing-meter-dots">
                    {[0, 1, 2, 3, 4].map((d) => (
                      <i
                        key={d}
                        data-on={d < (lit as number)}
                        style={{ '--row': row, '--d': d } as CSSProperties}
                      />
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="landing-copy m-rise" style={{ '--i': 3 } as CSSProperties}>
            <h2 ref={headingRef} tabIndex={-1} className="landing-title">{t('onb.landingTitle')}</h2>
            <p className="landing-desc">{t('onb.landingDesc')}</p>
          </div>

          <div className="landing-steps m-rise" style={{ '--i': 4 } as CSSProperties}>
            <span className="landing-steps-label">{t('onb.previewLabel')}</span>
            <ol className="landing-steps-list">
              <li className="landing-step">
                <span className="landing-step-num" aria-hidden="true">01</span>
                <span>{t('onb.previewQ1')}</span>
              </li>
              <li className="landing-step">
                <span className="landing-step-num" aria-hidden="true">02</span>
                <span>{t('onb.previewQ2')}</span>
              </li>
              <li className="landing-step">
                <span className="landing-step-num" aria-hidden="true">03</span>
                <span>{t('onb.previewQ3')}</span>
              </li>
            </ol>
          </div>

          <div className="landing-actions m-rise" style={{ '--i': 5 } as CSSProperties}>
            <button className="chip landing-btn landing-primary m-press" onClick={() => setStep(1)}>
              {t('onb.start')}
            </button>
            <button className="chip landing-btn landing-secondary m-press" onClick={onSkip}>
              {t('onb.viewMap')}
            </button>
            <p className="landing-meta">{t('onb.landingMeta')}</p>
          </div>
        </div>
      </div>
    )

  return (
    <div ref={dialogRef} className="onb" role="dialog" aria-modal="true" aria-label={t('onb.dialogAria')}>
      <div className="onb-card panel">
        {/* DOM puts step content first so Tab lands on options before Skip/Lang; .onb-top uses order: -1 to stay on top visually. */}
        <div key={step} className="onb-body" data-dir={dir} data-exiting={exiting || undefined}>
          {step === 1 && (
            <>
              <h2 ref={headingRef} tabIndex={-1} className="onb-title">
                {t('onb.s1Title')}
              </h2>
              <span className="label onb-note">{t('onb.s1Note')}</span>
              <div className="uses">
                {ACTIVITIES.map((a) => {
                  const level = prefs.uses[a.id]
                  const on = level !== undefined
                  const name = lang === 'en' ? a.en : a.th
                  const hint = lang === 'en' ? a.hintEn : a.hint
                  return (
                    <div key={a.id} className="use tile" data-on={on}>
                      <button
                        type="button"
                        className="use-main"
                        aria-pressed={on}
                        onClick={(e) => {
                          setLevel(a.id, on ? undefined : 1)
                          if (!on) replay(e.currentTarget.closest('.use'), 'm-pop')
                        }}
                      >
                        <span className="onb-option-th">
                          {on && (
                            <span className="use-bullet" aria-hidden="true">
                              {'● '}
                            </span>
                          )}
                          {name}
                        </span>
                        <span className="label">{hint}</span>
                      </button>
                      {on && a.id !== 'home' && (
                        <div className="use-hours" role="group" aria-label={t('onb.hoursAria', { name })}>
                          {hourLabels.map((h, i) => (
                            <button
                              key={h}
                              type="button"
                              className="chip"
                              aria-pressed={level === i}
                              onClick={(e) => {
                                setLevel(a.id, i as Level)
                                replay(e.currentTarget, 'm-pop')
                              }}
                            >
                              {h}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 ref={headingRef} tabIndex={-1} className="onb-title">
                {t('onb.s2Title')}
              </h2>
              <div className="card-head">
                <span className="label">{t('onb.budgetLabel')}</span>
                <span>
                  <span className="digits onb-budget-digits">
                    <span className="sr-only">{prefs.budget.toLocaleString()}</span>
                    <span aria-hidden="true">{Math.round(animBudget).toLocaleString()}</span>
                  </span>
                  <span className="unit">{t('unit.thb')}</span>
                </span>
              </div>
              <input
                className="range"
                type="range"
                min={100}
                max={2000}
                step={50}
                value={prefs.budget}
                onChange={(e) => {
                  setBudgetMs(0)
                  setPrefs((p) => ({ ...p, budget: Number(e.target.value) }))
                }}
                aria-label={t('onb.budgetAria')}
              />
              <div className="filter">
                {BUDGET_PRESETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    className="chip"
                    aria-pressed={prefs.budget === b}
                    onClick={() => {
                      setBudgetMs(500)
                      setPrefs((p) => ({ ...p, budget: b }))
                    }}
                  >
                    {b.toLocaleString()}
                  </button>
                ))}
              </div>
              <p className="label onb-note">{t('onb.yearlyNote')}</p>
            </>
          )}

          {step === 3 && (
            <>
              <h2 ref={headingRef} tabIndex={-1} className="onb-title">
                {t('onb.s3Title')}
              </h2>
              <p className="hint">{t('onb.s3Desc')}</p>
              <div className="onb-options">
                <Option on={locating} title={locating ? t('onb.locating') : t('onb.optGps')} sub={t('onb.optGpsSub')} onClick={useGps} />
                <Option on={searching} title={t('onb.optSearch')} sub={t('onb.optSearchSub')} onClick={() => setSearching(true)} />
                <Option on={false} title={t('onb.optMap')} sub={t('onb.optMapSub')} onClick={() => onDone(prefs, 'map')} />
              </div>
              {gpsError && <p className="label notice">{t('onb.gpsError')}</p>}
              {searching && (
                <SearchBox
                  onPick={(p, name) => {
                    onDone(prefs, null)
                    onPlace(p, name)
                  }}
                  locating={locating}
                  onLocate={useGps}
                  autoFocus
                  showGps={false}
                />
              )}
              <p className="label onb-note">{t('onb.privacyNote')}</p>
            </>
          )}
        </div>

        <div className="onb-actions onb-footer" ref={actionsRef}>
          {step === 1 && (
            <div className="onb-est" role="status" aria-live="polite">
              {picked === 0 ? (
                <p className="onb-err">{t('onb.pickOne')}</p>
              ) : (
                <>
                  <div className="onb-est-top">
                    <span className="onb-est-val">
                      <span className="sr-only">{needText(needs, lang)}</span>
                      <span aria-hidden="true">
                        {needs.gb === 'unlimited'
                          ? lang === 'en'
                            ? 'Unlimited data'
                            : 'เน็ตไม่อั้น'
                          : `≈ ${Math.round(animGb)} GB/${lang === 'en' ? 'month' : 'เดือน'}`}
                        {` · ≥ ${needs.mbps} Mbps`}
                      </span>
                    </span>
                    <span className="onb-est-meter" role="img" aria-label={t('onb.meterAria', { level: litDots, max: EST_DOTS })}>
                      {Array.from({ length: EST_DOTS }, (_, i) => {
                        const lit = i < litDots
                        return <i key={`${i}-${lit}`} data-on={lit} className={lit ? 'm-pop' : undefined} />
                      })}
                    </span>
                  </div>
                  <p className="label onb-est-sub">
                    {needs.gb === 'unlimited'
                      ? t('onb.vsAvgUnlimited', { avg: THAI_AVG_GB })
                      : t('onb.vsAvg', { gb: needs.gb, avg: THAI_AVG_GB })}
                  </p>
                </>
              )}
            </div>
          )}

          <div className="onb-nav">
            <button type="button" className="chip" onClick={back}>
              {editing ? t('common.cancel') : t('common.back')}
            </button>
            {step < LAST && (
              <button
                type="button"
                className="chip onb-primary"
                aria-disabled={(step === 1 && picked === 0) || undefined}
                onClick={next}
              >
                {editing ? t('common.save') : t('common.next')}
              </button>
            )}
          </div>
        </div>

        <div className="onb-top">
          {!editing && (
            <span className="onb-dots" aria-label={t('onb.stepAria', { step, total: LAST })}>
              {[1, 2, 3].map((i) => {
                const on = i <= step
                return <i key={`${i}-${on}`} data-on={on} className={on ? 'm-pop' : undefined} />
              })}
            </span>
          )}
          <span className="label">{editing ? t('onb.edit') : `${step} / ${LAST}`}</span>
          <div className="onb-top-end">
            {!editing && (
              <button type="button" className="label onb-skip" onClick={onSkip}>
                {t('onb.skipToMap')}
              </button>
            )}
            <LangToggle />
          </div>
        </div>
      </div>
    </div>
  )
}

function Option({ on, title, sub, onClick }: { on: boolean; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" className="onb-option tile" aria-pressed={on} onClick={onClick}>
      <span className="onb-option-th">{title}</span>
      <span className="label">{sub}</span>
    </button>
  )
}
