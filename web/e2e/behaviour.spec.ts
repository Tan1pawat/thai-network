import { expect, test, type Page } from '@playwright/test'

// Wave 4 behaviour & accessibility regression checks.

const AT_SIAM = '/?at=13.7462,100.5347&nointro'

async function waitForMapInteractive(page: Page) {
  await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 30_000 })
  // Let initial flyTo from ?at= settle before clicking map points.
  await page.waitForTimeout(1600)
}

async function getClearMapPoint(page: Page): Promise<{ x: number; y: number; dx: number }> {
  const vp = page.viewportSize()!
  const side = await page.locator('.side').boundingBox()
  if (vp.width > 720 && side) {
    const left = side.x + side.width + 80
    const right = vp.width - 80
    const usable = right - left
    const dx = Math.min(300, Math.max(120, Math.floor(usable * 0.6)))
    return { x: Math.round(left + (usable - dx) / 2), y: Math.round(vp.height * 0.5), dx }
  }
  // Phone: bottom sheet covers the lower portion; click across the upper map area.
  const mapBottom = side ? side.y - 24 : vp.height * 0.4
  const y = Math.round(Math.max(80, mapBottom * 0.5))
  const dx = Math.min(300, Math.max(140, vp.width - 100))
  return { x: Math.round((vp.width - dx) / 2), y, dx }
}

test('signal tab: re-pinning neighbouring spots keeps one verdict, hides H3 id, and exposes Mbps once', async ({ page }) => {
  await page.goto(AT_SIAM)
  await expect(page.locator('.signal-verdict')).toHaveCount(1)
  await expect(page.locator('.signal-h3-foot')).toHaveAttribute('aria-hidden', 'true')

  // Download Mbps metric exposes the number once in the accessibility tree (not "124 124 Mbps").
  const dlMetric = page.locator('.signal-metric').first()
  const dlVal = dlMetric.locator('.signal-metric-val')
  const expectedDl = (await dlVal.locator('.sr-only').textContent())?.trim() ?? ''
  expect(expectedDl).toMatch(/^\d+$/)
  await expect(dlVal.locator('[aria-hidden="true"]')).toHaveCount(1)
  const dlSnap = await dlVal.ariaSnapshot()
  const hits = dlSnap.match(new RegExp(`\\b${expectedDl}\\b`, 'g')) ?? []
  expect(hits, `ariaSnapshot should mention ${expectedDl} once: ${dlSnap}`).toHaveLength(1)

  // Pick two neighbouring spots ~300px apart (desktop) on the map and assert exactly one verdict exists.
  await waitForMapInteractive(page)
  const { x, y, dx } = await getClearMapPoint(page)
  await page.mouse.click(x, y)
  await expect(page.locator('.signal-verdict')).toHaveCount(1)

  await page.waitForTimeout(350)
  await page.mouse.click(x + dx, y)
  await expect(page.locator('.signal-verdict')).toHaveCount(1)

  // Wait for fetch + animation to settle and re-verify only one verdict remains.
  await page.waitForTimeout(700)
  await expect(page.locator('.signal-verdict')).toHaveCount(1)
  await expect(page.locator('.signal-h3-foot')).toHaveAttribute('aria-hidden', 'true')
})

test('map hover tooltip hides on drag-pan and when pointer leaves canvas, then recomputes on move', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'hover tooltip is desktop-only')
  await page.goto(AT_SIAM)
  await expect(page.locator('.signal-verdict')).toHaveCount(1)
  await waitForMapInteractive(page)

  const { x, y } = await getClearMapPoint(page)
  const tooltip = page.locator('.map-tooltip')

  // Move across the map to trigger hover tooltip (wait for coverage tiles / flyTo to settle).
  await expect(async () => {
    await page.mouse.move(x, y)
    await page.waitForTimeout(80)
    await page.mouse.move(x + 20, y + 10)
    await expect(tooltip).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 15_000 })

  // Drag-pan should immediately hide the tooltip.
  await page.mouse.down()
  await page.mouse.move(x - 160, y, { steps: 6 })
  await expect(tooltip).toHaveCount(0)
  await page.mouse.up()
  await expect(tooltip).toHaveCount(0)

  // Next mousemove after inertia settles recomputes and shows the tooltip again.
  await page.waitForTimeout(300)
  await expect(async () => {
    await page.mouse.move(x + 40, y - 10)
    await page.waitForTimeout(80)
    await page.mouse.move(x + 60, y + 10)
    await expect(tooltip).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 10_000 })

  // Leaving the canvas onto the side panel hides the tooltip.
  const side = await page.locator('.side').boundingBox()
  expect(side).not.toBeNull()
  await page.mouse.move(side!.x + 40, side!.y + 40)
  await expect(tooltip).toHaveCount(0)
})

test('onboarding: start button has no aria-pressed, activity bullet is hidden, focus restores on close', async ({ page }) => {
  await page.goto('/?start&nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()

  // Landing primary button keeps its white look via CSS without aria-pressed.
  const startBtn = dialog.getByRole('button', { name: 'เริ่มเลย' })
  await expect(startBtn).not.toHaveAttribute('aria-pressed')
  const bg = await startBtn.evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(bg).toBe('rgb(242, 242, 242)')

  // Step 1 activity bullet is aria-hidden (not part of accessible name) and CSS ::before is suppressed.
  await startBtn.click()
  const socialBtn = dialog.getByRole('button', { name: /โซเชียล/ })
  await expect(socialBtn).toHaveAttribute('aria-pressed', 'true')
  const socialName = await socialBtn.evaluate((el) => {
    const before = getComputedStyle(el.querySelector('.onb-option-th')!, '::before').content
    return { before, bulletHidden: el.querySelector('.use-bullet')?.getAttribute('aria-hidden') }
  })
  expect(socialName.before).toBe('none')
  expect(socialName.bulletHidden).toBe('true')
  await expect(socialBtn).not.toHaveAccessibleName(/●/)

  // Complete onboarding via search -> focus must not fall to BODY.
  await dialog.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(dialog.getByText('งบต่อเดือนเท่าไหร่?')).toBeVisible()
  await dialog.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(dialog.getByText('จะใช้เน็ตที่ไหน?')).toBeVisible()
  await dialog.getByRole('button', { name: /ค้นหาสถานที่/ }).click()
  const searchInput = dialog.getByRole('combobox', { name: 'ค้นหาสถานที่' })
  await searchInput.fill('เชียงใหม่')
  await dialog.getByRole('option').first().click()
  await expect(dialog).toBeHidden()
  const activeTag = await page.evaluate(() => document.activeElement?.tagName)
  expect(activeTag).not.toBe('BODY')
  await expect(page.getByRole('tab', { name: 'แพ็กเกจ' })).toBeFocused()
})

test('onboarding opened from a control returns focus to that control on Escape', async ({ page }) => {
  await page.goto(AT_SIAM)
  const pkgTab = page.getByRole('tab', { name: 'แพ็กเกจ' })
  await pkgTab.click()

  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(pkgTab).toBeFocused()
})

test('onboarding initial load Escape moves focus off BODY', async ({ page }) => {
  await page.goto('/?start&nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  const activeTag = await page.evaluate(() => document.activeElement?.tagName)
  expect(activeTag).not.toBe('BODY')
})

test('search: whitespace-only shows no not-found message and GPS icon is aria-hidden', async ({ page }) => {
  await page.goto(AT_SIAM)
  const box = page.getByRole('combobox', { name: 'ค้นหาสถานที่' })
  await expect(box).toBeVisible()

  await box.fill('     ')
  await page.waitForTimeout(300)
  await expect(page.getByText(/ไม่พบ/)).toHaveCount(0)
  await expect(page.locator('.search-empty')).toHaveCount(0)

  const gpsIcon = page.locator('button.gps svg')
  await expect(gpsIcon).toHaveAttribute('aria-hidden', 'true')
})

test('package card: caret switches to ▴ without 180deg flip and price uses sr-only + aria-hidden', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('signal-th.prefs.v2', JSON.stringify({ uses: { social: 1 }, budget: 500 }))
  })
  await page.goto(AT_SIAM)
  await page.getByRole('tab', { name: 'แพ็กเกจ' }).click()
  const firstCard = page.locator('.pkg').first()
  await expect(firstCard).toBeVisible({ timeout: 30_000 })

  const digits = firstCard.locator('.pkg-price .digits')
  await expect(digits).not.toHaveAttribute('aria-label')
  await expect(digits.locator('.sr-only')).toHaveCount(1)
  await expect(digits.locator('[aria-hidden="true"]')).toHaveCount(1)

  const chevron = firstCard.locator('.pkg-chevron')
  await expect(chevron).toHaveText('▾')

  await firstCard.locator('.pkg-toggle').click()
  await expect(firstCard).toHaveAttribute('data-open', 'true')
  await expect(chevron).toHaveText('▴')
  const transform = await chevron.evaluate((el) => getComputedStyle(el).transform)
  expect(transform).toBe('none')
})
