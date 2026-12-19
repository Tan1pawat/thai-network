import { useState } from 'react'
import type { LatLng } from '../data/types'
import {
  ACTIVITIES,
  BUDGET_PRESETS,
  HOUR_LABELS,
  needsOf,
  needText,
  THAI_AVG_GB,
  type Activity,
  type Level,
  type Prefs,
} from '../lib/prefs'
import { SearchBox } from './SearchBox'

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
  onPlace: (p: LatLng) => void
  /** where: 'map' = the user will tap the map; null = keep the current pin. */
  onDone: (prefs: Prefs, where: 'map' | null) => void
  onSkip: () => void
}

export function Onboarding({ initial, startStep, editing, locating, onLocate, onPlace, onDone, onSkip }: Props) {
  const [step, setStep] = useState<Step>(startStep)
  const [prefs, setPrefs] = useState<Prefs>(initial)
  const [searching, setSearching] = useState(false)
  const [gpsError, setGpsError] = useState(false)

  const setLevel = (a: Activity, l: Level | undefined) =>
    setPrefs((p) => {
      const uses = { ...p.uses }
      if (l === undefined) delete uses[a]
      else uses[a] = l
      return { ...p, uses }
    })

  const next = () => (editing ? onDone(prefs, null) : setStep((s) => Math.min(LAST, s + 1) as Step))
  const back = () => (editing ? onSkip() : setStep((s) => Math.max(1, s - 1) as Step))

  const useGps = async () => {
    setGpsError(false)
    if (await onLocate()) onDone(prefs, null)
    else setGpsError(true)
  }

  const needs = needsOf(prefs)
  const picked = Object.keys(prefs.uses).length

  if (step === 0)
    return (
      <div className="onb" role="dialog" aria-modal="true" aria-label="Find a package">
        <div className="onb-card panel">
          <header className="brand dotgrid">
            <h1 className="brand-word">SIGNAL·TH</h1>
            <span className="label">Thailand signal &amp; ISP advisor</span>
          </header>
          <h2 className="onb-title">หาเน็ตมือถือที่คุ้มที่สุด ตรงจุดที่คุณใช้จริง</h2>
          <p className="hint">ตอบ 3 ข้อ: ใช้เน็ตทำอะไร · งบเท่าไหร่ · ใช้ที่ไหน แล้วเราจะเทียบแพ็กเกจ AIS · True · dtac กับสัญญาณแถวนั้นให้</p>
          <div className="onb-actions">
            <button className="chip onb-primary" aria-pressed="true" onClick={() => setStep(1)}>
              เริ่มเลย
            </button>
            <button className="chip" onClick={onSkip}>
              ดูแผนที่สัญญาณ
            </button>
          </div>
        </div>
      </div>
    )

  return (
    <div className="onb" role="dialog" aria-modal="true" aria-label="Find a package">
      <div className="onb-card panel">
        <div className="onb-top">
          {!editing && (
            <span className="onb-dots" aria-label={`Step ${step} of ${LAST}`}>
              {[1, 2, 3].map((i) => (
                <i key={i} data-on={i <= step} />
              ))}
            </span>
          )}
          <span className="label">{editing ? 'Edit' : `${step} / ${LAST}`}</span>
          <button className="label onb-skip" onClick={onSkip}>
            {editing ? 'Cancel' : 'Skip → map'}
          </button>
        </div>

        {step === 1 && (
          <>
            <h2 className="onb-title">ใช้เน็ตมือถือทำอะไร วันละนานแค่ไหน?</h2>
            <span className="label onb-note">แตะเลือกได้หลายอย่าง · นับเฉพาะตอนไม่ได้ต่อ Wi-Fi</span>
            <div className="uses">
              {ACTIVITIES.map((a) => {
                const level = prefs.uses[a.id]
                const on = level !== undefined
                return (
                  <div key={a.id} className="use tile" data-on={on}>
                    <button className="use-main" aria-pressed={on} onClick={() => setLevel(a.id, on ? undefined : 1)}>
                      <span className="onb-option-th">{a.th}</span>
                      <span className="label">{a.hint}</span>
                    </button>
                    {on && a.id !== 'home' && (
                      <div className="use-hours" role="group" aria-label={`${a.en} hours a day`}>
                        {HOUR_LABELS.map((h, i) => (
                          <button key={h} className="chip" aria-pressed={level === i} onClick={() => setLevel(a.id, i as Level)}>
                            {h}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="tile onb-need">
              <span className="label">ประมาณการ · Estimate</span>
              <span className="onb-need-text">{needText(needs)}</span>
              <span className="label onb-note">คนไทยใช้เน็ตมือถือเฉลี่ย ~{THAI_AVG_GB} GB/เดือน (Ericsson, AIS 2025)</span>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="onb-title">งบต่อเดือนเท่าไหร่?</h2>
            <div className="card-head">
              <span className="label">Budget / month · incl. VAT</span>
              <span>
                <span className="digits">{prefs.budget}</span>
                <span className="unit">THB</span>
              </span>
            </div>
            <input
              className="range"
              type="range"
              min={100}
              max={2000}
              step={50}
              value={prefs.budget}
              onChange={(e) => setPrefs((p) => ({ ...p, budget: Number(e.target.value) }))}
              aria-label="Budget per month in baht"
            />
            <div className="filter">
              {BUDGET_PRESETS.map((b) => (
                <button key={b} className="chip" aria-pressed={prefs.budget === b} onClick={() => setPrefs((p) => ({ ...p, budget: b }))}>
                  {b.toLocaleString()}
                </button>
              ))}
            </div>
            <p className="label onb-note">ซิมรายปีคิดเป็นราคาต่อเดือน (ราคาทั้งปี ÷ 12)</p>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="onb-title">จะใช้เน็ตที่ไหน?</h2>
            <p className="hint">สัญญาณต่างกันมากในแต่ละซอย เลือกจุดที่ใช้จริง เช่น บ้าน หรือที่ทำงาน</p>
            <div className="onb-options">
              <Option on={locating} th={locating ? 'กำลังหาตำแหน่ง…' : 'ตำแหน่งปัจจุบัน'} en="Use my location" onClick={useGps} />
              <Option on={searching} th="ค้นหาสถานที่" en="Search a place" onClick={() => setSearching(true)} />
              <Option on={false} th="ปักหมุดบนแผนที่" en="Tap the map" onClick={() => onDone(prefs, 'map')} />
            </div>
            {gpsError && <p className="label notice">ไม่ได้รับตำแหน่ง ลองค้นหาหรือปักหมุดแทน</p>}
            {searching && (
              <SearchBox
                onPick={(p) => {
                  onDone(prefs, null)
                  onPlace(p)
                }}
                locating={locating}
                onLocate={useGps}
                autoFocus
              />
            )}
            <p className="label onb-note">พิกัดไม่ถูกส่งหรือเก็บไว้ แอปโหลดแค่ข้อมูลสัญญาณของพื้นที่กว้าง ๆ รอบจุดนั้น</p>
          </>
        )}

        <div className="onb-actions">
          {step > 1 || editing ? (
            <button className="chip" onClick={back}>
              {editing ? 'Cancel' : '← Back'}
            </button>
          ) : (
            <span />
          )}
          {step < LAST && (
            <button className="chip onb-primary" aria-pressed="true" disabled={step === 1 && picked === 0} onClick={next}>
              {editing ? 'Save' : 'Next →'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function Option({ on, th, en, onClick }: { on: boolean; th: string; en: string; onClick: () => void }) {
  return (
    <button className="onb-option tile" aria-pressed={on} onClick={onClick}>
      <span className="onb-option-th">{th}</span>
      <span className="label">{en}</span>
    </button>
  )
}
