// What the user wants: what they use the internet for (and how long a day), and a budget.
// Asked by the onboarding flow and kept in localStorage. Plan type (postpaid / prepaid / yearly) is not asked:
// the results show each type in its own tab.

export type Activity = 'social' | 'video' | 'calls' | 'gaming' | 'music' | 'home'
/** Hours a day: index into HOURS. */
export type Level = 0 | 1 | 2

export const HOURS = [0.75, 2.5, 5] as const
export const HOUR_LABELS = ['≤ 1 ชม.', '2–3 ชม.', '4 ชม.+'] as const
export const HOUR_LABELS_EN = ['≤ 1 hr', '2–3 hrs', '4+ hrs'] as const

// Phone use, sourced in research/data_sources.md section C (Netflix / YouTube / Zoom / Meet help pages, telecom
// benchmarks). gbPerHour = typical phone settings, mbps = enough to run smoothly (not the 4K/desktop figure).
export const ACTIVITIES: {
  id: Activity
  th: string
  en: string
  gbPerHour: number
  /** Fixed GB a month on top, e.g. game updates. */
  gbFixed?: number
  mbps: number
  hint: string
  hintEn: string
}[] = [
  { id: 'social', th: 'โซเชียล / TikTok', en: 'Social', gbPerHour: 0.4, mbps: 5, hint: 'LINE, FB, IG, TikTok ~0.05–1 GB/ชม.', hintEn: 'LINE, FB, IG, TikTok ~0.05–1 GB/hr' },
  { id: 'video', th: 'ดูคลิป / ซีรีส์', en: 'Video', gbPerHour: 0.8, mbps: 5, hint: 'YouTube/Netflix บนมือถือ ~0.5–1.2 GB/ชม.', hintEn: 'YouTube/Netflix on phone ~0.5–1.2 GB/hr' },
  { id: 'calls', th: 'วิดีโอคอล / ประชุม / เรียนออนไลน์', en: 'Video calls', gbPerHour: 1.0, mbps: 10, hint: 'LINE, Zoom, Meet 720p ~0.5–2 GB/ชม.', hintEn: 'LINE, Zoom, Meet 720p ~0.5–2 GB/hr' },
  { id: 'gaming', th: 'เล่นเกม', en: 'Gaming', gbPerHour: 0.04, gbFixed: 10, mbps: 10, hint: 'ROV/PUBG ~0.04 GB/ชม. + อัปเดตเกม ~10 GB/เดือน', hintEn: 'ROV/PUBG ~0.04 GB/hr + updates ~10 GB/mo' },
  { id: 'music', th: 'ฟังเพลง', en: 'Music', gbPerHour: 0.1, mbps: 1, hint: 'Spotify/YouTube Music ~0.05–0.15 GB/ชม.', hintEn: 'Spotify/YouTube Music ~0.05–0.15 GB/hr' },
  { id: 'home', th: 'ใช้แทนเน็ตบ้าน / แชร์ฮอตสปอต', en: 'Home internet', gbPerHour: 0, mbps: 20, hint: 'หลายเครื่องพร้อมกัน ควรเป็นเน็ตไม่อั้น', hintEn: 'Multiple devices at once — unlimited recommended' },
]

/** Maps, browsing, app updates and other background use, GB a month. */
const BASE_GB = 3
/** Above this many GB a month, only unlimited plans make sense. */
const UNLIMITED_FROM_GB = 150
/** Thai average, for context: Ericsson Mobility Report / AIS FY2025 (~35 GB per smartphone per month). */
export const THAI_AVG_GB = 35

export interface Prefs {
  uses: Partial<Record<Activity, Level>>
  budget: number
}

export interface Needs {
  /** 'unlimited' = only unlimited plans fit. */
  gb: number | 'unlimited'
  mbps: number
}

/** Data adds up over activities, speed is the highest need. Rounded up to 5 GB. */
export function needsOf(p: Prefs): Needs {
  const picked = ACTIVITIES.filter((a) => p.uses[a.id] !== undefined)
  if (picked.length === 0) return { gb: 10, mbps: 5 }
  const mbps = Math.max(...picked.map((a) => a.mbps))
  if (p.uses.home !== undefined) return { gb: 'unlimited', mbps }
  const gb =
    BASE_GB + picked.reduce((sum, a) => sum + a.gbPerHour * HOURS[p.uses[a.id] as Level] * 30 + (a.gbFixed ?? 0), 0)
  return { gb: gb >= UNLIMITED_FROM_GB ? 'unlimited' : Math.ceil(gb / 5) * 5, mbps }
}

// ≈ 35 GB: the Thai average (THAI_AVG_GB), so a user who changes nothing starts from a typical need
export const DEFAULT_PREFS: Prefs = { uses: { social: 1 }, budget: 500 }

export const BUDGET_PRESETS = [200, 350, 500, 800, 1200]

const KEY = 'signal-th.prefs.v2'

/** Stored data is user-editable, so read it defensively: anything unrecognised means "ask again". */
const ACTIVITY_IDS = new Set<string>(ACTIVITIES.map((a) => a.id))
const BUDGET_MIN = 100
const BUDGET_MAX = 2000
const BUDGET_STEP = 50

function cleanUses(value: unknown): Partial<Record<Activity, Level>> {
  const uses: Partial<Record<Activity, Level>> = {}
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return uses
  for (const [id, level] of Object.entries(value)) {
    if (!ACTIVITY_IDS.has(id)) continue
    if (level !== 0 && level !== 1 && level !== 2) continue
    uses[id as Activity] = level
  }
  return uses
}

function cleanBudget(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_PREFS.budget
  const clamped = Math.min(BUDGET_MAX, Math.max(BUDGET_MIN, value))
  return Math.round(clamped / BUDGET_STEP) * BUDGET_STEP
}

export function loadPrefs(): Prefs | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    // Only a plain object counts: '[]' or '"x"' would otherwise pass and skip onboarding.
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const p = parsed as { uses?: unknown; budget?: unknown }
    const uses = cleanUses(p.uses)
    // No usable answers left: the stored prefs are useless, show onboarding again.
    if (Object.keys(uses).length === 0) return null
    return { uses, budget: cleanBudget(p.budget) }
  } catch {
    return null
  }
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // private mode / storage full: the flow still works for this visit
  }
}

export const needText = (n: Needs, lang: 'th' | 'en' = 'th') =>
  lang === 'en'
    ? `${n.gb === 'unlimited' ? 'Unlimited data' : `≈ ${n.gb} GB/month`} · ≥ ${n.mbps} Mbps`
    : `${n.gb === 'unlimited' ? 'เน็ตไม่อั้น' : `≈ ${n.gb} GB/เดือน`} · ≥ ${n.mbps} Mbps`
