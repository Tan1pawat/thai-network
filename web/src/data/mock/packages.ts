import type { PackageSource } from '../source'
import type { Package } from '../types'

// MOCK catalogue for Phase 2. Names and prices are invented: not real offers.

const PACKAGES: Package[] = [
  { id: 'ais_sim_299', carrier: 'AIS', name: 'Mock Sim 299', category: 'sim_monthly', price_thb: 299, max_speed_mbps: 20, data_type: 'capped', data_gb: 30, tags: ['streaming'] },
  { id: 'ais_sim_599', carrier: 'AIS', name: 'Mock 5G Max 599', category: 'sim_monthly', price_thb: 599, max_speed_mbps: 300, data_type: 'unlimited', tags: ['streaming', 'gaming'] },
  { id: 'ais_home_599', carrier: 'AIS', name: 'Mock 5G Home 599', category: '5g_home_wifi', price_thb: 599, max_speed_mbps: 100, data_type: 'unlimited', tags: ['work_from_home', 'streaming'] },
  { id: 'ais_home_899', carrier: 'AIS', name: 'Mock 5G Home 899', category: '5g_home_wifi', price_thb: 899, max_speed_mbps: 300, data_type: 'unlimited', tags: ['work_from_home', 'streaming', 'gaming'] },
  { id: 'true_sim_249', carrier: 'TRUE', name: 'Mock Sim 249', category: 'sim_monthly', price_thb: 249, max_speed_mbps: 15, data_type: 'capped', data_gb: 25, tags: [] },
  { id: 'true_sim_499', carrier: 'TRUE', name: 'Mock 5G 499', category: 'sim_monthly', price_thb: 499, max_speed_mbps: 200, data_type: 'unlimited', tags: ['streaming', 'gaming'] },
  { id: 'true_home_549', carrier: 'TRUE', name: 'Mock 5G Home 549', category: '5g_home_wifi', price_thb: 549, max_speed_mbps: 100, data_type: 'unlimited', tags: ['work_from_home', 'streaming'] },
  { id: 'true_year_1990', carrier: 'TRUE', name: 'Mock Year Sim', category: 'sim_yearly', price_thb: 166, max_speed_mbps: 4, data_type: 'unlimited', tags: [] },
  { id: 'dtac_sim_349', carrier: 'DTAC', name: 'Mock Sim 349', category: 'sim_monthly', price_thb: 349, max_speed_mbps: 30, data_type: 'capped', data_gb: 50, tags: ['streaming'] },
  { id: 'dtac_home_499', carrier: 'DTAC', name: 'Mock Home 499', category: '5g_home_wifi', price_thb: 499, max_speed_mbps: 75, data_type: 'unlimited', tags: ['work_from_home'] },
  { id: 'dtac_year_1500', carrier: 'DTAC', name: 'Mock Year Sim', category: 'sim_yearly', price_thb: 125, max_speed_mbps: 6, data_type: 'unlimited', tags: [] },
  { id: 'nt_sim_199', carrier: 'NT', name: 'Mock Sim 199', category: 'sim_monthly', price_thb: 199, max_speed_mbps: 10, data_type: 'unlimited', tags: [] },
  { id: 'nt_home_399', carrier: 'NT', name: 'Mock Home 399', category: '5g_home_wifi', price_thb: 399, max_speed_mbps: 50, data_type: 'unlimited', tags: ['work_from_home'] },
]

export const mockPackageSource: PackageSource = {
  mock: true,
  async list() {
    return PACKAGES
  },
}
