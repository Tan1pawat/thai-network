// Places people search for by their everyday name. GeoNames has provinces, districts, islands, hospitals and
// stations, but not the neighbourhoods, beaches and campuses people actually type, so those are curated here.
// Coordinates are city-block accurate (a pin somewhere inside the place); anything less certain is left out.

export interface PlaceAlias {
  th: string
  en: string
  /** Other names the same place is known by: English spellings, abbreviations, the tourist name. */
  alt: string[]
  lat: number
  lng: number
  province: string
}

export const ALIASES: PlaceAlias[] = [
  // Bangkok neighbourhoods
  { th: 'นิมมาน', en: 'Nimman', alt: ['Nimmanhaemin', 'Nimmanhaemin Road', 'นิมมานเหมินทร์'], lat: 18.7967, lng: 98.9672, province: 'เชียงใหม่' },
  { th: 'สยาม', en: 'Siam', alt: ['Siam Square', 'สยามสแควร์'], lat: 13.7455, lng: 100.5331, province: 'กรุงเทพฯ' },
  { th: 'สีลม', en: 'Silom', alt: ['Silom Road', 'ถนนสีลม'], lat: 13.729, lng: 100.534, province: 'กรุงเทพฯ' },
  { th: 'อโศก', en: 'Asok', alt: ['Asoke', 'อโศกมนตรี'], lat: 13.737, lng: 100.56, province: 'กรุงเทพฯ' },
  { th: 'ทองหล่อ', en: 'Thonglor', alt: ['Thong Lo', 'ทองหล่อซอย'], lat: 13.73, lng: 100.582, province: 'กรุงเทพฯ' },
  { th: 'เอกมัย', en: 'Ekkamai', alt: ['Ekamai'], lat: 13.719, lng: 100.585, province: 'กรุงเทพฯ' },
  { th: 'พร้อมพงษ์', en: 'Phrom Phong', alt: ['Prom Phong'], lat: 13.7305, lng: 100.5695, province: 'กรุงเทพฯ' },
  { th: 'ชิดลม', en: 'Chit Lom', alt: ['Chidlom'], lat: 13.744, lng: 100.543, province: 'กรุงเทพฯ' },
  { th: 'เพลินจิต', en: 'Ploenchit', alt: ['Ploen Chit'], lat: 13.743, lng: 100.548, province: 'กรุงเทพฯ' },
  { th: 'อารีย์', en: 'Ari', alt: ['Aree'], lat: 13.7797, lng: 100.5445, province: 'กรุงเทพฯ' },
  { th: 'จตุจักร', en: 'Chatuchak', alt: ['Chatuchak Market', 'ตลาดจตุจักร', 'เจเจ'], lat: 13.7999, lng: 100.55, province: 'กรุงเทพฯ' },
  { th: 'บางรัก', en: 'Bang Rak', alt: ['Bangrak'], lat: 13.728, lng: 100.514, province: 'กรุงเทพฯ' },
  { th: 'เยาวราช', en: 'Yaowarat', alt: ['Chinatown', 'ไชน่าทาวน์'], lat: 13.74, lng: 100.51, province: 'กรุงเทพฯ' },
  { th: 'ข้าวสาร', en: 'Khao San', alt: ['Khaosan', 'Khao San Road', 'ถนนข้าวสาร'], lat: 13.759, lng: 100.497, province: 'กรุงเทพฯ' },
  { th: 'สนามหลวง', en: 'Sanam Luang', alt: [], lat: 13.755, lng: 100.493, province: 'กรุงเทพฯ' },
  { th: 'วัดโพธิ์', en: 'Wat Pho', alt: ['Wat Phra Chetuphon'], lat: 13.7465, lng: 100.4927, province: 'กรุงเทพฯ' },
  { th: 'วัดอรุณ', en: 'Wat Arun', alt: ['Wat Arun Ratchawararam'], lat: 13.7437, lng: 100.4889, province: 'กรุงเทพฯ' },
  { th: 'พระโขนง', en: 'Phra Khanong', alt: ['Pra Khanong'], lat: 13.715, lng: 100.59, province: 'กรุงเทพฯ' },
  { th: 'ราชเทวี', en: 'Ratchathewi', alt: ['Ratchatewi'], lat: 13.752, lng: 100.5315, province: 'กรุงเทพฯ' },
  { th: 'พญาไท', en: 'Phaya Thai', alt: ['Payathai'], lat: 13.7567, lng: 100.5336, province: 'กรุงเทพฯ' },

  // Universities and airports
  { th: 'จุฬาลงกรณ์มหาวิทยาลัย', en: 'Chulalongkorn University', alt: ['จุฬา', 'Chula', 'CU'], lat: 13.7383, lng: 100.5322, province: 'กรุงเทพฯ' },
  { th: 'มหาวิทยาลัยเกษตรศาสตร์', en: 'Kasetsart University', alt: ['ม.เกษตร', 'เกษตรศาสตร์', 'Kasetsart', 'KU'], lat: 13.847, lng: 100.569, province: 'กรุงเทพฯ' },
  { th: 'มหาวิทยาลัยธรรมศาสตร์', en: 'Thammasat University', alt: ['มธ', 'ธรรมศาสตร์', 'Tha Prachan'], lat: 13.7565, lng: 100.492, province: 'กรุงเทพฯ' },
  { th: 'สจล. ลาดกระบัง', en: 'KMITL', alt: ['สจล.', 'สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง', 'King Mongkut Ladkrabang'], lat: 13.729, lng: 100.778, province: 'กรุงเทพฯ' },
  { th: 'มหาวิทยาลัยมหิดล', en: 'Mahidol University', alt: ['มหิดล', 'Salaya', 'ศาลายา'], lat: 13.794, lng: 100.325, province: 'นครปฐม' },
  { th: 'มหาวิทยาลัยเชียงใหม่', en: 'Chiang Mai University', alt: ['มช', 'ม.ช.', 'CMU'], lat: 18.802, lng: 98.952, province: 'เชียงใหม่' },
  { th: 'มหาวิทยาลัยขอนแก่น', en: 'Khon Kaen University', alt: ['มข', 'KKU'], lat: 16.475, lng: 102.825, province: 'ขอนแก่น' },
  { th: 'มหาวิทยาลัยสงขลานครินทร์', en: 'Prince of Songkla University', alt: ['ม.อ.', 'PSU'], lat: 7.008, lng: 100.497, province: 'สงขลา' },
  { th: 'สนามบินสุวรรณภูมิ', en: 'Suvarnabhumi Airport', alt: ['สุวรรณภูมิ', 'Suvarnabhumi'], lat: 13.69, lng: 100.7501, province: 'สมุทรปราการ' },
  { th: 'ดอนเมือง', en: 'Don Mueang', alt: ['Don Mueang Airport', 'Don Muang', 'สนามบินดอนเมือง'], lat: 13.9126, lng: 100.6068, province: 'กรุงเทพฯ' },

  // Beaches and islands
  { th: 'ป่าตอง', en: 'Patong', alt: ['Patong Beach', 'หาดป่าตอง'], lat: 7.896, lng: 98.296, province: 'ภูเก็ต' },
  { th: 'กะตะ', en: 'Kata', alt: ['Kata Beach', 'หาดกะตะ'], lat: 7.821, lng: 98.299, province: 'ภูเก็ต' },
  { th: 'กะรน', en: 'Karon', alt: ['Karon Beach', 'หาดกะรน'], lat: 7.846, lng: 98.294, province: 'ภูเก็ต' },
  { th: 'บางลา', en: 'Bangla', alt: ['Bangla Road', 'ถนนบางลา'], lat: 7.893, lng: 98.2965, province: 'ภูเก็ต' },
  { th: 'อ่าวนาง', en: 'Ao Nang', alt: ['Ao Nang Beach', 'หาดอ่าวนาง'], lat: 8.034, lng: 98.822, province: 'กระบี่' },
  { th: 'ไร่เลย์', en: 'Railay', alt: ['Railay Beach', 'หาดไร่เลย์'], lat: 8.011, lng: 98.837, province: 'กระบี่' },
  { th: 'หาดใหญ่', en: 'Hat Yai', alt: ['Haad Yai'], lat: 7.008, lng: 100.474, province: 'สงขลา' },
  { th: 'หัวหิน', en: 'Hua Hin', alt: ['Hua Hin Beach', 'หาดหัวหิน'], lat: 12.568, lng: 99.958, province: 'ประจวบคีรีขันธ์' },
  { th: 'พัทยา', en: 'Pattaya', alt: ['Pattaya Beach', 'หาดพัทยา'], lat: 12.933, lng: 100.883, province: 'ชลบุรี' },
  { th: 'จอมเทียน', en: 'Jomtien', alt: ['Jomtien Beach', 'หาดจอมเทียน'], lat: 12.884, lng: 100.884, province: 'ชลบุรี' },
  { th: 'เกาะสมุย', en: 'Ko Samui', alt: ['Koh Samui', 'สมุย', 'Chaweng'], lat: 9.512, lng: 100.013, province: 'สุราษฎร์ธานี' },
  { th: 'เกาะพะงัน', en: 'Ko Pha Ngan', alt: ['Koh Phangan'], lat: 9.73, lng: 100.02, province: 'สุราษฎร์ธานี' },
  { th: 'เกาะเต่า', en: 'Ko Tao', alt: ['Koh Tao'], lat: 10.095, lng: 99.84, province: 'สุราษฎร์ธานี' },
  { th: 'เกาะช้าง', en: 'Ko Chang', alt: ['Koh Chang'], lat: 12.05, lng: 102.32, province: 'ตราด' },
  { th: 'ปาย', en: 'Pai', alt: ['Pai District'], lat: 19.358, lng: 98.44, province: 'แม่ฮ่องสอน' },
  { th: 'เขาใหญ่', en: 'Khao Yai', alt: ['Khao Yai National Park', 'อุทยานแห่งชาติเขาใหญ่'], lat: 14.44, lng: 101.37, province: 'นครราชสีมา' },
]
