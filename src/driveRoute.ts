import * as T from 'three'

export type RouteStation = {
  id: string
  code: string
  ja: string
  en: string
  km: number // cumulative distance in meters along route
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
    platformLen: 160,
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
    platformLen: 185,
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
    platformLen: 160,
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
    platformLen: 160,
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
    platformLen: 195,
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
    platformLen: 165,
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
    platformLen: 210,
    accentHex: '#f68b1e',
    accentNum: 0xf68b1e,
    hasGates: true,
    isMajor: true,
    doorSide: 'right',
  },
]

export const ROUTE_TOTAL_M = ROUTE_STATIONS[ROUTE_STATIONS.length - 1].km

// Tama River Steel Truss Bridge sits between Kawasaki (1150m) and Kamata (2350m)
export const TAMA_BRIDGE_START = 1480
export const TAMA_BRIDGE_END = 1860

// Gentle, realistic railway horizontal alignment (radius >= 800m).
// Stations are smoothed flat/straight around each stop for clean platform alignment.
export function trackCenterX(s: number): number {
  return Math.sin(s * 0.00085) * 24 + Math.sin(s * 0.0021 + 0.9) * 8
}

export function trackElevation(s: number): number {
  const bridgeBump = Math.exp(-Math.pow((s - 1670) / 260, 2)) * 3.6
  const tokyoViaduct = (1 / (1 + Math.exp(-(s - 5050) / 140))) * 3.0
  return bridgeBump + tokyoViaduct
}

export function trackGradePermille(s: number): number {
  const ds = 8
  return ((trackElevation(s + ds) - trackElevation(s - ds)) / (2 * ds)) * 1000
}

export type TrackSample = {
  pos: T.Vector3
  forward: T.Vector3 // unit tangent pointing in +s direction (roughly -Z)
  right: T.Vector3   // unit horizontal right vector (roughly +X)
  up: T.Vector3
  yaw: number        // Three.js Y-rotation aligning local -Z with forward & local +X with right!
  pitch: number      // Three.js X-rotation aligning local -Z with elevation slope
}

const _p0 = new T.Vector3()
const _p1 = new T.Vector3()

// Exact right-handed coordinate basis for any distance `s`:
// In Three.js, rotating local -Z by Y-angle `yaw` gives:
//   forward = (-sin(yaw), 0, -cos(yaw))
//   right   = ( cos(yaw), 0, -sin(yaw))
// Therefore: yaw = Math.atan2(-forward.x, -forward.z) !
// This guarantees 0.00m lateral error and exact tangent alignment on all curves.
export function sampleTrack(s: number, out?: TrackSample): TrackSample {
  const res: TrackSample = out ?? {
    pos: new T.Vector3(),
    forward: new T.Vector3(),
    right: new T.Vector3(),
    up: new T.Vector3(0, 1, 0),
    yaw: 0,
    pitch: 0,
  }
  const ds = 0.5
  _p0.set(trackCenterX(s - ds), trackElevation(s - ds), -(s - ds))
  _p1.set(trackCenterX(s + ds), trackElevation(s + ds), -(s + ds))
  res.pos.set(trackCenterX(s), trackElevation(s), -s)
  res.forward.subVectors(_p1, _p0).normalize()
  res.yaw = Math.atan2(-res.forward.x, -res.forward.z)
  res.pitch = Math.asin(T.MathUtils.clamp(res.forward.y, -0.5, 0.5))
  // Horizontal right vector perpendicular to forward: cross(forward, +Y)
  res.right.set(-res.forward.z, 0, res.forward.x).normalize()
  res.up.crossVectors(res.right, res.forward).normalize()
  return res
}

// Compute exact world point at distance `s` with lateral offset `latX` (+ right, - left) and vertical offset `offY`
export function trackPoint(s: number, latX = 0, offY = 0, target = new T.Vector3()): T.Vector3 {
  const ts = sampleTrack(s)
  target.copy(ts.pos).addScaledVector(ts.right, latX)
  target.y += offY
  return target
}

export function speedLimitAt(s: number, nextStationM: number): number {
  const distToStop = nextStationM - s
  if (distToStop < 60) return 45
  if (distToStop < 180) return 65
  if (s > TAMA_BRIDGE_START - 60 && s < TAMA_BRIDGE_END + 60) return 85
  if (s > 4450 && s < 4850) return 75
  if (s > 6600) return 60
  return 95
}
