import { Fragment, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { packageSource } from '../data'
import type { CarrierId, Package } from '../data/types'
import type { AreaSignal } from '../lib/area'
import { CARRIER_IDS, CARRIERS } from '../lib/carriers'
import { ACTIVITIES, HOUR_LABELS, needsOf, needText, type Prefs } from '../lib/prefs'
import { KINDS, priceInclVat, rankFor, type NearMiss, type PlanKind } from '../lib/rank'
import type { Step } from './Onboarding'

const TOP = 3
/** Carriers with packages in the catalogue. */
const SOLD = CARRIER_IDS.filter((c) => c !== 'NT')
type Tab = 'best' | PlanKind

/** 0.128 → '128 kbps', 20 → '20 Mbps', 1000 → '1 Gbps'. */
const mbps = (v: number) => (v < 1 ? `${Math.round(v * 1000)} kbps` : v >= 1000 ? `${v / 1000} Gbps` : `${v} Mbps`)

function dataText(p: Package) {
  if (p.data_type === 'capped') return `${p.data_gb} GB`
  if (p.data_gb === undefined) return 'ไม่อั้น'
  const after = p.throttle_mbps === undefined ? '' : p.throttle_mbps === 0 ? ' แล้วเน็ตหยุด' : ` แล้วเหลือ ${mbps(p.throttle_mbps)}`
  return `${p.data_gb} GB เต็มสปีด${after}`
}

const speedText = (p: Package) => (p.max_speed_mbps === undefined ? 'เต็มสปีด' : `สูงสุด ${mbps(p.max_speed_mbps)}`)

/** Terms that change what you really pay: promotion end, contract, one-off fees. */
function termsText(p: Package) {
  const t: string[] = []
  if (p.price_regular_thb) t.push(`หลังโปรฯ ${p.price_regular_thb} บาท${p.promo_ends ? ` (${p.promo_ends})` : ''}`)
  if (p.price_total_thb) t.push(`จ่ายครั้งเดียว ${p.price_total_thb.toLocaleString()} บาท/ปี`)
  if (p.contract_months) t.push(`สัญญา ${p.contract_months} เดือน`)
  if (p.upfront_thb) t.push(`ค่าแรกเข้า ${p.upfront_thb.toLocaleString()} บาท`)
  return t.join(' · ')
}

const KIND_TH: Record<PlanKind, string> = { postpaid: 'รายเดือน', prepaid: 'เติมเงิน', yearly: 'ซิมรายปี' }

function usesText(p: Prefs) {
  return (
    ACTIVITIES.filter((a) => p.uses[a.id] !== undefined)
      .map((a) => `${a.th.split(' / ')[0]}${a.id === 'home' ? '' : ` ${HOUR_LABELS[p.uses[a.id]!]}`}`)
      .join(', ') || 'ยังไม่ได้เลือก'
  )
}

interface Row {
  pkg: Package
  kind: PlanKind
  signal: number | null
  total: number
  weak?: boolean
}

interface Props {
  area: AreaSignal | null
  loading: boolean
  prefs: Prefs
  onEdit: (step: Step) => void
}

export function PackagePanel({ area, loading, prefs, onEdit }: Props) {
  const [all, setAll] = useState<Package[]>([])
  const [tab, setTab] = useState<Tab>('best')
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    packageSource.list().then(setAll)
  }, [])

  const needs = useMemo(() => needsOf(prefs), [prefs])
  const result = useMemo(() => {
    if (!area) return null
    // values copied from 30+ km away say nothing about this spot: when that is all there is, rank on needs and price
    const onlyFar = SOLD.every((c) => area.regional.includes(c) || area.carrierKm[c] === undefined)
    return rankFor(all, onlyFar ? { ...area.cell, carriers: {} } : area.cell, needs, prefs.budget)
  }, [all, area, needs, prefs.budget])
  // 'best' = the top plan of each kind, so one tab compares monthly vs prepaid vs yearly at a glance
  const list = result
    ? tab === 'best'
      ? KINDS.map((k) => result.ranked.find((r) => r.kind === k.id))
          .filter((r) => r !== undefined)
          .sort((a, b) => Number(a.poor) - Number(b.poor) || b.total - a.total)
      : result.ranked.filter((r) => r.kind === tab)
    : []
  const shown = showAll ? list : list.slice(0, TOP)
  const count = (k: PlanKind) => result?.ranked.filter((r) => r.kind === k).length ?? 0
  const miss = result ? (tab === 'best' ? Object.values(result.nearMiss)[0] : result.nearMiss[tab]) : undefined
  const alt = result?.strongAlt[tab === 'best' ? 'any' : tab]
  const firstPoor = shown.findIndex((r) => r.poor)

  return (
    <div className="tile card">
      <div className="filter">
        <button className="chip pref" onClick={() => onEdit(1)}>
          {usesText(prefs)} → {needText(needs)}
        </button>
        <button className="chip pref" onClick={() => onEdit(2)}>
          งบ ≤ {prefs.budget} บาท/เดือน
        </button>
      </div>

      {!area || !result ? (
        <p className="hint">
          {loading ? 'กำลังอ่านข้อมูลสัญญาณแถวนั้น…' : 'ปักหมุด ค้นหา หรือใช้ตำแหน่งปัจจุบัน แล้วเราจะจัดอันดับแพ็กเกจตามสัญญาณตรงนั้น'}
        </p>
      ) : (
        <>
          <div className="tabs" role="tablist">
            {(['best', ...KINDS.map((k) => k.id)] as Tab[]).map((t) => (
              <button
                key={t}
                role="tab"
                className="chip"
                aria-selected={tab === t}
                aria-pressed={tab === t}
                onClick={() => {
                  setTab(t)
                  setShowAll(false)
                }}
              >
                {t === 'best' ? 'แนะนำ' : `${KIND_TH[t]} ${count(t)}`}
              </button>
            ))}
          </div>
          <AreaNote area={area} noSignal={result.noSignal} />
          {alt && result.strongest && alt.pkg.id !== miss?.pkg.id && (
            <StrongAlt alt={alt} strongest={result.strongest} budget={prefs.budget} area={area} kind={tab === 'best' ? null : tab} />
          )}
          {list.length === 0 ? (
            <NoMatch nearMiss={miss} budget={prefs.budget} area={area} />
          ) : (
            <>
              <ol className="pkgs">
                {shown.map((r, i) => (
                  <Fragment key={r.pkg.id}>
                    {i === firstPoor && (
                      <li className="pkg-divider label">
                        {i === 0 ? 'ในงบนี้มีแต่แพ็กเกจ' : 'ถัดไปเป็นแพ็กเกจ'}ของค่ายที่สัญญาณแถวนี้อ่อน (หรือข้อมูลเสาน้อย) เลือกได้ถ้าคุณรู้ว่าค่ายนี้ใช้ได้ดีตรงนั้น
                      </li>
                    )}
                    <PackageRow r={r} rank={i + 1} budget={prefs.budget} area={area} />
                  </Fragment>
                ))}
              </ol>
              {tab === 'best' && <p className="label onb-note">อันดับ 1 ของแต่ละแบบ · กดแท็บด้านบนเพื่อดูทั้งหมดของแบบนั้น</p>}
              {tab !== 'best' && list.length > TOP && (
                <button className="chip" onClick={() => setShowAll((s) => !s)}>
                  {showAll ? `แสดง ${TOP} อันดับแรก` : `ดูทั้งหมด (${list.length})`}
                </button>
              )}
            </>
          )}
          <p className="label onb-note">
            {packageSource.mock ? 'Mock packages · invented, not real offers' : `ราคาจากเว็บค่าย ${packageSource.updated} · เช็กเงื่อนไขก่อนสมัคร`}
            {' · '}คะแนน = สัญญาณ 45% · ราคา 40% · เผื่อเน็ต/สปีด 15% · True กับ dtac ใช้เครือข่ายร่วมกัน จึงใช้สัญญาณที่ดีกว่าของสองค่าย
          </p>
        </>
      )}
    </div>
  )
}

function AreaNote({ area, noSignal }: { area: AreaSignal; noSignal: boolean }) {
  const kms = SOLD.map((c) => area.carrierKm[c]).filter((k): k is number => k !== undefined)
  const none = SOLD.filter((c) => area.carrierKm[c] === undefined)
  const far = Math.max(0, ...kms)
  const nearestFar = Math.min(...SOLD.filter((c) => area.regional.includes(c)).map((c) => area.carrierKm[c] ?? Infinity))
  if (!noSignal && far === 0 && none.length === 0) return null
  return (
    <p className="hint incomplete">
      {noSignal
        ? `ไม่มีข้อมูลเสามือถือในรัศมี 30 กม.${Number.isFinite(nearestFar) ? ` (ใกล้สุด ~${Math.round(nearestFar)} กม.)` : ''} จึงจัดอันดับจากการใช้งานและราคาอย่างเดียว ควรถามคนแถวนั้นหรือลองซิมก่อนสมัครระยะยาว`
        : area.regional.length > 0
          ? `ข้อมูลเสาบางค่ายแถวนี้อยู่ไกลกว่า 30 กม. ค่ายนั้นจึงได้คะแนนสัญญาณต่ำไว้ก่อน ควรลองซิมก่อนสมัครระยะยาว`
          : `ไม่มีข้อมูลเสาตรงจุดนี้ ใช้จุดใกล้เคียง (ห่างไม่เกิน ~${Math.round(far)} กม.)`}
      {none.length > 0 && ` · ไม่พบข้อมูลเสา ${none.map((c: CarrierId) => CARRIERS[c].label).join(', ')}`}
    </p>
  )
}

function PackageRow({ r, rank, budget, area, pts = true }: { r: Row; rank: number; budget: number; area: AreaSignal; pts?: boolean }) {
  const { pkg, signal, total } = r
  const left = Math.round(budget - priceInclVat(pkg))
  const terms = termsText(pkg)
  const km = area.carrierKm[pkg.carrier]
  return (
    <li className="pkg" style={{ '--c': CARRIERS[pkg.carrier].color } as CSSProperties}>
      <span className="pkg-rank label">{String(rank).padStart(2, '0')}</span>
      <span className="pkg-main">
        <span className="pkg-name">{pkg.name}</span>
        <span className="pkg-why">
          {signal === null || area.regional.includes(pkg.carrier)
            ? `${CARRIERS[pkg.carrier].label} · ไม่มีข้อมูลเสาใกล้ ๆ`
            : `สัญญาณ ${CARRIERS[pkg.carrier].label} ${signal.toFixed(1)}/5${km ? ` (อ้างอิงห่าง ~${km} กม.)` : ''}`}
          {' · '}
          {left > 0 ? `เหลืองบ ${left} บาท` : left < 0 ? `เกินงบ ${-left} บาท` : 'พอดีงบ'}
        </span>
        {r.weak && !area.regional.includes(pkg.carrier) && <span className="label weak">สัญญาณแถวนี้อาจอ่อน · ควรเช็กหน้างาน</span>}
        <span className="label">
          {KIND_TH[r.kind]} · {speedText(pkg)} · {dataText(pkg)}
        </span>
        {terms && <span className="label">{terms}</span>}
        {pkg.source_url && (
          <a className="label pkg-src" href={pkg.source_url} target="_blank" rel="noreferrer">
            ดูที่เว็บค่าย · checked {pkg.checked_at}
          </a>
        )}
      </span>
      <span className="pkg-price">
        <span className="digits">{Math.round(pkg.price_thb)}</span>
        {pkg.vat_included === false && <span className="label">+VAT {Math.round(priceInclVat(pkg))}</span>}
        {pts && <span className="label">{Math.round(total * 100)} pts</span>}
      </span>
    </li>
  )
}

function StrongAlt({ alt, strongest, budget, area, kind }: { alt: NearMiss; strongest: { carrier: CarrierId; score: number }; budget: number; area: AreaSignal; kind: PlanKind | null }) {
  const name = CARRIERS[strongest.carrier].label
  const net = strongest.carrier === 'TRUE' || strongest.carrier === 'DTAC' ? 'True/dtac' : name
  return (
    <div className="nomatch strong-alt">
      <p className="hint">
        {`สัญญาณ ${net} แถวนี้ดีที่สุด (${strongest.score.toFixed(1)}/5) แต่ไม่มีแพ็กเกจ${kind ? KIND_TH[kind] : ''}ของ ${net} ที่พอกับการใช้งานในงบ ${budget} บาท ตัวที่ถูกที่สุดที่พอคือ:`}
      </p>
      <ol className="pkgs">
        <PackageRow r={{ ...alt, total: 0 }} rank={1} budget={budget} area={area} pts={false} />
      </ol>
    </div>
  )
}

function NoMatch({ nearMiss, budget, area }: { nearMiss: NearMiss | undefined; budget: number; area: AreaSignal }) {
  if (!nearMiss) return <p className="hint">ยังไม่มีแพ็กเกจประเภทนี้ในข้อมูลของเรา</p>
  return (
    <div className="nomatch">
      <p className="hint">
        {nearMiss.reason === 'budget'
          ? `ไม่มีแพ็กเกจประเภทนี้ที่พอกับการใช้งานในงบ ${budget} บาท ถ้าเพิ่มงบอีก ${Math.ceil(nearMiss.cost - budget)} บาท จะได้:`
          : 'ในงบนี้ยังไม่มีแพ็กเกจที่ได้เน็ตหรือสปีดพอ ที่ใกล้เคียงที่สุดคือ:'}
      </p>
      <ol className="pkgs">
        <PackageRow r={{ ...nearMiss, total: 0 }} rank={1} budget={budget} area={area} pts={false} />
      </ol>
    </div>
  )
}
