import { expect, test, type Locator } from '@playwright/test'

// Signal tab & map checks (real data at Siam Paragon: /?at=13.7462,100.5347).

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

test('signal tab shows plain verdict, clean aria-labels, 4 legend swatches, and no missing-image warnings', async ({
  page,
}) => {
  const warnings: string[] = []
  page.on('console', (m) => {
    const text = m.text()
    if (/could not be loaded/i.test(text)) warnings.push(text)
  })

  await page.goto('/?at=13.7462,100.5347')
  await expect(page.getByRole('tab', { name: 'สัญญาณ' })).toHaveAttribute('aria-selected', 'true')

  // Verdict line names a carrier and replaces H3 jargon.
  const verdict = page.locator('.signal-verdict')
  await expect(verdict).toBeVisible()
  await expect(verdict).toContainText(/AIS|True|dtac|NT/)
  await expect(page.getByText('H3 · res 8')).toHaveCount(0)

  // All 4 carrier rows have aria-labels containing "จาก 5".
  const rows = page.locator('.rows .row')
  await expect(rows).toHaveCount(4)
  for (let i = 0; i < 4; i++) {
    await expect(rows.nth(i)).toHaveAttribute('aria-label', /จาก 5/)
  }

  // Legend under "ดีที่สุด" has 4 discrete carrier swatches (not a rainbow gradient bar).
  const bestLegend = page.getByRole('group', { name: 'ค่ายที่สัญญาณดีที่สุด' })
  await expect(bestLegend).toBeVisible()
  await expect(bestLegend.locator('.legend-swatch-item')).toHaveCount(4)
  await expect(bestLegend.locator('.legend-bar')).toHaveCount(0)

  // Switching to a single carrier shows the 0 → 5 strength ramp; switching back restores 4 swatches.
  await page.getByRole('group', { name: 'ค่ายบนแผนที่' }).getByRole('button', { name: 'AIS', exact: true }).click()
  await expect(page.locator('.legend-bar')).toBeVisible()
  await page.getByRole('group', { name: 'ค่ายบนแผนที่' }).getByRole('button', { name: 'ดีที่สุด', exact: true }).click()
  await expect(bestLegend.locator('.legend-swatch-item')).toHaveCount(4)

  // Give map tiles a moment to load and verify no "could not be loaded" warnings fired.
  await page.waitForTimeout(2000)
  expect(warnings, warnings.join('\n')).toEqual([])
})

test('on a 360×740 phone all 4 carrier rows are inside the viewport', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone layout check')
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/?at=13.7462,100.5347')

  const rows = page.locator('.rows .row')
  await expect(rows).toHaveCount(4)

  const body = page.locator('.side-body')
  await expect(body).toBeVisible()

  // Wait for verdict/rows to settle before checking bounds.
  await expect(page.locator('.signal-verdict')).toBeVisible()

  // If the card overflows .side-body slightly, scroll it into view; either way all 4 rows must fit cleanly.
  const firstBox = await rows.nth(0).boundingBox()
  const lastBox = await rows.nth(3).boundingBox()
  if (firstBox && lastBox && (firstBox.y < 0 || lastBox.y + lastBox.height > 740)) {
    await body.evaluate((el) => {
      el.scrollTop = 0
    })
    await rows.nth(3).scrollIntoViewIfNeeded()
  }

  for (let i = 0; i < 4; i++) {
    await expectInsideViewport(rows.nth(i), `carrier row ${i}`)
  }
})
