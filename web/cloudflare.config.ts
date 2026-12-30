import { defineConfig } from 'cf/config'

// Assets-only Worker: `pnpm build` then `cf deploy ./dist` (scripts deploy:preview / deploy:prod).
// public/data (pipeline export, ~110 MB, 1,900 files) ships inside dist; the largest file (coverage.pmtiles,
// ~18 MB) is under the 25 MiB per-asset limit, so no R2 bucket is needed yet.
export default defineConfig({
  worker: {
    name: 'signal-th',
    compatibilityDate: '2026-12-01',
    // the app is one page (state lives in ?at= and localStorage); unknown paths get public/404.html
    assets: { notFoundHandling: '404-page', htmlHandling: 'auto-trailing-slash' },
  },
})
