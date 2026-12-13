import { Vector4 } from 'three'
import { renderGroup, uniform } from 'three/tsl'
import { trainSpeed } from './daylight'

// Simplified 2026-only transit clock: trains run continuously without triggering
// the 2126 time-crossing eclipse.
export const reveal = 2.05
export const collapse = 12.25
export const duration = 14.65

export const transit = {
  running: false,
  triggered: false,
  railSeconds: 0,
  seconds: -1,
  impactZ: 0,
  future: false,
  manual: false,
  age: uniform(0),
  field: uniform(new Vector4(-1, 0, 0, 0)).setGroup(renderGroup),
  velocity: uniform(trainSpeed),
  travel() { /* 2026-only mode */ },
  restart() {
    this.railSeconds = 0
    this.running = true
  },
  advance(dt: number, _z: number) {
    if (this.running) this.railSeconds += dt
    this.velocity.value = this.running ? trainSpeed : 0
  },
}

export function tremor(_t: number, _hit: number) {
  return 0
}
