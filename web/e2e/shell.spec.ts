import { expect, test, type Page } from '@playwright/test'

// App shell: safe shared links, a visible chosen place, sharing, offline/error honesty,
// phone sheet handle and WAI-ARIA tabs. Roles and visible Thai text (locale th-TH) only.

const PREFS = { uses: { social: 1 }, budget: 500 }
const TABLIST = 'เลือกแท็บสัญญาณหรือแพ็กเกจ'

const errorsOf = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

const seedPrefs = (page: Page) =>
  page.addInitScript((p) => localStorage.setItem('signal-th.prefs.v2', JSON.stringify(p)), PREFS)

test('?at=91,200 shows the app with an invalid-link notice and no page error', async ({ page }) => {
  const errors = errorsOf(page)
  await seedPrefs(page)
  await page.goto('/?at=91,200')
  await expect(page.getByRole('tablist', { name: TABLIST })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'ลิงก์ไม่ถูกต้อง' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await expect(page.locator('.pin')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('?at=abc opens onboarding with an invalid-link notice instead of skipping it', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/?at=abc')
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'ลิงก์ไม่ถูกต้อง' })).toBeVisible()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await expect(page.locator('.pin')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('?at=0,0 shows the outside-Thailand notice and pins nothing', async ({ page }) => {
  const errors = errorsOf(page)
  await seedPrefs(page)
  await page.goto('/?at=0,0')
  await expect(page.getByRole('status').filter({ hasText: 'จุดนี้อยู่นอกประเทศไทย' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await expect(page.locator('.pin')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('?start&at= opens the onboarding dialog even with saved prefs', async ({ page }) => {
  await seedPrefs(page)
  await page.goto('/?start&at=13.7462,100.5347')
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'เริ่มเลย' })).toBeVisible()
})

test('search pick keeps the place name in the panel chip and writes only #at= to the URL', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/?at=13.7462,100.5347&utm=keep-out')
  await expect(page.getByRole('tab', { name: 'สัญญาณ' })).toHaveAttribute('aria-selected', 'true')

  await page.getByRole('combobox', { name: 'ค้นหาสถานที่' }).fill('เชียงใหม่')
  const first = page.getByRole('option').first()
  await expect(first).toBeVisible()
  const name = (await first.locator('.result-name').innerText()).trim()
  await first.click()

  const chip = page.locator('.place-chip')
  await expect(chip).toBeVisible()
  await expect(chip).toHaveText(name)
  await expect(page).toHaveURL(/\/#at=\d+\.\d{5},\d+\.\d{5}$/)
  const url = new URL(page.url())
  expect(url.hash).not.toBe('#at=13.74620,100.53470')
  expect(url.search).toBe('')
  expect(errors).toEqual([])
})

test('share button uses navigator.share when available', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __shared: ShareData[] }
    w.__shared = []
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: ShareData) => {
        w.__shared.push(data)
        return Promise.resolve()
      },
    })
  })
  await page.goto('/?at=13.7462,100.5347')
  await expect(page.locator('.place-chip')).toHaveText('จุดที่ปักไว้')
  await page.getByRole('button', { name: 'แชร์ลิงก์' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: ShareData[] }).__shared.length)).toBe(1)
  const shared = await page.evaluate(() => (window as unknown as { __shared: ShareData[] }).__shared[0])
  expect(shared.url).toMatch(/\/#at=13\.74620,100\.53470$/)
})

test('without navigator.share, share copies the link and shows คัดลอกแล้ว', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __copied: string }
    w.__copied = ''
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (s: string) => {
          w.__copied = s
          return Promise.resolve()
        },
      },
    })
  })
  await page.goto('/?at=13.7462,100.5347')
  await expect(page.locator('.place-chip')).toHaveText('จุดที่ปักไว้')
  await page.getByRole('button', { name: 'แชร์ลิงก์' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'คัดลอกแล้ว' })).toBeVisible()
  const copied = await page.evaluate(() => (window as unknown as { __copied: string }).__copied)
  expect(copied).toMatch(/\/#at=13\.74620,100\.53470$/)
})

test('offline map click shows retry (not a data verdict), then recovers online', async ({ page, context }, testInfo) => {
  const errors = errorsOf(page)
  const phone = testInfo.project.name === 'phone'
  // Start with no pin so no cell shards are cached yet: a real map tap while offline must fail honestly.
  await seedPrefs(page)
  await page.goto('/')
  await page.getByRole('tab', { name: 'สัญญาณ' }).click()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()

  await context.setOffline(true)
  await expect(page.getByRole('status').filter({ hasText: 'ออฟไลน์' })).toBeVisible()

  // A map tap away from the side panel (left on desktop, bottom sheet on phones).
  if (phone) await page.mouse.click(200, 110)
  else await page.mouse.click(1000, 400)

  await expect(page.getByText('โหลดข้อมูลไม่ได้')).toBeVisible()
  await expect(page.getByRole('button', { name: 'ลองใหม่' })).toBeVisible()
  await expect(page.locator('.rows .row')).toHaveCount(0)
  await expect(page.getByText('ไม่มีข้อมูลเสามือถือในรัศมี 30 กม.')).toHaveCount(0)

  await context.setOffline(false)
  const retry = page.getByRole('button', { name: 'ลองใหม่' })
  // Back online the app retries by itself; the retry button also works if still shown.
  await expect(async () => {
    if (await retry.isVisible().catch(() => false)) await retry.click({ timeout: 1000 }).catch(() => undefined)
    await expect(page.locator('.rows .row').first()).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 25_000 })

  await expect(page.locator('.rows .row').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'ลองใหม่' })).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'ออฟไลน์' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('tabs are WAI-ARIA tabs with roving focus and arrow keys', async ({ page }) => {
  await seedPrefs(page)
  await page.goto('/?at=13.7462,100.5347')
  const tablist = page.getByRole('tablist', { name: TABLIST })
  await expect(tablist).toBeVisible()
  const signal = tablist.getByRole('tab', { name: 'สัญญาณ' })
  const packages = tablist.getByRole('tab', { name: 'แพ็กเกจ' })

  await expect(signal).toHaveAttribute('aria-selected', 'true')
  await expect(signal).toHaveAttribute('tabindex', '0')
  await expect(signal).toHaveAttribute('aria-controls', 'side-tabpanel')
  await expect(packages).toHaveAttribute('aria-selected', 'false')
  await expect(packages).toHaveAttribute('tabindex', '-1')
  await expect(packages).toHaveAttribute('aria-controls', 'side-tabpanel')
  expect(await signal.getAttribute('aria-pressed')).toBeNull()
  expect(await packages.getAttribute('aria-pressed')).toBeNull()

  const panel = page.locator('#side-tabpanel')
  await expect(panel).toHaveAttribute('aria-labelledby', 'tab-signal')

  await signal.focus()
  await page.keyboard.press('ArrowRight')
  await expect(packages).toHaveAttribute('aria-selected', 'true')
  await expect(packages).toHaveAttribute('tabindex', '0')
  await expect(packages).toBeFocused()
  await expect(signal).toHaveAttribute('tabindex', '-1')
  await expect(panel).toHaveAttribute('aria-labelledby', 'tab-packages')

  await page.keyboard.press('ArrowLeft')
  await expect(signal).toHaveAttribute('aria-selected', 'true')
  await expect(signal).toBeFocused()
  await expect(panel).toHaveAttribute('aria-labelledby', 'tab-signal')
})

test('phone handle toggles the bottom sheet collapsed and expanded', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'bottom sheet is phone only')
  await page.goto('/?at=13.7462,100.5347')
  await expect(page.locator('.place-chip')).toBeVisible()
  const side = page.locator('.side')
  const body = page.locator('.side-body')
  const handle = page.getByRole('button', { name: 'ย่อหรือขยายแผงข้อมูล' })
  await expect(handle).toBeVisible()
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await expect(side).toHaveAttribute('data-sheet', 'expanded')
  await expect.poll(() => body.evaluate((el) => (el as HTMLElement).inert)).toBe(false)

  const top = async () => {
    const box = await side.boundingBox()
    return box?.y ?? 0
  }
  const expandedY = await top()

  await handle.click()
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
  await expect(side).toHaveAttribute('data-sheet', 'collapsed')
  await expect.poll(() => body.evaluate((el) => (el as HTMLElement).inert)).toBe(true)
  // The sheet slides down by a transform; the top row (handle + search + chip) stays on screen.
  await expect.poll(top, { timeout: 5000 }).toBeGreaterThan(expandedY + 100)
  await expect(page.locator('.place-chip')).toBeInViewport()
  await expect(handle).toBeInViewport()

  await handle.click()
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await expect(side).toHaveAttribute('data-sheet', 'expanded')
  await expect.poll(() => body.evaluate((el) => (el as HTMLElement).inert)).toBe(false)
  await expect.poll(top, { timeout: 5000 }).toBeLessThan(expandedY + 20)
})

test('a #at= link opens the pin, follows a new link in the same tab, and no request carries the spot', async ({ page }) => {
  const sent: string[] = []
  page.on('request', (r) => sent.push(r.url() + (r.headers()['referer'] ?? '')))
  await page.goto('/#at=13.7462,100.5347')
  await expect(page.locator('.place-chip')).toHaveText('จุดที่ปักไว้')
  await page.evaluate(() => (location.hash = 'at=18.7883,98.9853'))
  await expect(page).toHaveURL(/#at=18\.78830,98\.98530$/)
  await page.reload()
  await expect(page.locator('.place-chip')).toHaveText('จุดที่ปักไว้')
  await expect(page).toHaveURL(/#at=18\.78830,98\.98530$/)
  expect(sent.filter((u) => /at=|13\.746|18\.788/.test(u))).toEqual([])
})

test('the footer links to the sources page, which credits every data source', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the phone sheet starts folded')
  await page.goto('/#at=13.7462,100.5347')
  await page.getByRole('link', { name: 'ที่มาข้อมูล' }).click()
  for (const name of ['OpenCellID', 'GeoNames', 'OpenStreetMap', 'CC BY-SA 4.0', 'CC BY-NC-SA 4.0']) {
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
  }
  expect((await page.request.get('/data-licence.txt')).ok()).toBe(true)
})
