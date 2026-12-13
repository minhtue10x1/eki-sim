export type RouteStation = {
  id: string
  code: string
  ja: string
  en: string
  km: number // cumulative distance in meters
  platformLen: number
  accentHex: string
  accentNum: number
  hasGates: boolean
  isMajor: boolean
  doorSide: 'left' | 'right'
}

export const ROUTE_STATIONS: readonly RouteStation[] = [
  {
    id: 'tsurumi',
    code: 'JK15',
    ja: '鶴見',
    en: 'Tsurumi',
    km: 0,
    platformLen: 150,
    accentHex: '#00a9e0',
    accentNum: 0x00a9e0,
    hasGates: true,
    isMajor: false,
    doorSide: 'right',
  },
  {
    id: 'kawasaki',
    code: 'JT04',
    ja: '川崎',
    en: 'Kawasaki',
    km: 1150,
    platformLen: 180,
    accentHex: '#f68b1e',
    accentNum: 0xf68b1e,
    hasGates: false,
    isMajor: true,
    doorSide: 'right',
  },
  {
    id: 'kamata',
    code: 'JK17',
    ja: '蒲田',
    en: 'Kamata',
    km: 2350,
    platformLen: 150,
    accentHex: '#00a9e0',
    accentNum: 0x00a9e0,
    hasGates: true,
    isMajor: false,
    doorSide: 'right',
  },
  {
    id: 'oimachi',
    code: 'JK19',
    ja: '大井町',
    en: 'Ōimachi',
    km: 3500,
    platformLen: 150,
    accentHex: '#00a9e0',
    accentNum: 0x00a9e0,
    hasGates: true,
    isMajor: false,
    doorSide: 'right',
  },
  {
    id: 'shinagawa',
    code: 'JT03',
    ja: '品川',
    en: 'Shinagawa',
    km: 4650,
    platformLen: 190,
    accentHex: '#f68b1e',
    accentNum: 0xf68b1e,
    hasGates: false,
    isMajor: true,
    doorSide: 'right',
  },
  {
    id: 'shimbashi',
    code: 'JT02',
    ja: '新橋',
    en: 'Shimbashi',
    km: 5850,
    platformLen: 160,
    accentHex: '#f68b1e',
    accentNum: 0xf68b1e,
    hasGates: true,
    isMajor: false,
    doorSide: 'right',
  },
  {
    id: 'tokyo',
    code: 'JT01',
    ja: '東京',
    en: 'Tōkyō',
    km: 6950,
    platformLen: 200,
    accentHex: '#f68b1e',
    accentNum: 0xf68b1e,
    hasGates: true,
    isMajor: true,
    doorSide: 'right',
  },
]

export const ROUTE_TOTAL_M = ROUTE_STATIONS[ROUTE_STATIONS.length - 1].km

// Tama River steel truss bridge sits right between Kawasaki (1150m) and Kamata (2350m)
export const TAMA_BRIDGE_START = 1480
export const TAMA_BRIDGE_END = 1860

// Smooth horizontal curvature & subtle elevation profile along the corridor.
// Stations remain straight & level so platforms align cleanly with the train.
export function trackCenterX(s: number): number {
  return (
    Math.sin(s * 0.0011) * 28 +
    Math.sin(s * 0.0029 + 1.1) * 11
  )
}

export function trackSlopeX(s: number): number {
  return (
    Math.cos(s * 0.0011) * 28 * 0.0011 +
    Math.cos(s * 0.0029 + 1.1) * 11 * 0.0029
  )
}

export function trackElevation(s: number): number {
  // Slight climb onto Tama River Bridge (1480..1860) and Tokyo elevated viaduct (5000+)
  const bridgeBump =
    Math.exp(-Math.pow((s - 1670) / 260, 2)) * 3.8
  const tokyoViaduct =
    1 / (1 + Math.exp(-(s - 5050) / 140)) * 3.2
  return bridgeBump + tokyoViaduct
}

export function trackGradePermille(s: number): number {
  const ds = 10
  return ((trackElevation(s + ds) - trackElevation(s - ds)) / (2 * ds)) * 1000
}

export function speedLimitAt(s: number, nextStationM: number): number {
  const distToStop = nextStationM - s
  if (distToStop < 60) return 45
  if (distToStop < 180) return 65
  if (s > TAMA_BRIDGE_START - 60 && s < TAMA_BRIDGE_END + 60) return 85
  if (s > 4450 && s < 4850) return 75 // Shinagawa yard approach
  if (s > 6600) return 60 // Tokyo terminal approach
  return 95
}
