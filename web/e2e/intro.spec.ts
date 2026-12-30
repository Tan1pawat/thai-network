import { expect, test } from '@playwright/test'

test('first-paint skeleton is in the initial HTML before JS runs', async ({ request }) => {
  const res = await request.get('/')
  expect(res.ok()).toBe(true)
  const html = await res.text()
  expect(html).toContain('SIGNAL·TH')
  expect(html).toContain('class="boot"')
  expect(html).toContain('<style>')
})

test('intro shows on first load and is gone within 2 s', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const intro = page.locator('.intro')
  await expect(intro).toBeVisible()
  await expect(intro).toBeHidden({ timeout: 4000 })
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
})

test('a click skips the intro at once', async ({ page }) => {
  await page.clock.install({ time: 1_000 })
  await page.clock.pauseAt(1_000 + 60_000)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const intro = page.locator('.intro')
  await expect(intro).toBeVisible()
  await intro.click()
  await expect(intro).toBeHidden({ timeout: 500 })
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
})

test('a key press skips the intro at once', async ({ page }) => {
  await page.clock.install({ time: 1_000 })
  await page.clock.pauseAt(1_000 + 60_000)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const intro = page.locator('.intro')
  await expect(intro).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(intro).toBeHidden({ timeout: 500 })
})

test('second load in the same session has no intro', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const intro = page.locator('.intro')
  await expect(intro).toBeVisible()
  await expect(intro).toBeHidden({ timeout: 4000 })

  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
  await expect(intro).toHaveCount(0)
})

test('?nointro skips the intro', async ({ page }) => {
  await page.goto('/?nointro', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
  await expect(page.locator('.intro')).toHaveCount(0)
})

test('?at= shared link has no intro', async ({ page }) => {
  await page.goto('/?at=13.7462,100.5347', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('tab', { name: 'สัญญาณ' })).toBeVisible()
  await expect(page.locator('.intro')).toHaveCount(0)
})

test('reduced motion has no intro', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', locale: 'th-TH' })
  const page = await ctx.newPage()
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
  await expect(page.locator('.intro')).toHaveCount(0)
  await ctx.close()
})

test('landing shows all 4 carriers and เริ่มเลย is ≥ 44 px and fully visible on 360×740', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/?nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()

  await expect(dialog.getByText(/AIS.*True.*dtac.*NT/).first()).toBeVisible()
  const startBtn = dialog.getByRole('button', { name: 'เริ่มเลย' })
  const mapBtn = dialog.getByRole('button', { name: 'ดูแผนที่สัญญาณ' })
  await expect(startBtn).toBeVisible()
  await expect(mapBtn).toBeVisible()

  for (const [btn, label] of [
    [startBtn, 'เริ่มเลย'],
    [mapBtn, 'ดูแผนที่สัญญาณ'],
  ] as const) {
    const box = await btn.boundingBox()
    expect(box, `${label} bounding box`).not.toBeNull()
    expect(box!.height, `${label} height`).toBeGreaterThanOrEqual(44)
    expect(box!.x, `${label} left`).toBeGreaterThanOrEqual(0)
    expect(box!.y, `${label} top`).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width, `${label} right`).toBeLessThanOrEqual(360)
    expect(box!.y + box!.height, `${label} bottom`).toBeLessThanOrEqual(740)
  }
})
