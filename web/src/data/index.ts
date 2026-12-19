import { mockPackageSource } from './mock/packages'
import { mockPlaceSource } from './mock/places'
import { createMockSignalSource } from './mock/signal'
import type { PackageSource, PlaceSource, SignalSource } from './source'
import { staticPackageSource } from './static/packages'
import { createStaticPlaceSource } from './static/places'
import { createStaticSignalSource } from './static/signal'

// Single switch point between mock and real data.
// Real signal data needs the pipeline export in public/data; `VITE_DATA=mock pnpm dev` uses the mock.
export const signalSource: SignalSource =
  import.meta.env.VITE_DATA === 'mock' ? createMockSignalSource() : createStaticSignalSource()

// Offline GeoNames index (public/data/places.json); the mock list with VITE_DATA=mock.
export const placeSource: PlaceSource =
  import.meta.env.VITE_DATA === 'mock' ? mockPlaceSource : createStaticPlaceSource()
// Real catalogue from research/packages.json when it exists, unless VITE_DATA=mock.
export const packageSource: PackageSource =
  (import.meta.env.VITE_DATA !== 'mock' && staticPackageSource) || mockPackageSource

export const IS_MOCK = signalSource.mock
