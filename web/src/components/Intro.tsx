import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../lib/motion'
import '../styles/intro.css'

const SESSION_KEY = 'signal-th.intro'
const LEAVE_MS = 1100
const END_MS = 1450

function shouldShowIntro(): boolean {
  if (typeof window === 'undefined') return false
  if (prefersReducedMotion()) return false
  const params = new URLSearchParams(window.location.search)
  if (params.has('nointro') || params.has('at')) return false
  try {
    return sessionStorage.getItem(SESSION_KEY) !== '1'
  } catch {
    return true
  }
}

export function Intro() {
  const [show, setShow] = useState(shouldShowIntro)
  const [leaving, setLeaving] = useState(false)
  const dismissedRef = useRef(false)

  const skip = useCallback(() => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    setShow(false)
  }, [])

  useEffect(() => {
    if (!show) return
    try {
      sessionStorage.setItem(SESSION_KEY, '1')
    } catch {
      // sessionStorage unavailable (e.g. private mode)
    }

    const leaveTimer = window.setTimeout(() => setLeaving(true), LEAVE_MS)
    const endTimer = window.setTimeout(() => {
      dismissedRef.current = true
      setShow(false)
    }, END_MS)

    const onKey = () => skip()
    window.addEventListener('keydown', onKey)

    return () => {
      window.clearTimeout(leaveTimer)
      window.clearTimeout(endTimer)
      window.removeEventListener('keydown', onKey)
    }
  }, [show, skip])

  if (!show) return null

  return (
    <div
      className="intro"
      data-leaving={leaving ? 'true' : undefined}
      aria-hidden="true"
      onClick={(e) => {
        e.stopPropagation()
        skip()
      }}
    >
      <div className="intro-word-wrap">
        <span className="intro-word">SIGNAL·TH</span>
        <span className="intro-live" />
      </div>
      <div className="intro-bars">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className="intro-bar" style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
    </div>
  )
}
