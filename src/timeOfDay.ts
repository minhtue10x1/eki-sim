import * as T from 'three'
import { renderGroup, uniform } from 'three/tsl'

export type TimeMode = 'morning' | 'day' | 'sunset' | 'night'

export const TIME_MODES: readonly TimeMode[] = ['morning', 'day', 'sunset', 'night']

export type TimePreset = {
  id: TimeMode
  clock: string
  ja: string
  en: string
  sunColor: [number, number, number]
  indirectTint: [number, number, number]
  lampGlow: number
  emissiveGain: number
  fogColor: [number, number, number]
  fogDensity: number
  envIntensity: number
  exposure: number
  shaftStrength: number
  bloomGain: number
  skyWeights: [number, number, number, number]
}

export const PRESETS: Record<TimeMode, TimePreset> = {
  morning: {
    id: 'morning',
    clock: '07:42',
    ja: '朝',
    en: 'Morning',
    sunColor: [14.2, 12.6, 10.6],
    indirectTint: [0.92, 1.0, 1.14],
    lampGlow: 0.14,
    emissiveGain: 0.78,
    fogColor: [0.58, 0.67, 0.78],
    fogDensity: 0.0062,
    envIntensity: 0.86,
    exposure: 1.04,
    shaftStrength: 0.55,
    bloomGain: 0.085,
    skyWeights: [1, 0, 0, 0],
  },
  day: {
    id: 'day',
    clock: '13:15',
    ja: '昼',
    en: 'Day',
    sunColor: [14.8, 14.3, 13.4],
    indirectTint: [0.96, 1.04, 1.18],
    lampGlow: 0.03,
    emissiveGain: 0.62,
    fogColor: [0.48, 0.66, 0.86],
    fogDensity: 0.0056,
    envIntensity: 0.92,
    exposure: 1.0,
    shaftStrength: 0.3,
    bloomGain: 0.072,
    skyWeights: [0, 1, 0, 0],
  },
  sunset: {
    id: 'sunset',
    clock: '17:24',
    ja: '夕',
    en: 'Sunset',
    sunColor: [15.8, 9.18, 4.77],
    indirectTint: [1.0, 1.0, 1.0],
    lampGlow: 0.35,
    emissiveGain: 1.05,
    fogColor: [0.65, 0.556, 0.46],
    fogDensity: 0.0076,
    envIntensity: 0.88,
    exposure: 1.08,
    shaftStrength: 1.0,
    bloomGain: 0.105,
    skyWeights: [0, 0, 1, 0],
  },
  night: {
    id: 'night',
    clock: '20:48',
    ja: '夜',
    en: 'Night',
    sunColor: [0.48, 0.74, 1.35],
    indirectTint: [0.11, 0.17, 0.28],
    lampGlow: 1.35,
    emissiveGain: 1.65,
    fogColor: [0.032, 0.052, 0.088],
    fogDensity: 0.0096,
    envIntensity: 0.24,
    exposure: 1.24,
    shaftStrength: 0.05,
    bloomGain: 0.175,
    skyWeights: [0, 0, 0, 1],
  },
}

const initial = PRESETS.sunset
const tmpV3 = new T.Vector3()
const tmpV4 = new T.Vector4()
const tmpCol = new T.Color()

export const timeOfDay = {
  mode: 'sunset' as TimeMode,
  listeners: new Set<(mode: TimeMode) => void>(),

  // Render-group uniforms shared across all static station meshes, sky, and optics
  indirectTint: uniform(new T.Vector3(...initial.indirectTint)).setGroup(renderGroup),
  lampGlow: uniform(initial.lampGlow).setGroup(renderGroup),
  emissiveGain: uniform(initial.emissiveGain).setGroup(renderGroup),
  skyWeights: uniform(new T.Vector4(...initial.skyWeights)).setGroup(renderGroup),

  // Live interpolated CPU-side state for directional light, fog, exposure, bloom
  sunColor: new T.Color(...initial.sunColor),
  fogColor: new T.Color(...initial.fogColor),
  fogDensity: initial.fogDensity,
  envIntensity: initial.envIntensity,
  exposure: initial.exposure,
  shaftStrength: initial.shaftStrength,
  bloomGain: initial.bloomGain,

  set(mode: TimeMode, instant = false) {
    this.mode = mode
    if (instant) {
      const p = PRESETS[mode]
      this.indirectTint.value.set(...p.indirectTint)
      this.lampGlow.value = p.lampGlow
      this.emissiveGain.value = p.emissiveGain
      this.skyWeights.value.set(...p.skyWeights)
      this.sunColor.setRGB(...p.sunColor)
      this.fogColor.setRGB(...p.fogColor)
      this.fogDensity = p.fogDensity
      this.envIntensity = p.envIntensity
      this.exposure = p.exposure
      this.shaftStrength = p.shaftStrength
      this.bloomGain = p.bloomGain
    }
    for (const fn of this.listeners) fn(mode)
  },

  cycle() {
    const idx = TIME_MODES.indexOf(this.mode)
    this.set(TIME_MODES[(idx + 1) % TIME_MODES.length])
  },

  onChange(fn: (mode: TimeMode) => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  },

  advance(dt: number) {
    const p = PRESETS[this.mode]
    const k = 1 - Math.exp(-dt * 3.8)
    this.indirectTint.value.lerp(tmpV3.set(...p.indirectTint), k)
    this.lampGlow.value = T.MathUtils.lerp(this.lampGlow.value, p.lampGlow, k)
    this.emissiveGain.value = T.MathUtils.lerp(this.emissiveGain.value, p.emissiveGain, k)
    this.skyWeights.value.lerp(tmpV4.set(...p.skyWeights), k)
    this.sunColor.lerp(tmpCol.setRGB(...p.sunColor), k)
    this.fogColor.lerp(tmpCol.setRGB(...p.fogColor), k)
    this.fogDensity = T.MathUtils.lerp(this.fogDensity, p.fogDensity, k)
    this.envIntensity = T.MathUtils.lerp(this.envIntensity, p.envIntensity, k)
    this.exposure = T.MathUtils.lerp(this.exposure, p.exposure, k)
    this.shaftStrength = T.MathUtils.lerp(this.shaftStrength, p.shaftStrength, k)
    this.bloomGain = T.MathUtils.lerp(this.bloomGain, p.bloomGain, k)
  },
}
