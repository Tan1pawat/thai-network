import type { CarrierId } from '../data/types'

export interface Carrier {
  id: CarrierId
  label: string
  /** Brand color. Approximate values: check against each carrier's brand guide before launch. */
  color: string
  /** Text color that reads on top of `color`. */
  ink: string
}

export const CARRIERS: Record<CarrierId, Carrier> = {
  AIS: { id: 'AIS', label: 'AIS', color: '#8DC63F', ink: '#0B0B0B' },
  TRUE: { id: 'TRUE', label: 'True', color: '#ED1C24', ink: '#FFFFFF' },
  DTAC: { id: 'DTAC', label: 'dtac', color: '#00AEEF', ink: '#0B0B0B' },
  NT: { id: 'NT', label: 'NT', color: '#FDB913', ink: '#0B0B0B' },
}

export const CARRIER_IDS = Object.keys(CARRIERS) as CarrierId[]

/** Map view: one carrier, or the best carrier in each hexagon. */
export type CarrierView = CarrierId | 'BEST'
