import { expect, test, type Page } from '@playwright/test'

// Offline place search: what people type should find the place they mean, not a same-named subdistrict elsewhere.
// The map needs no network: `?at=` drops the pin, so the panel (and the search box) is up straight away.

const open = async (page: Page) => {
  await page.goto('/?at=13.7462,100.5347')
  return page.getByRole('combobox', { name: /Search place|ค้นหา/ })
}

const firstResult = (page: Page) => page.locator('.results li').first()

const errorsOf = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('Patong finds the beach in Phuket, not ปะตง in Chanthaburi', async ({ page }) => {
  const box = await open(page)
  await box.fill('Patong')
  await expect(firstResult(page)).toContainText('ภูเก็ต')
  await expect(firstResult(page)).not.toContainText('จันทบุรี')
})

test('เชียงใหม่ finds the city, not the district in Roi Et', async ({ page }) => {
  const box = await open(page)
  await box.fill('เชียงใหม่')
  await expect(firstResult(page)).toContainText('เชียงใหม่')
  await expect(firstResult(page)).not.toContainText('ร้อยเอ็ด')
})

test('neighbourhoods GeoNames lacks: นิมมาน', async ({ page }) => {
  const box = await open(page)
  await box.fill('นิมมาน')
  await expect(page.locator('.results li')).not.toHaveCount(0)
  await expect(firstResult(page)).toContainText('เชียงใหม่')
})

test('Bangkok places use เขต/แขวง, not อำเภอ/ตำบล', async ({ page }) => {
  const box = await open(page)
  await box.fill('ลาดกระบัง')
  await expect(firstResult(page)).toContainText('กรุงเทพ')
  await expect(firstResult(page)).toContainText(/เขต|แขวง/)
  await expect(firstResult(page)).not.toContainText(/อำเภอ|ตำบล/)
})

test('blank and emoji-only queries are ignored without crashing', async ({ page }) => {
  const errors = errorsOf(page)
  const box = await open(page)
  await box.fill('   ')
  await page.waitForTimeout(600) // past the search debounce
  await expect(page.locator('.results li')).toHaveCount(0)
  await box.fill('🙂🙂')
  await page.waitForTimeout(600)
  await expect(page.locator('.results li')).toHaveCount(0)
  await expect(box).toBeVisible()
  expect(errors, errors.join('\n')).toEqual([])
})
