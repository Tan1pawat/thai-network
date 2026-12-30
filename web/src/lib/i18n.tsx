import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'th' | 'en'
type Vars = Record<string, string | number>

const STORAGE_KEY = 'signal-th.lang'

const th = {
  // Language switch
  'lang.switch': 'Switch to English',

  // Brand & shell
  'brand.tagline': 'เทียบสัญญาณมือถือและแพ็กเกจทั่วไทย',
  'brand.mock': ' · ข้อมูลจำลอง',
  'tab.signal': 'สัญญาณ',
  'tab.packages': 'แพ็กเกจ',
  'tab.listAria': 'เลือกแท็บสัญญาณหรือแพ็กเกจ',
  'sheet.handle': 'ย่อหรือขยายแผงข้อมูล',
  'foot.mock': 'ข้อมูลจำลอง: ตำแหน่งเสาสมมติ ไม่ใช่ข้อมูลจริง',
  'foot.real': 'คะแนนเป็นการประมาณจากตำแหน่งเสาที่ผู้ใช้ช่วยกันเก็บ (OpenCellID, MLS 2020–24) ไม่ใช่การวัดจริง',
  'foot.sources': 'ที่มาข้อมูล',
  'foot.realMockPkgs': ' · แพ็กเกจยังเป็นข้อมูลจำลอง',

  // Notices & GPS
  'gps.unsupported': 'เบราว์เซอร์นี้ไม่รองรับ GPS',
  'gps.denied': 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง',
  'gps.failed': 'ไม่สามารถหาตำแหน่งของคุณได้',
  'notice.tapMap': 'แตะบนแผนที่ตรงจุดที่จะใช้เน็ต',
  'url.invalid': 'ลิงก์ไม่ถูกต้อง',
  'url.outside': 'จุดนี้อยู่นอกประเทศไทย',
  'shell.offline': 'ออฟไลน์',
  'shell.loadFailed': 'โหลดข้อมูลไม่ได้',
  'shell.retry': 'ลองใหม่',
  'place.gps': 'ตำแหน่งของคุณ',
  'place.map': 'จุดที่ปักไว้',
  'place.share': 'แชร์ลิงก์',
  'place.copied': 'คัดลอกแล้ว',
  'place.copyFailed': 'คัดลอกไม่ได้',

  // Common actions & units
  'common.back': 'ย้อนกลับ',
  'common.next': 'ถัดไป',
  'common.cancel': 'ยกเลิก',
  'common.save': 'บันทึก',
  'unit.thb': 'บาท',
  'unit.m': 'ม.',
  'unit.km': 'กม.',

  // Search box
  'search.placeholder': 'ค้นหาสถานที่',
  'search.aria': 'ค้นหาสถานที่',
  'search.gpsAria': 'ใช้ตำแหน่งปัจจุบัน',
  'search.results': 'ผลการค้นหา',
  'search.loading': 'กำลังค้นหา…',
  'search.notFound': 'ไม่พบ “{q}” · ลองชื่ออำเภอหรือจังหวัด',
  'search.offline': 'ค้นหาไม่ได้ตอนนี้ (ออฟไลน์?)',

  // Map layer & legend
  'map.layer': 'ค่ายบนแผนที่',
  'map.best': 'ดีที่สุด',
  'legend.best': 'ค่ายที่สัญญาณดีที่สุด',
  'legend.ooklaOnly': 'มีการทดสอบความเร็ว แต่ไม่มีข้อมูลเสา',

  // Dot meter
  'meter.aria': '{score} จาก 5',

  // Compare card (Signal tab)
  'cell.idleTitle': 'ยังไม่ได้เลือกจุด',
  'cell.idleHint': 'แตะบนแผนที่ ค้นหาสถานที่ หรือกดปุ่มตำแหน่ง เพื่อเทียบสัญญาณแต่ละค่ายตรงจุดนั้น',
  'cell.areaLabel': 'พื้นที่',
  'cell.loading': 'กำลังอ่านข้อมูล…',
  'cell.noData': 'ไม่มีข้อมูล',
  'cell.noDataMock': 'ข้อมูลจำลองนี้มีเฉพาะกรุงเทพฯ เชียงใหม่ ขอนแก่น ภูเก็ต หาดใหญ่ และปาย',
  'cell.noDataHint': 'ไม่พบข้อมูลเสาในระยะ 6 กม. และไม่มีผลทดสอบความเร็วตรงนี้ ไม่ได้แปลว่าไม่มีสัญญาณ แต่ยังไม่มีข้อมูลเปิดเผย',
  'cell.areaAvg': 'เฉลี่ยทั้งพื้นที่ · รวมทุกค่าย',
  'cell.areaAvgTests': 'เฉลี่ยทั้งพื้นที่ · รวมทุกค่าย · {count} ครั้ง',
  'cell.areaTooFew': 'ความเร็วเฉลี่ย · มีผลทดสอบน้อยเกินไป',
  'cell.speedOnlyHint': 'มีคนทดสอบความเร็วตรงนี้ได้ แต่ยังไม่มีข้อมูลเสาของค่ายใดในข้อมูลเปิดเผย',
  'cell.towers': '{count} เสา',
  'cell.noTowerData': 'ไม่มีข้อมูลเสา',
  'cell.verdictOne': 'แถวนี้ {carrier} แรงสุด {score}/5',
  'cell.verdictTie': 'แถวนี้ {carriers} แรงพอ ๆ กัน ({score}/5)',
  'cell.verdictAllTie': 'แถวนี้ทุกค่ายแรงพอ ๆ กัน ({score}/5)',
  'cell.and': 'และ',
  'cell.downloadLabel': 'ดาวน์โหลด',
  'cell.latencyLabel': 'ความหน่วง',
  'cell.h3Foot': 'รหัสพื้นที่ {id}',
  'cell.rowAria': '{carrier} คะแนน {score} จาก 5, เสาใกล้สุด {dist}, {towers}{fiveG}',
  'cell.rowAriaNoTower': '{carrier} ไม่มีข้อมูลเสา',
  'cell.rowAria5g': ', มี 5G',
  'cell.rowAriaTowers': '{count} เสา',
  'cell.distMeterFull': '{value} เมตร',
  'cell.distKmFull': '{value} กิโลเมตร',
  'cell.tooltipNoTower': 'ไม่มีข้อมูลเสา',

  // Onboarding
  'onb.dialogAria': 'หาแพ็กเกจที่เหมาะกับคุณ',
  'onb.landingTitle': 'หาเน็ตมือถือที่คุ้มที่สุด ตรงจุดที่คุณใช้จริง',
  'onb.landingDesc': 'เทียบสัญญาณและแพ็กเกจ AIS · True · dtac · NT ตามจุดที่คุณใช้จริง ฟรี ไม่ต้องสมัคร',
  'onb.previewLabel': 'ตอบแค่ 3 ข้อ',
  'onb.previewQ1': 'ใช้ทำอะไร',
  'onb.previewQ2': 'งบ',
  'onb.previewQ3': 'ที่ไหน',
  'onb.carriersLabel': 'ครบทั้ง 4 ค่าย',
  'onb.landingMeta': 'ฟรี · ไม่เก็บตำแหน่งของคุณ',
  'onb.start': 'เริ่มเลย',
  'onb.viewMap': 'ดูแผนที่สัญญาณ',
  'onb.stepAria': 'ขั้นตอนที่ {step} จาก {total}',
  'onb.edit': 'แก้ไข',
  'onb.skipToMap': 'ข้ามไปดูแผนที่',
  'onb.s1Title': 'ใช้เน็ตมือถือทำอะไร วันละนานแค่ไหน?',
  'onb.s1Note': 'แตะเลือกได้หลายอย่าง · นับเฉพาะตอนไม่ได้ต่อ Wi-Fi',
  'onb.hoursAria': 'จำนวนชั่วโมงต่อวันสำหรับ{name}',
  'onb.estimate': 'ประมาณการ',
  'onb.pickOne': 'เลือกอย่างน้อย 1 อย่าง',
  'onb.vsAvg': 'คุณ ≈ {gb} GB · เฉลี่ยไทย ~{avg} GB/เดือน',
  'onb.vsAvgUnlimited': 'คุณ: ไม่อั้น · เฉลี่ยไทย ~{avg} GB/เดือน',
  'onb.meterAria': 'ระดับการใช้เน็ต {level} จาก {max}',
  'onb.avgNote': 'คนไทยใช้เน็ตมือถือเฉลี่ย ~{gb} GB/เดือน (Ericsson, AIS 2025)',
  'onb.s2Title': 'งบต่อเดือนเท่าไหร่?',
  'onb.budgetLabel': 'งบต่อเดือน (รวม VAT)',
  'onb.budgetAria': 'งบต่อเดือน (บาท)',
  'onb.yearlyNote': 'ซิมรายปีคิดเป็นราคาต่อเดือน (ราคาทั้งปี ÷ 12)',
  'onb.s3Title': 'จะใช้เน็ตที่ไหน?',
  'onb.s3Desc': 'สัญญาณต่างกันมากในแต่ละซอย เลือกจุดที่ใช้จริง เช่น บ้าน หรือที่ทำงาน',
  'onb.locating': 'กำลังหาตำแหน่ง…',
  'onb.optGps': 'ตำแหน่งปัจจุบัน',
  'onb.optGpsSub': 'ใช้ GPS จากเครื่อง',
  'onb.optSearch': 'ค้นหาสถานที่',
  'onb.optSearchSub': 'พิมพ์ชื่อพื้นที่หรือถนน',
  'onb.optMap': 'ปักหมุดบนแผนที่',
  'onb.optMapSub': 'เลือกจุดเองบนแผนที่',
  'onb.gpsError': 'ไม่ได้รับตำแหน่ง ลองค้นหาหรือปักหมุดแทน',
  'onb.privacyNote': 'พิกัดไม่ถูกส่งหรือเก็บไว้ แอปโหลดแค่แผนที่และข้อมูลสัญญาณของพื้นที่กว้าง ๆ รอบจุดนั้น',

  // Plan kinds
  'kind.postpaid': 'รายเดือน',
  'kind.prepaid': 'เติมเงิน',
  'kind.yearly': 'ซิมรายปี',

  // Package panel
  'pkg.notSelected': 'ยังไม่ได้เลือก',
  'pkg.budgetChip': 'งบ ≤ {budget} บาท/เดือน',
  'pkg.loading': 'กำลังอ่านข้อมูลสัญญาณแถวนั้น…',
  'pkg.pickPrompt': 'ปักหมุด ค้นหา หรือใช้ตำแหน่งปัจจุบัน แล้วเราจะจัดอันดับแพ็กเกจตามสัญญาณตรงนั้น',
  'pkg.tabBest': 'แนะนำ',
  'pkg.tabsAria': 'ประเภทแพ็กเกจ',
  'pkg.foundCount': 'พบ {count} แพ็กเกจที่เข้ากับคุณ',
  'pkg.foundNone': 'ไม่พบแพ็กเกจที่ตรงเงื่อนไข',
  'pkg.poorOnly': 'ในงบนี้มีแต่แพ็กเกจของค่ายที่สัญญาณแถวนี้อ่อน (หรือข้อมูลเสาน้อย) เลือกได้ถ้าคุณรู้ว่าค่ายนี้ใช้ได้ดีตรงนั้น',
  'pkg.poorAfter': 'ถัดไปเป็นแพ็กเกจของค่ายที่สัญญาณแถวนี้อ่อน (หรือข้อมูลเสาน้อย) เลือกได้ถ้าคุณรู้ว่าค่ายนี้ใช้ได้ดีตรงนั้น',
  'pkg.bestNote': 'อันดับ 1 ของแต่ละแบบ · กดแท็บด้านบนเพื่อดูทั้งหมดของแบบนั้น',
  'pkg.showTop': 'แสดง {count} อันดับแรก',
  'pkg.showAll': 'ดูทั้งหมด ({count})',
  'pkg.mockNote': 'แพ็กเกจจำลอง · ไม่ใช่ข้อเสนอจริง',
  'pkg.sourceNote': 'ราคาจากเว็บค่าย {updated} · เช็กเงื่อนไขก่อนสมัคร',
  'pkg.scoreNote': 'คะแนน = สัญญาณ 45% · ราคา 40% · เผื่อเน็ต/สปีด 15% · True กับ dtac ใช้เครือข่ายร่วมกัน จึงใช้สัญญาณที่ดีกว่าของสองค่าย',

  // Package specs & terms
  'pkg.unlimited': 'ไม่อั้น',
  'pkg.thenStop': ' แล้วเน็ตหยุด',
  'pkg.thenSpeed': ' แล้วเหลือ {speed}',
  'pkg.fullSpeed': '{gb} GB เต็มสปีด{after}',
  'pkg.speedFull': 'เต็มสปีด',
  'pkg.speedMax': 'สูงสุด {speed}',
  'pkg.throttleWarn': 'หลังหมดโควตาช้ามาก ดูคลิป/วิดีโอคอลไม่ได้',
  'pkg.afterPromo': 'หลังโปรฯ {price} บาท{date}',
  'pkg.oneOffYear': 'จ่ายครั้งเดียว {price} บาท/ปี',
  'pkg.yearlySummary': '{monthly} บาท/เดือน · จ่ายครั้งเดียว {total} บาท/ปี',
  'pkg.contract': 'สัญญา {months} เดือน',
  'pkg.upfront': 'ค่าแรกเข้า {price} บาท',
  'pkg.termsTitle': 'เงื่อนไข',
  'pkg.noExtraTerms': 'ไม่มีสัญญาผูกมัดหรือค่าแรกเข้าเพิ่มเติม',

  // Area notes in package panel
  'pkg.areaNoSignal': 'ไม่มีข้อมูลเสามือถือในรัศมี 30 กม.{nearest} จึงจัดอันดับจากการใช้งานและราคาอย่างเดียว ควรถามคนแถวนั้นหรือลองซิมก่อนสมัครระยะยาว',
  'pkg.areaNearest': ' (ใกล้สุด ~{km} กม.)',
  'pkg.areaRegional': 'ข้อมูลเสาบางค่ายแถวนี้อยู่ไกลกว่า 30 กม. ค่ายนั้นจึงได้คะแนนสัญญาณต่ำไว้ก่อน ควรลองซิมก่อนสมัครระยะยาว',
  'pkg.areaNearby': 'ไม่มีข้อมูลเสาตรงจุดนี้ ใช้จุดใกล้เคียง (ห่างไม่เกิน ~{km} กม.)',
  'pkg.areaMissing': ' · ไม่พบข้อมูลเสา {carriers}',

  // Package row
  'pkg.rowNoTower': '{carrier} · ไม่มีข้อมูลเสาใกล้ ๆ',
  'pkg.rowSignal': 'สัญญาณ {carrier} {score}/5{dist}',
  'pkg.rowDist': ' (อ้างอิงห่าง ~{km} กม.)',
  'pkg.usesNetwork': 'ใช้เครือข่าย {carrier}',
  'pkg.underBudget': 'เหลืองบ {amount} บาท',
  'pkg.overBudget': 'เกินงบ {amount} บาท',
  'pkg.exactBudget': 'พอดีงบ',
  'pkg.weakWarn': 'สัญญาณแถวนี้อาจอ่อน · ควรเช็กหน้างาน',
  'pkg.carrierSite': 'ดูที่เว็บค่าย',
  'pkg.checkedAt': 'ดูที่เว็บค่าย · ตรวจสอบเมื่อ {date}',
  'pkg.checkedShort': 'ตรวจสอบเมื่อ {date}',
  'pkg.perMonth': 'บาท/เดือน',
  'pkg.exVat': 'ก่อน VAT {price} บาท',
  'pkg.exVatYear': 'ก่อน VAT {price} บาท/ปี',
  'pkg.plusVat': 'รวม VAT {price}',
  'pkg.pts': '{pts} คะแนน',
  'pkg.scoreInfoAria': 'ดูวิธีคิดคะแนน {name}',
  'pkg.expandMore': 'ดูรายละเอียด',
  'pkg.expandLess': 'ซ่อนรายละเอียด',
  'pkg.whyRank': 'ทำไมอยู่อันดับนี้',
  'pkg.scoreSignal': 'สัญญาณแถวนี้',
  'pkg.scorePrice': 'ความคุ้มราคา',
  'pkg.scoreHeadroom': 'เผื่อเน็ตและสปีด',
  'pkg.networkShared': 'True และ dtac ใช้เครือข่ายร่วมกัน จึงใช้คะแนนสัญญาณที่ดีกว่าของสองค่าย',
  'pkg.signalNoData': 'ไม่มีข้อมูลเสา',

  // StrongAlt & NoMatch
  'pkg.strongAlt': 'สัญญาณ {net} แถวนี้ดีที่สุด ({score}/5) แต่ไม่มีแพ็กเกจ{kind}ของ {net} ที่พอกับการใช้งานในงบ {budget} บาท ตัวที่ถูกที่สุดที่พอคือ:',
  'pkg.noPlans': 'ยังไม่มีแพ็กเกจประเภทนี้ในข้อมูลของเรา',
  'pkg.noMatchBudget': 'ไม่มีแพ็กเกจประเภทนี้ที่พอกับการใช้งานในงบ {budget} บาท ถ้าเพิ่มงบอีก {extra} บาท จะได้:',
  'pkg.noMatchNeeds': 'ในงบนี้ยังไม่มีแพ็กเกจที่ได้เน็ตหรือสปีดพอ ที่ใกล้เคียงที่สุดคือ:',
} as const

export type DictKey = keyof typeof th

const en: Record<DictKey, string> = {
  // Language switch
  'lang.switch': 'เปลี่ยนเป็นภาษาไทย',

  // Brand & shell
  'brand.tagline': 'Thailand signal & ISP advisor',
  'brand.mock': ' · mock data',
  'tab.signal': 'Signal',
  'tab.packages': 'Packages',
  'tab.listAria': 'Signal or packages',
  'sheet.handle': 'Collapse or expand panel',
  'foot.mock': 'Mock data: invented towers, not real.',
  'foot.real': 'Scores are estimates from crowd-sourced tower positions (OpenCellID, MLS 2020–24), not measurements.',
  'foot.sources': 'Sources',
  'foot.realMockPkgs': ' · Packages are still mock.',

  // Notices & GPS
  'gps.unsupported': 'This browser has no GPS access.',
  'gps.denied': 'Location permission denied.',
  'gps.failed': 'Could not get your location.',
  'notice.tapMap': 'Tap the map where you will use mobile data.',
  'url.invalid': 'Invalid link',
  'url.outside': 'That point is outside Thailand',
  'shell.offline': 'Offline',
  'shell.loadFailed': 'Could not load data',
  'shell.retry': 'Try again',
  'place.gps': 'Your location',
  'place.map': 'Pinned spot',
  'place.share': 'Share link',
  'place.copied': 'Copied',
  'place.copyFailed': 'Could not copy',

  // Common actions & units
  'common.back': '← Back',
  'common.next': 'Next →',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'unit.thb': 'THB',
  'unit.m': 'm',
  'unit.km': 'km',

  // Search box
  'search.placeholder': 'Search a place',
  'search.aria': 'Search a place',
  'search.gpsAria': 'Use my location',
  'search.results': 'Search results',
  'search.loading': 'Searching…',
  'search.notFound': 'No results for “{q}” · try a district or province',
  'search.offline': 'Search is unavailable right now (offline?)',

  // Map layer & legend
  'map.layer': 'Map layer',
  'map.best': 'Best',
  'legend.best': 'Best carrier',
  'legend.ooklaOnly': 'Speed tests, no tower data',

  // Dot meter
  'meter.aria': '{score} of 5',

  // Compare card (Signal tab)
  'cell.idleTitle': 'No pin yet',
  'cell.idleHint': 'Tap the map, search a place, or use GPS to compare carriers at that spot.',
  'cell.areaLabel': 'H3 · res 8',
  'cell.loading': 'Reading cell…',
  'cell.noData': 'NO DATA',
  'cell.noDataMock': 'This mock only covers Bangkok, Chiang Mai, Khon Kaen, Phuket, Hat Yai and Pai.',
  'cell.noDataHint': 'No known tower within 6 km and no speed tests here. That does not mean there is no signal: the open data is just missing.',
  'cell.areaAvg': 'Area avg · all carriers',
  'cell.areaAvgTests': 'Area avg · all carriers · {count} tests',
  'cell.areaTooFew': 'Area speed · too few speed tests here',
  'cell.speedOnlyHint': 'People run speed tests here, but no tower of any carrier is in the open data yet.',
  'cell.towers': '{count} twr',
  'cell.noTowerData': 'No tower data',
  'cell.verdictOne': '{carrier} is strongest here ({score}/5)',
  'cell.verdictTie': '{carriers} are about equal ({score}/5)',
  'cell.verdictAllTie': 'All carriers are about equal ({score}/5)',
  'cell.and': 'and',
  'cell.downloadLabel': 'Download',
  'cell.latencyLabel': 'Latency',
  'cell.h3Foot': 'Cell {id}',
  'cell.rowAria': '{carrier} score {score} of 5, nearest tower {dist}, {towers}{fiveG}',
  'cell.rowAriaNoTower': '{carrier}, no tower data',
  'cell.rowAria5g': ', 5G',
  'cell.rowAriaTowers': '{count} towers',
  'cell.distMeterFull': '{value} m',
  'cell.distKmFull': '{value} km',
  'cell.tooltipNoTower': 'No tower data',

  // Onboarding
  'onb.dialogAria': 'Find a package',
  'onb.landingTitle': 'Find the best mobile plan where you actually use it',
  'onb.landingDesc': 'Compare signal and plans from AIS · True · dtac · NT where you actually use them. Free, no sign-up.',
  'onb.previewLabel': 'Just 3 questions',
  'onb.previewQ1': 'Usage',
  'onb.previewQ2': 'Budget',
  'onb.previewQ3': 'Where',
  'onb.carriersLabel': 'All 4 carriers',
  'onb.landingMeta': 'Free · location stays on your device',
  'onb.start': 'Get started',
  'onb.viewMap': 'View signal map',
  'onb.stepAria': 'Step {step} of {total}',
  'onb.edit': 'Edit',
  'onb.skipToMap': 'Skip → map',
  'onb.s1Title': 'What do you use mobile data for, and for how long?',
  'onb.s1Note': 'Pick as many as apply · count only time off Wi-Fi',
  'onb.hoursAria': '{name} hours a day',
  'onb.estimate': 'Estimate',
  'onb.pickOne': 'Pick at least 1 option',
  'onb.vsAvg': 'You ≈ {gb} GB · Thai avg ~{avg} GB/mo',
  'onb.vsAvgUnlimited': 'You: Unlimited · Thai avg ~{avg} GB/mo',
  'onb.meterAria': 'Data usage level {level} of {max}',
  'onb.avgNote': 'Average in Thailand: ~{gb} GB/month (Ericsson, AIS 2025)',
  'onb.s2Title': 'What is your monthly budget?',
  'onb.budgetLabel': 'Budget / month · incl. VAT',
  'onb.budgetAria': 'Budget per month in baht',
  'onb.yearlyNote': 'Yearly SIMs are shown per month (annual price ÷ 12)',
  'onb.s3Title': 'Where will you use it?',
  'onb.s3Desc': 'Signal varies block by block. Pick a real spot like home or work.',
  'onb.locating': 'Finding location…',
  'onb.optGps': 'Use my location',
  'onb.optGpsSub': 'Uses device GPS',
  'onb.optSearch': 'Search a place',
  'onb.optSearchSub': 'Type an area or street',
  'onb.optMap': 'Tap the map',
  'onb.optMapSub': 'Drop a pin directly',
  'onb.gpsError': 'Could not get your location. Try searching or tapping the map.',
  'onb.privacyNote': 'Coordinates are never sent or stored. The app only loads map tiles and signal data for the surrounding area.',

  // Plan kinds
  'kind.postpaid': 'Postpaid',
  'kind.prepaid': 'Prepaid',
  'kind.yearly': 'Yearly SIM',

  // Package panel
  'pkg.notSelected': 'None selected',
  'pkg.budgetChip': 'Budget ≤ {budget} THB/mo',
  'pkg.loading': 'Reading local signal data…',
  'pkg.pickPrompt': 'Drop a pin, search a place, or use GPS to rank plans by signal at that spot.',
  'pkg.tabBest': 'Top picks',
  'pkg.tabsAria': 'Plan types',
  'pkg.foundCount': 'Found {count} matching plans',
  'pkg.foundNone': 'No matching plans',
  'pkg.poorOnly': 'All plans in budget are on carriers with weak local signal (or sparse tower data). Still pick one if you know it works there.',
  'pkg.poorAfter': 'Next are plans on carriers with weak local signal (or sparse tower data). Still pick one if you know it works there.',
  'pkg.bestNote': '#1 of each plan type · tap a tab above to see all plans of that type',
  'pkg.showTop': 'Show top {count}',
  'pkg.showAll': 'Show all ({count})',
  'pkg.mockNote': 'Mock packages · invented, not real offers',
  'pkg.sourceNote': 'Prices from carrier sites {updated} · verify terms before signing up',
  'pkg.scoreNote': 'Score = signal 45% · price 40% · data/speed headroom 15% · True and dtac share a network, so both use the better estimate.',

  // Package specs & terms
  'pkg.unlimited': 'Unlimited',
  'pkg.thenStop': ' then stops',
  'pkg.thenSpeed': ' then {speed}',
  'pkg.fullSpeed': '{gb} GB full speed{after}',
  'pkg.speedFull': 'Full speed',
  'pkg.speedMax': 'Up to {speed}',
  'pkg.throttleWarn': 'Very slow after quota — no video or video calls',
  'pkg.afterPromo': 'Then {price} THB{date}',
  'pkg.oneOffYear': '{price} THB/year upfront',
  'pkg.yearlySummary': '{monthly} THB/mo · {total} THB/yr upfront',
  'pkg.contract': '{months}-mo contract',
  'pkg.upfront': '{price} THB upfront',
  'pkg.termsTitle': 'Terms',
  'pkg.noExtraTerms': 'No extra contract or upfront fees listed',

  // Area notes in package panel
  'pkg.areaNoSignal': 'No tower data within 30 km{nearest}, so plans are ranked on needs and price only. Ask locals or test a SIM before a long contract.',
  'pkg.areaNearest': ' (nearest ~{km} km)',
  'pkg.areaRegional': 'Tower data for some carriers here is over 30 km away, so those get a low signal score. Test a SIM before a long contract.',
  'pkg.areaNearby': 'No tower data at this exact spot — using nearby cells (within ~{km} km)',
  'pkg.areaMissing': ' · No tower data: {carriers}',

  // Package row
  'pkg.rowNoTower': '{carrier} · No nearby tower data',
  'pkg.rowSignal': '{carrier} signal {score}/5{dist}',
  'pkg.rowDist': ' (from ~{km} km away)',
  'pkg.usesNetwork': 'Uses {carrier} network',
  'pkg.underBudget': '{amount} THB under budget',
  'pkg.overBudget': '{amount} THB over budget',
  'pkg.exactBudget': 'Exact budget',
  'pkg.weakWarn': 'Signal may be weak here · test on site',
  'pkg.carrierSite': 'Carrier site',
  'pkg.checkedAt': 'Carrier site · checked {date}',
  'pkg.checkedShort': 'Checked {date}',
  'pkg.perMonth': 'THB/mo',
  'pkg.exVat': 'ex-VAT {price} THB',
  'pkg.exVatYear': 'ex-VAT {price} THB/yr',
  'pkg.plusVat': '+VAT {price}',
  'pkg.pts': '{pts} pts',
  'pkg.scoreInfoAria': 'How the score is calculated for {name}',
  'pkg.expandMore': 'Details',
  'pkg.expandLess': 'Hide details',
  'pkg.whyRank': 'Why this rank',
  'pkg.scoreSignal': 'Local signal',
  'pkg.scorePrice': 'Price value',
  'pkg.scoreHeadroom': 'Data & speed headroom',
  'pkg.networkShared': 'True and dtac share a network, so both use the stronger estimate.',
  'pkg.signalNoData': 'No tower data',

  // StrongAlt & NoMatch
  'pkg.strongAlt': '{net} has the strongest signal here ({score}/5), but no{kind} {net} plan meets your needs within {budget} THB. The cheapest that fits:',
  'pkg.noPlans': 'No plans of this type in our data yet.',
  'pkg.noMatchBudget': 'No plan of this type meets your needs within {budget} THB. Adding {extra} THB unlocks:',
  'pkg.noMatchNeeds': 'No plan in this budget gives enough data or speed. The closest option:',
}

const DICTS: Record<Lang, Record<DictKey, string>> = { th, en }

function formatMessage(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`))
}

function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'th' || saved === 'en') return saved
  } catch {
    // storage unavailable
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('th') ? 'th' : 'en'
  }
  return 'th'
}

interface LangContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: DictKey, vars?: Vars) => string
}

const LangContext = createContext<LangContextValue | null>(null)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // private mode / storage full
    }
  }, [])

  const t = useCallback((key: DictKey, vars?: Vars) => formatMessage(DICTS[lang][key], vars), [lang])

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useT() {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useT must be used inside LangProvider')
  return ctx
}

export function LangToggle() {
  const { lang, setLang, t } = useT()
  return (
    <button
      type="button"
      className="chip lang-toggle"
      aria-label={t('lang.switch')}
      onClick={() => setLang(lang === 'th' ? 'en' : 'th')}
    >
      <span className={lang === 'th' ? 'lang-active' : 'lang-inactive'}>TH</span>
      <span className="lang-sep">/</span>
      <span className={lang === 'en' ? 'lang-active' : 'lang-inactive'}>EN</span>
    </button>
  )
}
