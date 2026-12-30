import type { PlaceSource } from '../source'
import type { Place } from '../types'

// MOCK geocoder: a fixed list. Real option later: Photon (photon.komoot.io) or Nominatim.

const PLACES: Place[] = [
  { id: 'siam', name_th: 'สยามพารากอน', name_en: 'Siam Paragon', province: 'Bangkok', lat: 13.7462, lng: 100.5347 },
  { id: 'asok', name_th: 'แยกอโศก', name_en: 'Asok Intersection', province: 'Bangkok', lat: 13.7373, lng: 100.5603 },
  { id: 'chatuchak', name_th: 'ตลาดนัดจตุจักร', name_en: 'Chatuchak Market', province: 'Bangkok', lat: 13.7999, lng: 100.5503 },
  { id: 'bangna', name_th: 'บางนา', name_en: 'Bang Na', province: 'Bangkok', lat: 13.6681, lng: 100.6045 },
  { id: 'nonthaburi', name_th: 'ท่าน้ำนนท์', name_en: 'Tha Nam Non', province: 'Nonthaburi', lat: 13.8411, lng: 100.4935 },
  { id: 'nimman', name_th: 'นิมมานเหมินท์', name_en: 'Nimmanhaemin', province: 'Chiang Mai', lat: 18.7984, lng: 98.9676 },
  { id: 'cm-oldcity', name_th: 'ประตูท่าแพ', name_en: 'Tha Phae Gate', province: 'Chiang Mai', lat: 18.7877, lng: 98.9933 },
  { id: 'kku', name_th: 'มหาวิทยาลัยขอนแก่น', name_en: 'Khon Kaen University', province: 'Khon Kaen', lat: 16.4746, lng: 102.8236 },
  { id: 'patong', name_th: 'หาดป่าตอง', name_en: 'Patong Beach', province: 'Phuket', lat: 7.8961, lng: 98.2961 },
  { id: 'phuket-town', name_th: 'เมืองภูเก็ต', name_en: 'Phuket Town', province: 'Phuket', lat: 7.8804, lng: 98.3923 },
  { id: 'hatyai', name_th: 'ตลาดกิมหยง', name_en: 'Kim Yong Market', province: 'Songkhla', lat: 7.0063, lng: 100.4705 },
  { id: 'pai', name_th: 'ถนนคนเดินปาย', name_en: 'Pai Walking Street', province: 'Mae Hong Son', lat: 19.3583, lng: 98.44 },
]

export const mockPlaceSource: PlaceSource = {
  prefetch() {
    // in-memory list: nothing to load
  },

  async search(query) {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return PLACES.filter((p) =>
      [p.name_th, p.name_en, p.province].some((s) => s.toLowerCase().includes(q)),
    ).slice(0, 6)
  },
}
