import { expect, test, type Locator, type Page } from '@playwright/test'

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

async function isFocusInsideDialog(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]')
    return Boolean(dialog && document.activeElement && dialog.contains(document.activeElement))
  })
}

async function activeButtonText(page: Page): Promise<string> {
  return page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
}

async function tabToName(page: Page, pattern: RegExp, maxTabs = 30) {
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab')
    const text = await activeButtonText(page)
    if (pattern.test(text)) return
    expect(await isFocusInsideDialog(page), `Tab #${i + 1} stayed inside dialog`).toBe(true)
  }
  throw new Error(`Could not Tab to element matching ${pattern} within ${maxTabs} presses`)
}

test('keyboard-only flow completes onboarding to the packages panel with focus trapped', async ({ page }) => {
  await page.goto('/?start&nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()

  // Background is inert while dialog is open.
  await expect(page.locator('.side')).toHaveAttribute('inert', '')

  // Step 0: focus starts inside the dialog on the heading.
  expect(await isFocusInsideDialog(page)).toBe(true)

  // Step 0 -> Step 1 via keyboard only.
  await tabToName(page, /^เริ่มเลย$/)
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('ใช้เน็ตมือถือทำอะไร วันละนานแค่ไหน?')).toBeVisible()
  expect(await isFocusInsideDialog(page)).toBe(true)
  await expect(dialog.getByRole('button', { name: 'ถัดไป' })).not.toHaveAttribute('aria-pressed', /.+/)

  // Toggle video activity on via keyboard and move to step 2.
  await tabToName(page, /ดูคลิป/)
  await page.keyboard.press('Space')
  await tabToName(page, /^ถัดไป$/)
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('งบต่อเดือนเท่าไหร่?')).toBeVisible()
  expect(await isFocusInsideDialog(page)).toBe(true)

  // Pick a budget preset via keyboard and move to step 3.
  await tabToName(page, /^350$/)
  await page.keyboard.press('Enter')
  await tabToName(page, /^ถัดไป$/)
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('จะใช้เน็ตที่ไหน?')).toBeVisible()
  expect(await isFocusInsideDialog(page)).toBe(true)

  // First Tab on step 3 must land on an option (not Skip).
  await page.keyboard.press('Tab')
  expect(await activeButtonText(page)).toContain('ตำแหน่งปัจจุบัน')

  // Tab x30 never leaves the dialog.
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    expect(await isFocusInsideDialog(page), `Tab #${i + 1} stays inside dialog`).toBe(true)
  }

  // Choose "ปักหมุดบนแผนที่" via keyboard to finish onboarding.
  await tabToName(page, /ปักหมุดบนแผนที่/)
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('tab', { name: 'แพ็กเกจ' })).toHaveAttribute('aria-selected', 'true')
  // Background inert is removed on close.
  await expect(page.locator('.side')).not.toHaveAttribute('inert')
})

test('Escape closes onboarding dialog', async ({ page }) => {
  await page.goto('/?start&nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()
  await expect(dialog.getByText('ใช้เน็ตมือถือทำอะไร วันละนานแค่ไหน?')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.locator('.side')).not.toHaveAttribute('inert')
})

test('browser Back from step 2 shows step 1 with earlier choices kept, and step 1 Back returns to landing', async ({ page }) => {
  await page.goto('/?start&nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()

  const videoBtn = dialog.getByRole('button', { name: /วิดีโอคอล \/ ประชุม \/ เรียนออนไลน์/ })
  await expect(videoBtn).toContainText('LINE')
  await videoBtn.click()
  await expect(videoBtn).toHaveAttribute('aria-pressed', 'true')

  await dialog.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(dialog.getByText('งบต่อเดือนเท่าไหร่?')).toBeVisible()

  // Browser Back -> step 1 with choice preserved.
  await page.goBack()
  await expect(dialog.getByText('ใช้เน็ตมือถือทำอะไร วันละนานแค่ไหน?')).toBeVisible()
  await expect(videoBtn).toHaveAttribute('aria-pressed', 'true')

  // UI Back on step 1 -> landing (step 0).
  await dialog.getByRole('button', { name: 'ย้อนกลับ' }).click()
  await expect(dialog.getByRole('button', { name: 'เริ่มเลย' })).toBeVisible()
})

test('phone 360x740 with 3 activities shows both live estimate and Next inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/?start&nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()

  // Social is already on; add Video and Gaming (3 selected).
  await dialog.getByRole('button', { name: /ดูคลิป/ }).click()
  await dialog.getByRole('button', { name: /เล่นเกม/ }).click()

  const footer = dialog.locator('.onb-actions')
  const estimate = footer.locator('.onb-est')
  const next = footer.getByRole('button', { name: 'ถัดไป' })

  await expect(estimate).toBeVisible()
  await expect(estimate).toContainText('GB/เดือน')
  await expect(estimate).toContainText('เฉลี่ยไทย ~35 GB')
  await expect(next).toBeVisible()
  await expectInsideViewport(estimate, 'Estimate')
  await expectInsideViewport(next, 'Next')
})

test('deselecting all activities shows prompt and shakes footer when Next is tapped', async ({ page }) => {
  await page.goto('/?start&nointro')
  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await dialog.getByRole('button', { name: 'เริ่มเลย' }).click()

  // Deselect default Social activity.
  await dialog.getByRole('button', { name: /โซเชียล/ }).click()

  const footer = dialog.locator('.onb-actions')
  const next = footer.getByRole('button', { name: 'ถัดไป' })
  await expect(footer).toContainText('เลือกอย่างน้อย 1 อย่าง')
  await expect(next).toHaveAttribute('aria-disabled', 'true')

  // Playwright treats aria-disabled="true" as disabled for actionability checks;
  // force: true simulates a real user tapping the button to trigger the shake feedback.
  await next.click({ force: true })
  await expect(footer).toHaveClass(/m-shake/)
  await expect(dialog.getByText('ใช้เน็ตมือถือทำอะไร วันละนานแค่ไหน?')).toBeVisible()
})

test('edit mode shows only one Cancel button', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('signal-th.prefs.v2', JSON.stringify({ uses: { social: 1 }, budget: 500 }))
  })
  await page.goto('/?at=13.7462,100.5347&nointro')
  await page.getByRole('tab', { name: 'แพ็กเกจ' }).click()
  await page.getByRole('button', { name: /งบ ≤ 500/ }).click()

  const dialog = page.getByRole('dialog', { name: 'หาแพ็กเกจที่เหมาะกับคุณ' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'ยกเลิก' })).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: 'บันทึก' })).toBeVisible()
})
