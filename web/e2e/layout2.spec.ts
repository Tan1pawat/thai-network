import { expect, test, type Locator, type Page } from '@playwright/test'

// Wave 4 small-phone & big-text layout checks (roles and visible Thai text).

const FONT_125 = 'html{font-size:125%}'
const PREFS = { uses: { social: 1 }, budget: 500 }

async function boostFont(page: Page) {
  await page.addStyleTag({ content: FONT_125 })
}

async function seedPrefs(page: Page) {
  await page.addInitScript((p) => localStorage.setItem('signal-th.prefs.v2', JSON.stringify(p)), PREFS)
}

async function expectInsideBox(
  target: Locator,
  containerBox: { x: number; y: number; width: number; height: number },
  label: string,
) {
  const box = await target.boundingBox()
  expect(box, `${label} has a box`).not.toBeNull()
  expect(box!.x, `${label} left`).toBeGreaterThanOrEqual(containerBox.x - 1)
  expect(box!.y, `${label} top`).toBeGreaterThanOrEqual(containerBox.y - 1)
  expect(box!.x + box!.width, `${label} right`).toBeLessThanOrEqual(containerBox.x + containerBox.width + 1)
  expect(box!.y + box!.height, `${label} bottom`).toBeLessThanOrEqual(containerBox.y + containerBox.height + 1)
}

async function expectInsideViewport(target: Locator, label: string) {
  const vp = target.page().viewportSize()
  expect(vp, 'viewport size').not.toBeNull()
  await expectInsideBox(target, { x: 0, y: 0, width: vp!.width, height: vp!.height }, label)
}

test('phone 360x740 + 125%: landing wordmark fits and both CTA buttons are reachable inside viewport', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone viewport check')
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/?start&nointro')
  await boostFont(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })

  const word = page.locator('.landing-brand .brand-word')
  await expect(word).toBeVisible()
  const fit = await word.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }))
  expect(fit.scrollWidth, 'landing wordmark does not overflow horizontally').toBeLessThanOrEqual(fit.clientWidth + 1)

  const startBtn = page.getByRole('button', { name: 'เริ่มเลย' })
  const viewMapBtn = page.getByRole('button', { name: 'ดูแผนที่สัญญาณ' })
  await startBtn.scrollIntoViewIfNeeded()
  await expectInsideViewport(startBtn, 'เริ่มเลย')
  await viewMapBtn.scrollIntoViewIfNeeded()
  await expectInsideViewport(viewMapBtn, 'ดูแผนที่สัญญาณ')
})

test('phone 360x740 + 125%: signal sheet GPS button fits and side-body >= 35% of viewport', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone bottom sheet check')
  await seedPrefs(page)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/?at=13.7462,100.5347&nointro')
  await boostFont(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })

  const signalTab = page.getByRole('tab', { name: 'สัญญาณ' })
  await expect(signalTab).toHaveAttribute('aria-selected', 'true')

  const gps = page.getByRole('button', { name: 'ใช้ตำแหน่งปัจจุบัน' })
  await expect(gps).toBeVisible()
  await expectInsideViewport(gps, 'GPS button')

  const sheetTop = page.locator('.sheet-top')
  const topFit = await sheetTop.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }))
  expect(topFit.scrollWidth, '.sheet-top does not overflow').toBeLessThanOrEqual(topFit.clientWidth + 1)

  const sideBody = page.locator('.side-body')
  const clientHeight = await sideBody.evaluate((el) => el.clientHeight)
  expect(clientHeight, '.side-body height >= 35% of 740px').toBeGreaterThanOrEqual(Math.floor(740 * 0.35))
})

test('phone 360x740 + 125%: onboarding step 1 last card clears footer, step 2 presets balanced, step 3 search option visible', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone onboarding check')
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/?start&nointro')
  await boostFont(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })

  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  const langActive = dialog.locator('.lang-toggle .lang-active')
  const langInactive = dialog.locator('.lang-toggle .lang-inactive')
  const langStyles = await langActive.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { color: cs.color, fontSize: parseFloat(cs.fontSize) }
  })
  const inactiveColor = await langInactive.evaluate((el) => getComputedStyle(el).color)
  expect(langStyles.color, 'active language is --fg').toBe('rgb(242, 242, 242)')
  expect(inactiveColor, 'inactive language is --grey').toBe('rgb(140, 140, 140)')
  expect(langStyles.fontSize, 'lang toggle scales with rem at 125%').toBeGreaterThan(11)

  // Step 1: scroll .onb-body to bottom and verify last activity card sits above footer.
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()
  const onbBody = dialog.locator('.onb-body')
  await onbBody.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  const lastCard = dialog.locator('.use').last()
  const footerBox = await dialog.locator('.onb-actions.onb-footer').boundingBox()
  const lastCardBox = await lastCard.boundingBox()
  expect(footerBox).not.toBeNull()
  expect(lastCardBox).not.toBeNull()
  expect(lastCardBox!.y + lastCardBox!.height, 'step 1 last card clears footer').toBeLessThanOrEqual(footerBox!.y + 1)

  // Step 2: 5 budget presets form an even 3+2 grid (no orphan 1,200 alone).
  await dialog.getByRole('button', { name: 'ถัดไป' }).click()
  const presetRows = await dialog.locator('.onb-body .filter .chip').evaluateAll((els) => {
    const rows = new Map<number, number>()
    for (const el of els) {
      const y = Math.round(el.getBoundingClientRect().top)
      rows.set(y, (rows.get(y) ?? 0) + 1)
    }
    return Array.from(rows.values())
  })
  expect(presetRows.every((n) => n >= 2), `no single-item orphan row in presets: ${presetRows}`).toBe(true)

  // Step 3: search for สยาม, first option fully visible and above footer.
  await dialog.getByRole('button', { name: 'ถัดไป' }).click()
  await dialog.getByRole('button', { name: /ค้นหาสถานที่/ }).click()
  const input = dialog.getByRole('combobox', { name: 'ค้นหาสถานที่' })
  await input.fill('สยาม')
  const firstOpt = dialog.getByRole('option').first()
  await expect(firstOpt).toBeVisible()
  const step3Footer = await dialog.locator('.onb-actions.onb-footer').boundingBox()
  expect(step3Footer).not.toBeNull()
  const optBox = await firstOpt.boundingBox()
  expect(optBox).not.toBeNull()
  expect(optBox!.y, 'first option top >= 0').toBeGreaterThanOrEqual(0)
  expect(optBox!.y + optBox!.height, 'first option bottom clears footer').toBeLessThanOrEqual(step3Footer!.y + 1)

  // Privacy note clears footer when scrolled to bottom.
  await onbBody.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  const privacyNote = dialog.locator('.onb-note')
  const noteBox = await privacyNote.boundingBox()
  expect(noteBox).not.toBeNull()
  expect(noteBox!.y + noteBox!.height, 'privacy note clears footer').toBeLessThanOrEqual(step3Footer!.y + 1)
})

test('desktop 1440x900: all 4 package sub-tabs fit inside the side panel', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop panel check')
  await seedPrefs(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?at=13.7462,100.5347&nointro')
  await page.getByRole('tab', { name: 'แพ็กเกจ' }).click()

  const pkgTabs = page.locator('.pkg-tabs')
  await expect(pkgTabs).toBeVisible()
  const tabs = pkgTabs.getByRole('tab')
  await expect(tabs).toHaveCount(4)

  const panelBox = await page.locator('#side-panel').boundingBox()
  expect(panelBox).not.toBeNull()
  for (let i = 0; i < 4; i++) {
    await expectInsideBox(tabs.nth(i), panelBox!, `package sub-tab #${i}`)
  }
})

test('desktop 1366x860: signal tab legend clears the footer after scrolling', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop panel check')
  await seedPrefs(page)
  await page.setViewportSize({ width: 1366, height: 860 })
  await page.goto('/?at=13.7462,100.5347&nointro')
  await page.emulateMedia({ reducedMotion: 'reduce' })

  const body = page.locator('.side-body')
  await expect(body).toBeVisible()
  await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  const legend = page.locator('.legend-wrap')
  await expect(legend).toBeVisible()
  const footBox = await page.locator('.foot').boundingBox()
  const legendBox = await legend.boundingBox()
  expect(footBox).not.toBeNull()
  expect(legendBox).not.toBeNull()
  expect(legendBox!.y + legendBox!.height, 'legend clears footer').toBeLessThanOrEqual(footBox!.y + 1)
})
