import { mockPackageSource } from './mock/packages'
import { mockPlaceSource } from './mock/places'
import { createMockSignalSource } from './mock/signal'
import type { PackageSource, PlaceSource, SignalSource } from './source'
import { createStaticSignalSource } from './static/signal'

// Single switch point between mock and real data.
// Real signal data needs the pipeline export in public/data; `VITE_DATA=mock pnpm dev` uses the mock.
export const signalSource: SignalSource =
  import.meta.env.VITE_DATA === 'mock' ? createMockSignalSource() : createStaticSignalSource()

// Still mock: geocoder (Photon/Nominatim later) and the Phase 2 package catalogue.
export const placeSource: PlaceSource = mockPlaceSource
export const packageSource: PackageSource = mockPackageSource

export const IS_MOCK = signalSource.mock
