import { expect, test, type Page } from '@playwright/test'

// Smoke checks for the main flows. Keep them robust to UI restyling: use roles and visible text.

const errorsOf = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  return errors
}

const PREFS = { uses: { social: 1 }, budget: 500 }

test('first visit: onboarding walks to the results', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()
  // social is on by default; add video
  await dialog.getByRole('button', { name: /ดูคลิป/ }).click()
  await dialog.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(dialog.getByText('งบต่อเดือนเท่าไหร่?')).toBeVisible()
  await dialog.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(dialog.getByText('จะใช้เน็ตที่ไหน?')).toBeVisible()
  await dialog.getByRole('button', { name: /ปักหมุดบนแผนที่/ }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('tab', { name: 'แพ็กเกจ' })).toHaveAttribute('aria-selected', 'true')
  expect(errors, errors.join('\n')).toEqual([])
})

test('shared link with saved prefs shows ranked packages', async ({ page }) => {
  const errors = errorsOf(page)
  await page.addInitScript((p) => localStorage.setItem('signal-th.prefs.v2', JSON.stringify(p)), PREFS)
  await page.goto('/?at=13.7462,100.5347')
  await page.getByRole('tab', { name: 'แพ็กเกจ' }).click()
  await expect(page.locator('.pkg').first()).toBeVisible()
  expect(errors, errors.join('\n')).toEqual([])
})

test('signal tab compares carriers at a pin', async ({ page }) => {
  await page.goto('/?at=13.7462,100.5347')
  await expect(page.getByRole('tab', { name: 'สัญญาณ' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.rows .row').first()).toBeVisible()
})

test('reduced motion still works', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', locale: 'th-TH' })
  const page = await ctx.newPage()
  await page.goto('/')
  await expect(page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })).toBeVisible()
  await ctx.close()
})

test('language toggle switches to EN and persists across reload', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/')
  const thDialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(thDialog).toBeVisible()
  await thDialog.getByRole('button', { name: 'Switch to English' }).click()

  const enDialog = page.getByRole('dialog', { name: 'Find a package' })
  await expect(enDialog).toBeVisible()
  await expect(enDialog.getByText('Find the best mobile plan where you actually use it')).toBeVisible()
  await expect(enDialog.getByRole('button', { name: 'Get started' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.reload()
  await expect(enDialog).toBeVisible()
  await expect(enDialog.getByText('Find the best mobile plan where you actually use it')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(errors, errors.join('\n')).toEqual([])
})
