import { expect, test, type Page } from '@playwright/test'

// Search box: WAI-ARIA combobox + listbox, keyboard pick, honest empty/loading/offline states.
// `?at=` opens straight on the panel (no onboarding), so the box is ready right away.

const PLACE = '/?at=13.7462,100.5347'

const open = async (page: Page) => {
  await page.goto(PLACE)
  const box = page.getByRole('combobox', { name: 'ค้นหาสถานที่' })
  await expect(box).toBeVisible()
  return box
}

test('combobox: ArrowDown marks the active option and Enter picks it', async ({ page }) => {
  const box = await open(page)
  await expect(page.locator('.rows .row').first()).toBeVisible({ timeout: 30_000 })
  const before = await page.locator('.side-body').innerText()

  await box.fill('เชียงใหม่')
  const list = page.getByRole('listbox')
  await expect(list).toBeVisible()
  const first = page.getByRole('option').first()
  await expect(first).toContainText('เชียงใหม่')
  await expect(box).toHaveAttribute('aria-expanded', 'true')
  await expect(box).not.toHaveAttribute('aria-activedescendant')

  await box.press('ArrowDown')
  await expect(first).toHaveAttribute('aria-selected', 'true')
  const optionId = await first.getAttribute('id')
  expect(optionId).toBeTruthy()
  await expect(box).toHaveAttribute('aria-activedescendant', optionId!)
  const listId = await list.getAttribute('id')
  expect(listId).toBeTruthy()
  await expect(box).toHaveAttribute('aria-controls', listId!)

  await box.press('Enter')
  await expect(list).toHaveCount(0)
  await expect(box).toHaveValue('เชียงใหม่')
  // the pin moved: the panel reloads for the chosen place
  await expect.poll(async () => page.locator('.side-body').innerText()).not.toBe(before)
})

test('combobox: zzqqxx says not found, shakes once, Escape closes then clears', async ({ page }) => {
  const box = await open(page)
  await box.fill('zzqqxx')
  await expect(page.getByText('ไม่พบ “zzqqxx” · ลองชื่ออำเภอหรือจังหวัด')).toBeVisible()
  await expect(box).toHaveClass(/m-shake/)
  await expect(page.locator('.results li')).toHaveCount(0)

  await box.fill('เชียงใหม่')
  const first = page.getByRole('option').first()
  await expect(first).toBeVisible()

  await box.press('Escape')
  await expect(page.locator('.results')).toHaveCount(0)
  await expect(box).toHaveValue('เชียงใหม่')

  await box.press('Escape')
  await expect(box).toHaveValue('')
})

test('combobox: typing 100 characters keeps only 80', async ({ page }) => {
  const box = await open(page)
  await box.fill('ก'.repeat(100))
  await expect(box).toHaveValue('ก'.repeat(80))
})

test('combobox: slow places.json shows the loading indicator while waiting', async ({ page }) => {
  await page.route('**/places.json', async (route) => {
    await new Promise((r) => setTimeout(r, 3000))
    await route.continue()
  })
  const box = await open(page)
  await box.fill('เชียงใหม่')
  const loading = page.getByText('กำลังค้นหา…')
  await expect(loading).toBeVisible()
  await expect(page.locator('.search-loading')).toHaveAttribute('aria-busy', 'true')
  await expect(page.getByRole('option').first()).toBeVisible({ timeout: 20_000 })
  await expect(loading).toHaveCount(0)
})

test('combobox: failed place load says it cannot search (offline?)', async ({ page }) => {
  await page.route('**/places.json', (route) => route.abort())
  const box = await open(page)
  await box.fill('เชียงใหม่')
  await expect(page.getByText('ค้นหาไม่ได้ตอนนี้ (ออฟไลน์?)')).toBeVisible()
})

test('combobox: focusing warms the place index before any typing', async ({ page }) => {
  let asked = 0
  await page.route('**/places.json', (route) => {
    asked++
    return route.continue()
  })
  await page.goto(PLACE)
  const box = page.getByRole('combobox', { name: 'ค้นหาสถานที่' })
  await box.focus()
  await expect.poll(() => asked).toBeGreaterThan(0)
})
