import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'

// E2E runs against a production build (`vite build` + `vite preview`), never the dev server
// (Vite 8 allows one dev server per project). PW_PORT lets parallel worktrees use their own port.
// public/data (the pipeline export) is gitignored: without it the build falls back to mock data.
const port = Number(process.env.PW_PORT ?? 4310)
const hasData = existsSync('public/data/coverage.pmtiles')
const baseURL = process.env.BASE_URL ?? `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'th-TH',
    // the system Google Chrome: no browser download needed
    channel: 'chrome',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 860 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // own outDir: never overwrite dist/ that a manual `pnpm preview` may be serving
        command: `${hasData ? '' : 'VITE_DATA=mock '}pnpm exec tsc -b && ${hasData ? '' : 'VITE_DATA=mock '}pnpm exec vite build --outDir dist-e2e --emptyOutDir && pnpm exec vite preview --outDir dist-e2e --port ${port} --strictPort`,
        url: baseURL,
        timeout: 180_000,
        reuseExistingServer: false,
      },
})
