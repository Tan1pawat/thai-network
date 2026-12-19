import type { PackageSource } from '../source'
import type { Package } from '../types'

// Real catalogue: agy researches research/packages.json, then `uv run tnm-verify-packages` (pipeline/)
// keeps only rows whose cited carrier page shows the price and quota, into ../packages.verified.json.
// Bundled at build time. The glob is empty when that file does not exist, so callers fall back to the mock.
const found = import.meta.glob<{ updated: string; verified_at: string; packages: Package[] }>('../packages.verified.json', {
  eager: true,
  import: 'default',
})
const catalogue = Object.values(found)[0] ?? null

export const staticPackageSource: PackageSource | null =
  catalogue && catalogue.packages.length > 0
    ? {
        mock: false,
        updated: catalogue.verified_at,
        async list() {
          return catalogue.packages
        },
      }
    : null
