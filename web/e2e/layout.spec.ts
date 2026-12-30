import { expect, test, type Locator, type Page } from '@playwright/test'

// User-test regressions around text scaling, tap targets, the onboarding footer and
// the phone bottom sheet. Roles and visible text only, so restyling does not break them.

const FONT_125 = 'html{font-size:125%}'

async function boostFont(page: Page) {
  await page.addStyleTag({ content: FONT_125 })
}

/** Asserts the element's box is fully inside the current viewport. */
async function expectInsideViewport(locator: Locator, label: string) {
  const box = await locator.boundingBox()
  expect(box, `${label} has a box`).not.toBeNull()
  const vp = locator.page().viewportSize()
  expect(vp, 'viewport size').not.toBeNull()
  const [w, h] = [vp!.width, vp!.height]
  expect(box!.x, `${label} left`).toBeGreaterThanOrEqual(0)
  expect(box!.y, `${label} top`).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width, `${label} right`).toBeLessThanOrEqual(w)
  expect(box!.y + box!.height, `${label} bottom`).toBeLessThanOrEqual(h)
}

test('onboarding Next stays inside the viewport with larger text and 2+ activities', async ({ page }, testInfo) => {
  const phone = testInfo.project.name === 'phone'
  await page.setViewportSize(phone ? { width: 360, height: 740 } : { width: 1440, height: 900 })
  await page.goto('/')
  await boostFont(page)

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()
  await dialog.getByRole('button', { name: /ดูคลิป/ }).click()
  await dialog.getByRole('button', { name: /เล่นเกม/ }).click()

  const next = dialog.getByRole('button', { name: /Next|ถัดไป/ })
  await expect(next).toBeEnabled()
  await expectInsideViewport(next, 'Next')
})

test('phone bottom sheet scrolls to the NT map layer chip', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'bottom sheet layout is phone only')
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/?at=13.7462,100.5347')
  await boostFont(page)

  const body = page.locator('.side-body')
  await expect(body).toBeVisible()

  // The sheet content must overflow and actually scroll.
  const metrics = await body.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    before: el.scrollTop,
  }))
  expect(metrics.scrollHeight, 'side-body has more content than fits').toBeGreaterThan(metrics.clientHeight)

  await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  const after = await body.evaluate((el) => el.scrollTop)
  expect(after, 'side-body scrolled down').toBeGreaterThan(0)

  const nt = page.getByRole('button', { name: 'NT', exact: true })
  await expect(nt).toBeVisible()
  await expectInsideViewport(nt, 'NT chip')
})

test('every visible button on onboarding step 1 is at least 44px tall on touch', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'coarse pointer only')
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await boostFont(page)

  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()
  // Select two activities so their hour chips are on screen as well.
  await dialog.getByRole('button', { name: /ดูคลิป/ }).click()
  await dialog.getByRole('button', { name: /เล่นเกม/ }).click()

  // measure layout, not a running m-pop scale animation
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const buttons = page.locator('button:visible')
  const count = await buttons.count()
  expect(count).toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i)
    const box = await button.boundingBox()
    if (!box) continue
    const name = (await button.textContent())?.trim() || (await button.getAttribute('aria-label')) || `#${i}`
    expect(box.height, `button "${name}" height`).toBeGreaterThanOrEqual(44)
  }
})
