export type StationId = 'tsurumi' | 'kawasaki'

export type StationMeta = {
  id: StationId
  codePrefix: string
  codeNumber: string
  accentHex: string
  accentNum: number
  secondaryHex: string
  ja: string
  jaSpaced: string
  kana: string
  en: string
  zh: string
  ko: string
  cityJa: string
  cityEn: string
  lineJa: string
  lineEn: string
  prevCode: string
  prevKana: string
  prevEn: string
  nextCode: string
  nextKana: string
  nextEn: string
  hasPlatformGates: boolean
  platforms: {
    south: {
      num: string
      destJa: string
      destEn: string
      ledHeader: string
      trains: [
        { typeJa: string; typeColor: string; time: string; dest: string; cars: string },
        { typeJa: string; typeColor: string; time: string; dest: string; cars: string },
      ]
    }
    north: {
      num: string
      destJa: string
      destEn: string
      ledHeader: string
      trains: [
        { typeJa: string; typeColor: string; time: string; dest: string; cars: string },
        { typeJa: string; typeColor: string; time: string; dest: string; cars: string },
      ]
    }
  }
  exit: {
    gatesJa: string
    gatesEn: string
    transferCode: string
    transferColor: string
    transferText: string
  }
  pillarLabel: string
  clockCity: string
}

export const STATIONS: Record<StationId, StationMeta> = {
  tsurumi: {
    id: 'tsurumi',
    codePrefix: 'JK',
    codeNumber: '15',
    accentHex: '#00a9e0',
    accentNum: 0x00a9e0,
    secondaryHex: '#008ec8',
    ja: '鶴見',
    jaSpaced: '鶴　見',
    kana: 'つるみ',
    en: 'Tsurumi',
    zh: '鹤见',
    ko: '쓰루미',
    cityJa: '横浜・鶴見',
    cityEn: 'YOKOHAMA · TSURUMI',
    lineJa: '京浜東北線',
    lineEn: 'Keihin-Tōhoku Line',
    prevCode: '14',
    prevKana: 'しんこやす',
    prevEn: 'Shin-Koyasu',
    nextCode: '16',
    nextKana: 'かわさき',
    nextEn: 'Kawasaki',
    hasPlatformGates: true,
    platforms: {
      south: {
        num: '1',
        destJa: '横浜・関内・磯子・大船 方面',
        destEn: 'for Yokohama, Kannai, Isogo & Ōfuna',
        ledHeader: '１   京浜東北線   横浜・磯子・大船方面',
        trains: [
          { typeJa: '各駅停車', typeColor: '#008ec8', time: '17:26', dest: '大　船', cars: '10 両' },
          { typeJa: '快 速', typeColor: '#e04826', time: '17:31', dest: '磯　子', cars: '10 両' },
        ],
      },
      north: {
        num: '2',
        destJa: '川崎・品川・東京・大宮 方面',
        destEn: 'for Kawasaki, Shinagawa, Tōkyō & Ōmiya',
        ledHeader: '２   京浜東北線   川崎・東京・大宮方面',
        trains: [
          { typeJa: '各駅停車', typeColor: '#008ec8', time: '17:25', dest: '大　宮', cars: '10 両' },
          { typeJa: '快 速', typeColor: '#e04826', time: '17:30', dest: '南浦和', cars: '10 両' },
        ],
      },
    },
    exit: {
      gatesJa: '東口 ・ 西口',
      gatesEn: 'East / West',
      transferCode: 'JI',
      transferColor: '#ffd400',
      transferText: '鶴見線のりかえ',
    },
    pillarLabel: '鶴  見',
    clockCity: 'YOKOHAMA',
  },
  kawasaki: {
    id: 'kawasaki',
    codePrefix: 'JT',
    codeNumber: '04',
    accentHex: '#f68b1e',
    accentNum: 0xf68b1e,
    secondaryHex: '#008c45',
    ja: '川崎',
    jaSpaced: '川　崎',
    kana: 'かわさき',
    en: 'Kawasaki',
    zh: '川崎',
    ko: '가와사키',
    cityJa: '川崎・東海道線',
    cityEn: 'KAWASAKI · TŌKAIDŌ LINE',
    lineJa: '東海道線',
    lineEn: 'Tōkaidō Line',
    prevCode: '05',
    prevKana: 'よこはま',
    prevEn: 'Yokohama',
    nextCode: '03',
    nextKana: 'しながわ',
    nextEn: 'Shinagawa',
    hasPlatformGates: false,
    platforms: {
      south: {
        num: '2',
        destJa: '横浜・大船・小田原・熱海 方面',
        destEn: 'for Yokohama, Ōfuna, Odawara & Atami',
        ledHeader: '２   東海道線   横浜・小田原・熱海方面',
        trains: [
          { typeJa: '普 通', typeColor: '#008c45', time: '17:26', dest: '熱　海', cars: '15 両' },
          { typeJa: '快速ｱｸﾃｨ', typeColor: '#e87817', time: '17:33', dest: '小田原', cars: '15 両' },
        ],
      },
      north: {
        num: '1',
        destJa: '品川・東京・上野・宇都宮 方面',
        destEn: 'for Shinagawa, Tōkyō, Ueno & Utsunomiya',
        ledHeader: '１   上野東京ライン   東京・上野・高崎方面',
        trains: [
          { typeJa: '普 通', typeColor: '#008c45', time: '17:24', dest: '籠　原', cars: '15 両' },
          { typeJa: '快 速', typeColor: '#e87817', time: '17:29', dest: '宇都宮', cars: '15 両' },
        ],
      },
    },
    exit: {
      gatesJa: '中央南口 ・ 北口',
      gatesEn: 'Central South / North',
      transferCode: 'JN',
      transferColor: '#ffd400',
      transferText: '南武線・京浜東北線',
    },
    pillarLabel: '川  崎',
    clockCity: 'KAWASAKI',
  },
}

let activeId: StationId = 'tsurumi'

export function setStation(id: StationId) {
  activeId = id
}

export function getStation(): StationMeta {
  return STATIONS[activeId]
}

export function isKawasaki() {
  return activeId === 'kawasaki'
}
