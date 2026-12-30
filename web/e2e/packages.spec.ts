import { expect, test, type Page } from '@playwright/test'

const PREFS = { uses: { social: 1 }, budget: 500 }

const errorsOf = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  return errors
}

async function openPackages(page: Page, prefs = PREFS) {
  await page.addInitScript((p) => localStorage.setItem('signal-th.prefs.v2', JSON.stringify(p)), prefs)
  await page.goto('/?at=13.7462,100.5347')
  await page.getByRole('tab', { name: 'แพ็กเกจ' }).click()
  await expect(page.locator('.pkg').first()).toBeVisible({ timeout: 30_000 })
}

test('shows VAT-inclusive monthly price, yearly total, and live count', async ({ page }) => {
  const errors = errorsOf(page)
  await openPackages(page)

  // Live region announces the matching count
  const live = page.locator('.pkg-count[aria-live="polite"]')
  await expect(live).toBeVisible()
  await expect(live).toContainText(/พบ \d+ แพ็กเกจที่เข้ากับคุณ/)

  // First card shows a numeric price followed by บาท/เดือน
  const firstCard = page.locator('.pkg').first()
  await expect(firstCard).toContainText(/\d[\d,]*\s*บาท\/เดือน/)

  // Yearly card shows บาท/เดือน · จ่ายครั้งเดียว ... บาท/ปี (visible in Top picks or Yearly tab)
  const yearlyTab = page.getByRole('tab', { name: /ซิมรายปี/ })
  await yearlyTab.click()
  const yearlyPanel = page.getByRole('tabpanel', { name: /ซิมรายปี/ })
  await expect(yearlyPanel).toBeVisible()
  await expect(yearlyPanel.locator('.pkg').first()).toContainText(/บาท\/ปี/)

  expect(errors, errors.join('\n')).toEqual([])
})

test('plan-kind tabs support WAI-ARIA keyboard navigation without aria-pressed', async ({ page }) => {
  await openPackages(page)

  const tablist = page.getByRole('tablist', { name: 'ประเภทแพ็กเกจ' })
  await expect(tablist).toBeVisible()
  const tabs = tablist.getByRole('tab')
  await expect(tabs).toHaveCount(4)

  // No aria-pressed on tabs, roving tabindex starts on the active tab
  for (let i = 0; i < 4; i++) {
    await expect(tabs.nth(i)).not.toHaveAttribute('aria-pressed')
    await expect(tabs.nth(i)).toHaveAttribute('tabindex', i === 0 ? '0' : '-1')
  }

  // ArrowRight moves selection and focus to the next tab and updates tabpanel
  await tabs.nth(0).focus()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.nth(1)).toBeFocused()
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '0')
  await expect(tabs.nth(0)).toHaveAttribute('tabindex', '-1')
  await expect(page.getByRole('tabpanel', { name: /รายเดือน/ })).toBeVisible()

  // End jumps to the last tab, Home jumps back to the first
  await page.keyboard.press('End')
  await expect(tabs.nth(3)).toBeFocused()
  await expect(tabs.nth(3)).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tabpanel', { name: /ซิมรายปี/ })).toBeVisible()

  await page.keyboard.press('Home')
  await expect(tabs.nth(0)).toBeFocused()
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tabpanel', { name: 'แนะนำ' })).toBeVisible()

  // ArrowLeft wraps from first tab to last tab
  await page.keyboard.press('ArrowLeft')
  await expect(tabs.nth(3)).toBeFocused()
  await expect(tabs.nth(3)).toHaveAttribute('aria-selected', 'true')
})

test('clicking a card expands rank breakdown, terms, and carrier link', async ({ page }) => {
  await openPackages(page)

  const firstToggle = page.locator('.pkg .pkg-toggle').first()
  await expect(firstToggle).toHaveAttribute('aria-expanded', 'false')

  await firstToggle.click()
  await expect(firstToggle).toHaveAttribute('aria-expanded', 'true')

  const firstCard = page.locator('.pkg').first()
  await expect(firstCard.getByText('ทำไมอยู่อันดับนี้')).toBeVisible()
  await expect(firstCard.getByText('เงื่อนไข')).toBeVisible()
  const link = firstCard.getByRole('link', { name: /ดูที่เว็บค่าย/ })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', /^https?:\/\//)

  // Score info toggle works independently
  const scoreBtn = firstCard.locator('.pkg-pts-btn')
  await expect(scoreBtn).toHaveAttribute('aria-expanded', 'false')
  await expect(scoreBtn).toContainText(/\d+\s*คะแนน/)
  await scoreBtn.click()
  await expect(scoreBtn).toHaveAttribute('aria-expanded', 'true')
  await expect(firstCard.locator('.pkg-score-tip')).toBeVisible()

  // Collapsing the card sets aria-expanded back to false
  await firstToggle.click()
  await expect(firstToggle).toHaveAttribute('aria-expanded', 'false')
})

test('explains sub-brand networks and warns on slow throttle', async ({ page }) => {
  await openPackages(page)

  // Check Postpaid tab for FINN MOBILE / GOMO network explanation (when present)
  await page.getByRole('tab', { name: /รายเดือน/ }).click()
  const showAll = page.getByRole('button', { name: /ดูทั้งหมด/ })
  if (await showAll.isVisible()) await showAll.click()
  const panelText = await page.locator('.pkg-panel').innerText()
  if (/FINN|GOMO/i.test(panelText)) {
    await expect(page.locator('.pkg-panel')).toContainText(/ใช้เครือข่าย (True|AIS)/)
  }

  // Check Yearly SIM tab for slow throttle warning on 128 kbps plans
  await page.getByRole('tab', { name: /ซิมรายปี/ }).click()
  const yearlyText = await page.locator('.pkg-panel').innerText()
  if (/kbps/.test(yearlyText)) {
    await expect(page.locator('.pkg-panel')).toContainText('หลังหมดโควตาช้ามาก ดูคลิป/วิดีโอคอลไม่ได้')
  }
})
