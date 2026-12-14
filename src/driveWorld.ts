import * as T from 'three'
import {
  ROUTE_STATIONS,
  ROUTE_TOTAL_M,
  TAMA_BRIDGE_END,
  TAMA_BRIDGE_START,
  sampleTrack,
  trackPoint,
  type RouteStation,
} from './driveRoute'
import {
  createBuildingFacadeTextures,
  createLedBoardMat,
  createShopSignTexture,
  createStationSignMat,
  createStopMarkerMat,
} from './driveTextures'
import { surface } from './surface'

// Smooth continuous extruded ribbon along the 3D rail spline [sStart..sEnd].
// Winding order (a, b, c, b, d, c) ensures cross(+right, -Z) = +Y upward normals!
function buildTrackRibbon(
  sStart: number,
  sEnd: number,
  step: number,
  profile: readonly [number, number][],
  uScale: number,
  vScale: number,
  material: T.Material
): T.Mesh {
  const rows = Math.ceil((sEnd - sStart) / step) + 1
  const cols = profile.length
  const positions = new Float32Array(rows * cols * 3)
  const uvs = new Float32Array(rows * cols * 2)
  const indices: number[] = []

  const profU = [0]
  for (let j = 1; j < cols; j++) {
    const dx = profile[j][0] - profile[j - 1][0]
    const dy = profile[j][1] - profile[j - 1][1]
    profU.push(profU[j - 1] + Math.hypot(dx, dy))
  }

  const ts = sampleTrack(0)
  const p = new T.Vector3()
  for (let i = 0; i < rows; i++) {
    const s = Math.min(sEnd, sStart + i * step)
    sampleTrack(s, ts)
    for (let j = 0; j < cols; j++) {
      const [lx, ly] = profile[j]
      p.copy(ts.pos).addScaledVector(ts.right, lx)
      p.y += ly
      const idx = i * cols + j
      positions[idx * 3] = p.x
      positions[idx * 3 + 1] = p.y
      positions[idx * 3 + 2] = p.z
      uvs[idx * 2] = profU[j] / uScale
      uvs[idx * 2 + 1] = s / vScale
    }
    if (i < rows - 1) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j
        const b = a + 1
        const c = (i + 1) * cols + j
        const d = c + 1
        // Upward (+Y) outward-facing winding!
        indices.push(a, b, c, b, d, c)
      }
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, material)
  mesh.receiveShadow = true
  return mesh
}

// Detailed Open-Truss Steel Catenary Portal (matching src/rails.ts: concrete poles,
// twin angle-iron chords, diagonal Warren lattice struts, knee braces & ceramic insulators!)
function createTrussPortalTemplate(): T.Group {
  const g = new T.Group()
  const poleMat = new T.MeshStandardMaterial({ color: 0x8a867d, roughness: 0.84, metalness: 0.06 })
  const steelMat = new T.MeshStandardMaterial({ color: 0x5c5b55, roughness: 0.62, metalness: 0.52 })
  const alloyMat = new T.MeshStandardMaterial({ color: 0x898c86, roughness: 0.44, metalness: 0.68 })
  const insulMat = new T.MeshStandardMaterial({ color: 0xd8d5c5, roughness: 0.25, metalness: 0.08 })

  const poleGeo = new T.CylinderGeometry(0.145, 0.185, 7.8, 10)
  const collarGeo = new T.CylinderGeometry(0.18, 0.18, 0.08, 10)
  const baseGeo = new T.BoxGeometry(0.46, 0.65, 0.48)

  for (const px of [-7.6, 3.2]) {
    const pole = new T.Mesh(poleGeo, poleMat)
    pole.position.set(px, 3.55, 0)
    pole.castShadow = true
    g.add(pole)

    const base = new T.Mesh(baseGeo, poleMat)
    base.position.set(px, -0.25, 0)
    g.add(base)

    for (const cy of [4.8, 6.2, 6.95]) {
      const col = new T.Mesh(collarGeo, alloyMat)
      col.position.set(px, cy, 0)
      g.add(col)
    }

    // Diagonal knee brace from pole up to truss chord
    const side = px < 0 ? 1 : -1
    const brace = new T.Mesh(new T.BoxGeometry(0.09, 1.85, 0.09), steelMat)
    brace.position.set(px + side * 0.62, 5.72, 0)
    brace.rotation.z = side * 0.72
    g.add(brace)
  }

  // Twin horizontal truss chords spanning -7.6 .. +3.2 (width = 10.8m, center = -2.2m)
  for (const ty of [6.32, 6.88]) {
    const chord = new T.Mesh(new T.BoxGeometry(11.1, 0.1, 0.26), steelMat)
    chord.position.set(-2.2, ty, 0)
    chord.castShadow = true
    g.add(chord)
  }

  // 18 Diagonal Warren lattice struts inside the overhead truss
  const diagGeo = new T.BoxGeometry(0.055, 0.78, 0.18)
  for (let i = 0; i < 18; i++) {
    const x = -7.3 + i * 0.6
    const strut = new T.Mesh(diagGeo, alloyMat)
    strut.position.set(x, 6.6, 0)
    strut.rotation.z = i % 2 === 0 ? 0.76 : -0.76
    g.add(strut)
  }

  // Ceramic disc insulators & cantilever droppers above both tracks (x = 0 and x = -4.2)
  const insulGeo = new T.CylinderGeometry(0.075, 0.075, 0.42, 8)
  const dropperGeo = new T.CylinderGeometry(0.02, 0.02, 1.32, 6)
  for (const tx of [0, -4.2]) {
    const ins = new T.Mesh(insulGeo, insulMat)
    ins.position.set(tx, 6.08, 0)
    g.add(ins)
    const drop = new T.Mesh(dropperGeo, alloyMat)
    drop.position.set(tx, 5.65, 0)
    g.add(drop)
  }

  return g
}

function buildPhotorealStation(
  st: RouteStation,
  platformMat: T.MeshStandardMaterial,
  concreteMat: T.MeshStandardMaterial,
  roofMat: T.MeshStandardMaterial
): T.Group {
  const g = new T.Group()
  const ts = sampleTrack(st.km)
  g.position.copy(ts.pos)
  g.rotation.y = ts.yaw

  const len = st.platformLen
  const midZ = len * 0.42

  const darkMetal = new T.MeshStandardMaterial({ color: 0x262c32, roughness: 0.4, metalness: 0.68 })
  const silverMetal = new T.MeshStandardMaterial({ color: 0xc2c8cc, roughness: 0.28, metalness: 0.82 })
  const tactileMat = new T.MeshStandardMaterial({ color: 0xebb628, roughness: 0.56 })
  const accentMat = new T.MeshStandardMaterial({ color: st.accentNum, roughness: 0.36, metalness: 0.18 })
  const pillarMat = new T.MeshStandardMaterial({
    color: st.isMajor ? 0x2f363e : 0xd2d4ca,
    roughness: 0.48,
    metalness: st.isMajor ? 0.48 : 0.16,
  })
  const tealTrim = new T.MeshStandardMaterial({ color: st.isMajor ? 0x262d34 : 0x6c938f, roughness: 0.5, metalness: 0.24 })
  const lampMat = new T.MeshBasicMaterial({ color: 0xf0fcff })
  const gateGlassMat = new T.MeshStandardMaterial({
    color: 0xa6d4e2,
    roughness: 0.08,
    metalness: 0.28,
    transparent: true,
    opacity: 0.36,
  })
  const benchMat = new T.MeshStandardMaterial({ color: st.isMajor ? 0x24425c : 0xc47732, roughness: 0.52 })

  // Platform deck (scanned concrete_floor_worn_001 KTX2 PBR!)
  const deck = new T.Mesh(new T.BoxGeometry(7.6, 1.16, len), platformMat)
  deck.position.set(5.5, 0.44, midZ)
  deck.receiveShadow = true
  g.add(deck)

  const coping = new T.Mesh(new T.BoxGeometry(0.32, 1.16, len), concreteMat)
  coping.position.set(1.74, 0.44, midZ)
  g.add(coping)

  const tactile = new T.Mesh(new T.BoxGeometry(0.34, 0.025, len), tactileMat)
  tactile.position.set(2.38, 1.035, midZ)
  g.add(tactile)

  if (st.hasGates) {
    const lower = new T.Mesh(new T.BoxGeometry(0.16, 0.62, len - 4), silverMetal)
    lower.position.set(1.88, 1.34, midZ)
    g.add(lower)
    const upperGlass = new T.Mesh(new T.BoxGeometry(0.05, 0.52, len - 4), gateGlassMat)
    upperGlass.position.set(1.88, 1.9, midZ)
    g.add(upperGlass)
    const topRail = new T.Mesh(new T.BoxGeometry(0.18, 0.075, len - 4), darkMetal)
    topRail.position.set(1.88, 2.18, midZ)
    g.add(topRail)
    const stripe = new T.Mesh(new T.BoxGeometry(0.19, 0.11, len - 4), accentMat)
    stripe.position.set(1.88, 1.56, midZ)
    g.add(stripe)
  } else {
    const safety = new T.Mesh(new T.BoxGeometry(0.16, 0.028, len), accentMat)
    safety.position.set(1.92, 1.035, midZ)
    g.add(safety)
  }

  // Authentic V-sloped Japanese station canopy (matching src/canopy.ts!)
  for (const s of [-1, 1]) {
    const wing = new T.Mesh(new T.BoxGeometry(4.15, 0.14, len * 0.9), roofMat)
    wing.position.set(5.5 + s * 2.02, 5.02, midZ)
    wing.rotation.z = s * 0.055
    wing.castShadow = true
    g.add(wing)

    const fascia = new T.Mesh(new T.BoxGeometry(0.12, 0.36, len * 0.9), tealTrim)
    fascia.position.set(5.5 + s * 4.08, 4.98, midZ)
    g.add(fascia)
  }

  for (const lx of [2.85, 6.2]) {
    const tube = new T.Mesh(new T.BoxGeometry(0.22, 0.055, len * 0.86), lampMat)
    tube.position.set(lx, 4.78, midZ)
    g.add(tube)
  }

  // Steel H-columns with diagonal knee braces & benches
  const pillarGeo = new T.BoxGeometry(0.38, 3.92, 0.38)
  const collarGeo = new T.BoxGeometry(0.42, 0.22, 0.42)
  const braceGeo = new T.BoxGeometry(1.35, 0.1, 0.1)
  for (let z = -6; z <= len - 14; z += 12) {
    const p = new T.Mesh(pillarGeo, pillarMat)
    p.position.set(5.5, 2.98, z)
    p.castShadow = true
    g.add(p)
    const col = new T.Mesh(collarGeo, accentMat)
    col.position.set(5.5, 3.45, z)
    g.add(col)
    for (const s of [-1, 1]) {
      const br = new T.Mesh(braceGeo, pillarMat)
      br.position.set(5.5 + s * 0.68, 4.45, z)
      br.rotation.z = s * 0.44
      g.add(br)
    }
    if (z > 10 && z % 24 === 0) {
      const bench = new T.Mesh(new T.BoxGeometry(0.75, 0.46, 2.8), benchMat)
      bench.position.set(5.5, 1.26, z + 5)
      g.add(bench)
    }
  }

  if (st.isMajor) {
    const bridge = new T.Mesh(new T.BoxGeometry(24, 3.2, 9.5), concreteMat)
    bridge.position.set(-0.5, 6.8, midZ - 12)
    g.add(bridge)
    const bStripe = new T.Mesh(new T.BoxGeometry(24.1, 0.26, 9.6), accentMat)
    bStripe.position.set(-0.5, 5.45, midZ - 12)
    g.add(bStripe)
  }

  const signMat = createStationSignMat(st)
  const signGeo = new T.BoxGeometry(2.65, 0.84, 0.16)
  for (const sz of [14, 46, 82, 118]) {
    if (sz > len - 14) continue
    const frame = new T.Mesh(new T.BoxGeometry(2.74, 0.92, 0.14), darkMetal)
    frame.position.set(3.25, 3.85, sz)
    g.add(frame)
    const sMesh = new T.Mesh(signGeo, signMat)
    sMesh.position.set(3.25, 3.85, sz)
    g.add(sMesh)
  }

  // Illuminated LED departure boards & beverage vending machines on platform
  const ledMat = createLedBoardMat(st)
  const ledGeo = new T.BoxGeometry(2.3, 0.66, 0.16)
  for (const lz of [28, 68]) {
    if (lz > len - 18) continue
    const led = new T.Mesh(ledGeo, ledMat)
    led.position.set(3.25, 3.82, lz)
    g.add(led)
  }
  const vendBody = new T.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.35, metalness: 0.3 })
  const vendGlow = new T.MeshBasicMaterial({ color: 0xf4f9ff })
  for (const vz of [20, 62]) {
    if (vz > len - 20) continue
    const vm = new T.Mesh(new T.BoxGeometry(0.76, 1.85, 1.15), vendBody)
    vm.position.set(5.5, 1.94, vz)
    g.add(vm)
    const vf = new T.Mesh(new T.BoxGeometry(0.79, 0.85, 0.96), vendGlow)
    vf.position.set(5.5, 2.28, vz)
    g.add(vf)
  }

  const stopPost = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 2.8, 8), darkMetal)
  stopPost.position.set(1.88, 1.85, -0.4)
  g.add(stopPost)
  const stopBoard = new T.Mesh(new T.BoxGeometry(0.72, 1.02, 0.1), createStopMarkerMat(st.accentHex))
  stopBoard.position.set(1.88, 2.55, -0.4)
  g.add(stopBoard)

  const sigPost = new T.Mesh(new T.CylinderGeometry(0.06, 0.07, 4.4, 8), darkMetal)
  sigPost.position.set(2.15, 2.2, -16)
  g.add(sigPost)
  const sigHead = new T.Mesh(new T.BoxGeometry(0.46, 1.12, 0.34), darkMetal)
  sigHead.position.set(2.15, 3.85, -16)
  g.add(sigHead)
  const greenLamp = new T.Mesh(new T.SphereGeometry(0.11, 10, 10), new T.MeshBasicMaterial({ color: 0x2eff90 }))
  greenLamp.position.set(2.15, 3.55, -15.82)
  g.add(greenLamp)

  return g
}

export type DriveWorldRig = {
  bldgMaterials: T.MeshStandardMaterial[]
  update: (trainS: number, elapsed?: number) => void
}

export function buildDriveWorld(scene: T.Scene): DriveWorldRig {
  // Real scanned KTX2 PBR textures from public/
  const ballastMap = surface('ballast')
  const ballastNorm = surface('ballast-normal')
  ballastMap.wrapS = ballastMap.wrapT = T.RepeatWrapping
  ballastNorm.wrapS = ballastNorm.wrapT = T.RepeatWrapping

  const ballastMat = new T.MeshStandardMaterial({
    color: 0xc2bcb2,
    map: ballastMap,
    normalMap: ballastNorm,
    normalScale: new T.Vector2(1.3, 1.3),
    roughness: 0.92,
    metalness: 0.03,
  })

  const concreteMap = surface('concrete_floor_worn_001')
  const concreteNorm = surface('concrete_floor_worn_001-normal')
  concreteMap.wrapS = concreteMap.wrapT = T.RepeatWrapping
  concreteNorm.wrapS = concreteNorm.wrapT = T.RepeatWrapping

  const concreteMat = new T.MeshStandardMaterial({
    color: 0xc8c7bf,
    map: concreteMap,
    normalMap: concreteNorm,
    normalScale: new T.Vector2(0.85, 0.85),
    roughness: 0.86,
    metalness: 0.05,
  })

  const platformMat = new T.MeshStandardMaterial({
    color: 0xd8d6cc,
    map: concreteMap,
    normalMap: concreteNorm,
    normalScale: new T.Vector2(0.75, 0.75),
    roughness: 0.76,
    metalness: 0.06,
  })

  const roofMap = surface('corrugated_iron')
  const roofNorm = surface('corrugated_iron-normal')
  roofMap.wrapS = roofMap.wrapT = T.RepeatWrapping
  roofNorm.wrapS = roofNorm.wrapT = T.RepeatWrapping

  const roofMat = new T.MeshStandardMaterial({
    color: 0x8e938d,
    map: roofMap,
    normalMap: roofNorm,
    normalScale: new T.Vector2(0.85, 0.85),
    roughness: 0.62,
    metalness: 0.34,
  })

  const railHeadMat = new T.MeshStandardMaterial({ color: 0xd6dadc, roughness: 0.18, metalness: 0.92 })
  const railWebMat = new T.MeshStandardMaterial({ color: 0x62432e, roughness: 0.78, metalness: 0.35 })
  const wireMat = new T.MeshBasicMaterial({ color: 0x1b1e21 })

  const sMin = -120
  const sMax = ROUTE_TOTAL_M + 220

  // 1. Continuous Smooth Ballast Bed (UPWARD normals -> crisp sunlit KTX2 gravel!)
  scene.add(
    buildTrackRibbon(
      sMin,
      sMax,
      5,
      [
        [-7.6, -0.58],
        [-6.8, -0.04],
        [2.3, -0.04],
        [3.1, -0.58],
      ],
      3.0,
      3.0,
      ballastMat
    )
  )

  // Concrete viaduct lower retaining walls & parapet edges
  scene.add(
    buildTrackRibbon(
      sMin,
      sMax,
      10,
      [
        [-7.8, -3.2],
        [-7.8, -0.45],
        [3.3, -0.45],
        [3.3, -3.2],
      ],
      4.0,
      4.0,
      concreteMat
    )
  )

  // 2. 4 Continuous Smooth Rolled Steel Rails (1.067m Cape gauge) + Overhead Catenary Wires
  const gaugeHalf = 1.067 / 2
  for (const trackX of [0, -4.2]) {
    for (const side of [-1, 1]) {
      const rx = trackX + side * gaugeHalf
      scene.add(
        buildTrackRibbon(
          sMin,
          sMax,
          4,
          [
            [rx - 0.036, 0.145],
            [rx + 0.036, 0.145],
          ],
          1,
          4,
          railHeadMat
        )
      )
      scene.add(
        buildTrackRibbon(
          sMin,
          sMax,
          5,
          [
            [rx - 0.042, 0.0],
            [rx - 0.032, 0.142],
            [rx + 0.032, 0.142],
            [rx + 0.042, 0.0],
          ],
          1,
          5,
          railWebMat
        )
      )
    }
    for (const wy of [5.02, 5.82]) {
      scene.add(
        buildTrackRibbon(
          sMin,
          sMax,
          6,
          [
            [trackX - 0.016, wy],
            [trackX + 0.016, wy],
          ],
          1,
          10,
          wireMat
        )
      )
    }
  }

  // 3. Tama River Water + Grassy Embankment Dikes (多摩川土手) + Steel Warren Truss Bridge
  const river = new T.Mesh(
    new T.PlaneGeometry(480, TAMA_BRIDGE_END - TAMA_BRIDGE_START + 80),
    new T.MeshStandardMaterial({ color: 0x205278, roughness: 0.12, metalness: 0.72 })
  )
  river.rotation.x = -Math.PI / 2
  const bridgeMid = (TAMA_BRIDGE_START + TAMA_BRIDGE_END) * 0.5
  river.position.copy(trackPoint(bridgeMid, 0, -2.5))
  scene.add(river)

  const grassMat = new T.MeshStandardMaterial({ color: 0x4b6b3c, roughness: 0.92 })
  for (const bankS of [TAMA_BRIDGE_START - 22, TAMA_BRIDGE_END + 22]) {
    const bts = sampleTrack(bankS)
    const bank = new T.Mesh(new T.BoxGeometry(440, 2.6, 36), grassMat)
    bank.position.copy(bts.pos)
    bank.position.y = -2.4
    bank.rotation.y = bts.yaw
    scene.add(bank)
  }

  // Elevated Cross-Street Highway Overpasses spanning above the corridor
  const overpassMat = new T.MeshStandardMaterial({ color: 0x8f918c, roughness: 0.82 })
  const overpassRailMat = new T.MeshStandardMaterial({ color: 0x5c6268, roughness: 0.5, metalness: 0.5 })
  for (const os of [660, 2940, 4120, 5280]) {
    const ots = sampleTrack(os)
    const ov = new T.Group()
    ov.position.copy(ots.pos)
    ov.rotation.y = ots.yaw
    const deck = new T.Mesh(new T.BoxGeometry(110, 1.4, 11.5), overpassMat)
    deck.position.set(-2, 8.6, 0)
    ov.add(deck)
    for (const sz of [-5.6, 5.6]) {
      const rail = new T.Mesh(new T.BoxGeometry(110, 1.0, 0.35), overpassRailMat)
      rail.position.set(-2, 9.7, sz)
      ov.add(rail)
    }
    for (const px of [-14, 9.5]) {
      const pier = new T.Mesh(new T.BoxGeometry(1.6, 12.2, 2.4), overpassMat)
      pier.position.set(px, 2.4, 0)
      ov.add(pier)
    }
    scene.add(ov)
  }

  const trussMat = new T.MeshStandardMaterial({ color: 0x4b6578, roughness: 0.45, metalness: 0.64 })
  const spanLen = 36
  for (let bs = TAMA_BRIDGE_START; bs < TAMA_BRIDGE_END; bs += spanLen) {
    const ts = sampleTrack(bs + spanLen * 0.5)
    const seg = new T.Group()
    seg.position.copy(ts.pos)
    seg.rotation.y = ts.yaw

    const pier = new T.Mesh(new T.BoxGeometry(11.8, 8.5, 2.2), concreteMat)
    pier.position.set(-2.1, -4.6, -spanLen * 0.5)
    seg.add(pier)

    for (const side of [-7.0, 2.8]) {
      const topBeam = new T.Mesh(new T.BoxGeometry(0.46, 0.48, spanLen), trussMat)
      topBeam.position.set(side, 6.6, 0)
      seg.add(topBeam)
      const botBeam = new T.Mesh(new T.BoxGeometry(0.46, 0.48, spanLen), trussMat)
      botBeam.position.set(side, 0.0, 0)
      seg.add(botBeam)
      for (let k = -2; k <= 2; k++) {
        const z = k * (spanLen / 4)
        const post = new T.Mesh(new T.BoxGeometry(0.36, 6.8, 0.36), trussMat)
        post.position.set(side, 3.3, z)
        seg.add(post)
        if (k < 2) {
          const diag = new T.Mesh(new T.BoxGeometry(0.24, 9.5, 0.24), trussMat)
          diag.position.set(side, 3.3, z + spanLen / 8)
          diag.rotation.x = k % 2 === 0 ? 0.88 : -0.88
          seg.add(diag)
        }
      }
    }
    for (const bz of [-spanLen * 0.3, spanLen * 0.3]) {
      const cross = new T.Mesh(new T.BoxGeometry(10.0, 0.36, 0.36), trussMat)
      cross.position.set(-2.1, 6.6, bz)
      seg.add(cross)
    }
    scene.add(seg)
  }

  // 4. Tokyo Tower Landmark near Shimbashi
  const tower = new T.Group()
  tower.position.copy(trackPoint(5720, -118, -4.2))
  const redTower = new T.MeshStandardMaterial({ color: 0xe64026, roughness: 0.45, emissive: 0x551208, emissiveIntensity: 0.4 })
  const whiteTower = new T.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.45, emissive: 0x33302c, emissiveIntensity: 0.25 })
  for (let i = 0; i < 6; i++) {
    const h = 26
    const rBot = 14 - i * 2.1
    const rTop = 14 - (i + 1) * 2.1
    const part = new T.Mesh(new T.CylinderGeometry(Math.max(0.8, rTop), rBot, h, 4), i % 2 === 0 ? redTower : whiteTower)
    part.position.y = i * h + h * 0.5
    tower.add(part)
  }
  const spire = new T.Mesh(new T.SphereGeometry(1.4, 8, 8), new T.MeshBasicMaterial({ color: 0xff3b30 }))
  spire.position.y = 158
  tower.add(spire)
  scene.add(tower)

  // 5. All 7 Photorealistic Stations
  for (const st of ROUTE_STATIONS) {
    scene.add(buildPhotorealStation(st, platformMat, concreteMat, roofMat))
  }

  // 6. Recycled Concrete Sleepers (InstancedMesh)
  const SLEEPER_COUNT = 260
  const sleeperMesh = new T.InstancedMesh(
    new T.BoxGeometry(2.12, 0.14, 0.25),
    new T.MeshStandardMaterial({ color: 0x6f6a60, roughness: 0.9 }),
    SLEEPER_COUNT * 2
  )
  sleeperMesh.frustumCulled = false
  sleeperMesh.receiveShadow = true
  scene.add(sleeperMesh)

  // 7. 18 Recycled Detailed Open-Truss Steel Catenary Portals!
  const PORTAL_COUNT = 18
  const portalTemplate = createTrussPortalTemplate()
  const portals: T.Group[] = []
  for (let i = 0; i < PORTAL_COUNT; i++) {
    const p = i === 0 ? portalTemplate : portalTemplate.clone()
    scene.add(p)
    portals.push(p)
  }

  // 8. Realistic 3-Archetype Japanese Cityscape (Foreground + Midground + Distant Skyline!)
  const facadeSets = createBuildingFacadeTextures(true)
  const bldgMaterials = facadeSets.map(
    set =>
      new T.MeshStandardMaterial({
        map: set.colorTex,
        emissive: 0xffd596,
        emissiveMap: set.emissiveTex,
        emissiveIntensity: 0.45,
        roughness: 0.68,
        metalness: 0.16,
      })
  )
  const BLDG_PER_TYPE = 44 // 132 foreground & midground buildings
  const bldgMeshes = bldgMaterials.map(mat => {
    const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, BLDG_PER_TYPE)
    m.frustumCulled = false
    m.castShadow = true
    m.receiveShadow = true
    scene.add(m)
    return m
  })
  const rooftopMesh = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: 0x6b6d6c, roughness: 0.85 }),
    BLDG_PER_TYPE * 3
  )
  rooftopMesh.frustumCulled = false
  scene.add(rooftopMesh)

  // Distant High-Rise Skyline Towers (58-105m out) + Red Aviation Warning Beacons
  const SKYLINE_COUNT = 34
  const skylineMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), bldgMaterials[2], SKYLINE_COUNT)
  skylineMesh.frustumCulled = false
  scene.add(skylineMesh)

  const beaconMesh = new T.InstancedMesh(
    new T.SphereGeometry(0.55, 6, 6),
    new T.MeshBasicMaterial({ color: 0xff3b30 }),
    SKYLINE_COUNT
  )
  beaconMesh.frustumCulled = false
  scene.add(beaconMesh)

  // Trackside Japanese Shop Signboards (6 glowing street sign variants)
  const shopSignMats = [0, 1, 2, 3, 4, 5].map(i => createShopSignTexture(i))
  const SHOP_SIGN_PER = 4
  const shopSignMeshes = shopSignMats.map(mat => {
    const m = new T.InstancedMesh(new T.BoxGeometry(0.18, 1.85, 5.8), mat, SHOP_SIGN_PER)
    m.frustumCulled = false
    scene.add(m)
    return m
  })

  // Trackside Concrete Cable Troughs + Signal Relay Boxes
  const RELAY_COUNT = 26
  const relayMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.45, 0.72, 0.55),
    new T.MeshStandardMaterial({ color: 0x9aa09a, roughness: 0.65, metalness: 0.3 }),
    RELAY_COUNT
  )
  relayMesh.frustumCulled = false
  scene.add(relayMesh)

  // Lush Japanese Street Trees (zelkova/sakura trunks + green leafy crowns along both avenues!)
  const TREE_COUNT = 64
  const trunkMesh = new T.InstancedMesh(
    new T.CylinderGeometry(0.14, 0.22, 3.2, 6),
    new T.MeshStandardMaterial({ color: 0x4b3c30, roughness: 0.92 }),
    TREE_COUNT
  )
  trunkMesh.frustumCulled = false
  scene.add(trunkMesh)

  const crownMesh = new T.InstancedMesh(
    new T.DodecahedronGeometry(2.15, 1),
    new T.MeshStandardMaterial({ color: 0x3f6336, roughness: 0.86 }),
    TREE_COUNT
  )
  crownMesh.frustumCulled = false
  scene.add(crownMesh)

  // Glowing Japanese Street Lamps (街灯) lining the parallel avenues on both sides
  const LAMP_COUNT = 36
  const lampPoleMesh = new T.InstancedMesh(
    new T.CylinderGeometry(0.07, 0.1, 6.4, 6),
    new T.MeshStandardMaterial({ color: 0x4a5054, roughness: 0.55, metalness: 0.5 }),
    LAMP_COUNT
  )
  lampPoleMesh.frustumCulled = false
  scene.add(lampPoleMesh)

  const lampGlowMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.65, 0.16, 0.28),
    new T.MeshBasicMaterial({ color: 0xffe4ad }),
    LAMP_COUNT
  )
  lampGlowMesh.frustumCulled = false
  scene.add(lampGlowMesh)

  // Animated City Traffic Cars gliding along the parallel avenues (bodies + glowing headlights/taillights!)
  const CAR_COUNT = 16
  const trafficBodyMesh = new T.InstancedMesh(
    new T.BoxGeometry(1.78, 1.32, 4.1),
    new T.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.35, metalness: 0.45 }),
    CAR_COUNT
  )
  trafficBodyMesh.frustumCulled = false
  scene.add(trafficBodyMesh)

  const trafficHeadMesh = new T.InstancedMesh(
    new T.BoxGeometry(1.5, 0.2, 0.16),
    new T.MeshBasicMaterial({ color: 0xfff4d2 }),
    CAR_COUNT
  )
  trafficHeadMesh.frustumCulled = false
  scene.add(trafficHeadMesh)

  const trafficTailMesh = new T.InstancedMesh(
    new T.BoxGeometry(1.5, 0.18, 0.16),
    new T.MeshBasicMaterial({ color: 0xff2d20 }),
    CAR_COUNT
  )
  trafficTailMesh.frustumCulled = false
  scene.add(trafficTailMesh)

  // Parallel city avenue dashed white road markings
  const ROAD_MARK_COUNT = 60
  const roadMarkMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.16, 0.03, 3.6),
    new T.MeshBasicMaterial({ color: 0xe6e4dc }),
    ROAD_MARK_COUNT
  )
  roadMarkMesh.frustumCulled = false
  scene.add(roadMarkMesh)

  const dummy = new T.Object3D()
  const ts = sampleTrack(0)

  function update(trainS: number, elapsed = 0) {
    // Sleepers every 1.25m on both tracks
    const baseSlp = Math.floor((trainS - 45) / 1.25) * 1.25
    let slpIdx = 0
    for (let i = 0; i < SLEEPER_COUNT; i++) {
      const si = baseSlp + i * 1.25
      sampleTrack(si, ts)
      for (const tx of [0, -4.2]) {
        dummy.position.copy(ts.pos).addScaledVector(ts.right, tx)
        dummy.position.y -= 0.03
        dummy.rotation.set(0, ts.yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        sleeperMesh.setMatrixAt(slpIdx++, dummy.matrix)
      }
    }
    sleeperMesh.instanceMatrix.needsUpdate = true

    // Detailed open-truss catenary portals every 30m
    const basePort = Math.floor((trainS - 50) / 30) * 30
    for (let i = 0; i < PORTAL_COUNT; i++) {
      const si = basePort + i * 30
      sampleTrack(si, ts)
      portals[i].position.copy(ts.pos)
      portals[i].rotation.set(0, ts.yaw, 0)
    }

    // Trackside signal relay boxes every 22m
    const baseRelay = Math.floor((trainS - 50) / 22) * 22
    for (let i = 0; i < RELAY_COUNT; i++) {
      const si = baseRelay + i * 22
      const inRiver = si > TAMA_BRIDGE_START - 20 && si < TAMA_BRIDGE_END + 20
      if (inRiver) {
        dummy.scale.set(0, 0, 0)
      } else {
        sampleTrack(si, ts)
        dummy.position.copy(ts.pos).addScaledVector(ts.right, -6.95)
        dummy.position.y += 0.25
        dummy.rotation.set(0, ts.yaw, 0)
        dummy.scale.set(1, 1, 1)
      }
      dummy.updateMatrix()
      relayMesh.setMatrixAt(i, dummy.matrix)
    }
    relayMesh.instanceMatrix.needsUpdate = true

    // Street trees along BOTH parallel avenues (±12.5m..±16m out)
    const baseTree = Math.floor((trainS - 60) / 14)
    for (let i = 0; i < TREE_COUNT; i++) {
      const slot = baseTree + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 14 + (side > 0 ? 5 : 0)
      const inRiver = si > TAMA_BRIDGE_START - 12 && si < TAMA_BRIDGE_END + 12
      const nearPlatform = side > 0 && ROUTE_STATIONS.some(st => si > st.km - 18 && si < st.km + st.platformLen + 8)
      if (inRiver || nearPlatform) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        trunkMesh.setMatrixAt(i, dummy.matrix)
        crownMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      sampleTrack(si, ts)
      const tHash = Math.abs(Math.sin(slot * 71.13 + side * 19.3) * 43758.5) % 1
      const lat = side > 0 ? 10.8 + tHash * 2.5 : -(11.2 + tHash * 2.5)
      const sc = 0.82 + tHash * 0.45
      dummy.position.copy(ts.pos).addScaledVector(ts.right, lat)
      dummy.position.y = -2.0
      dummy.rotation.set(0, tHash * 6.28, 0)
      dummy.scale.set(sc, sc, sc)
      dummy.updateMatrix()
      trunkMesh.setMatrixAt(i, dummy.matrix)

      dummy.position.y = 0.55 * sc - 0.1
      dummy.scale.set(sc * 1.12, sc * 0.95, sc * 1.12)
      dummy.updateMatrix()
      crownMesh.setMatrixAt(i, dummy.matrix)
    }
    trunkMesh.instanceMatrix.needsUpdate = true
    crownMesh.instanceMatrix.needsUpdate = true

    // Glowing Japanese Street Lamps every 26m on both sides
    const baseLamp = Math.floor((trainS - 60) / 26)
    for (let i = 0; i < LAMP_COUNT; i++) {
      const slot = baseLamp + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 26
      const inRiver = si > TAMA_BRIDGE_START - 20 && si < TAMA_BRIDGE_END + 20
      const nearPlatform = side > 0 && ROUTE_STATIONS.some(st => si > st.km - 16 && si < st.km + st.platformLen + 8)
      if (inRiver || nearPlatform) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        lampPoleMesh.setMatrixAt(i, dummy.matrix)
        lampGlowMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      sampleTrack(si, ts)
      const lat = side > 0 ? 11.4 : -13.2
      dummy.position.copy(ts.pos).addScaledVector(ts.right, lat)
      dummy.position.y = -0.4
      dummy.rotation.set(0, ts.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      lampPoleMesh.setMatrixAt(i, dummy.matrix)

      dummy.position.copy(ts.pos).addScaledVector(ts.right, lat + side * 0.55)
      dummy.position.y = 2.85
      dummy.updateMatrix()
      lampGlowMesh.setMatrixAt(i, dummy.matrix)
    }
    lampPoleMesh.instanceMatrix.needsUpdate = true
    lampGlowMesh.instanceMatrix.needsUpdate = true

    // Parallel avenue dashed road markings
    const baseRoad = Math.floor((trainS - 50) / 11) * 11
    for (let i = 0; i < ROAD_MARK_COUNT; i++) {
      const si = baseRoad + Math.floor(i / 2) * 11
      const side = i % 2 === 0 ? -1 : 1
      const inRiver = si > TAMA_BRIDGE_START - 25 && si < TAMA_BRIDGE_END + 25
      if (inRiver) {
        dummy.scale.set(0, 0, 0)
      } else {
        sampleTrack(si, ts)
        const lat = side > 0 ? 14.8 : -16.2
        dummy.position.copy(ts.pos).addScaledVector(ts.right, lat)
        dummy.position.y = -3.55
        dummy.rotation.set(0, ts.yaw, 0)
        dummy.scale.set(1, 1, 1)
      }
      dummy.updateMatrix()
      roadMarkMesh.setMatrixAt(i, dummy.matrix)
    }
    roadMarkMesh.instanceMatrix.needsUpdate = true

    // Animated city traffic cars gliding along the parallel avenues!
    for (let i = 0; i < CAR_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const dir = i % 4 < 2 ? 1 : -1
      const carSpeed = 12 + (i % 3) * 3.5
      const span = 520
      const rawOffset = (((i * 37 + elapsed * carSpeed * dir) % span) + span) % span
      const si = trainS - 90 + rawOffset
      const inRiver = si > TAMA_BRIDGE_START - 25 && si < TAMA_BRIDGE_END + 25
      if (inRiver) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        trafficBodyMesh.setMatrixAt(i, dummy.matrix)
        trafficHeadMesh.setMatrixAt(i, dummy.matrix)
        trafficTailMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      sampleTrack(si, ts)
      const laneLat = side > 0 ? (dir > 0 ? 13.4 : 16.2) : (dir > 0 ? -14.8 : -17.6)
      dummy.position.copy(ts.pos).addScaledVector(ts.right, laneLat)
      dummy.position.y = -2.88
      dummy.rotation.set(0, ts.yaw + (dir > 0 ? 0 : Math.PI), 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      trafficBodyMesh.setMatrixAt(i, dummy.matrix)

      // Headlights at front, taillights at rear
      dummy.position.copy(ts.pos).addScaledVector(ts.right, laneLat).addScaledVector(ts.forward, dir * 2.08)
      dummy.position.y = -3.02
      dummy.updateMatrix()
      trafficHeadMesh.setMatrixAt(i, dummy.matrix)

      dummy.position.copy(ts.pos).addScaledVector(ts.right, laneLat).addScaledVector(ts.forward, -dir * 2.08)
      dummy.position.y = -3.0
      dummy.updateMatrix()
      trafficTailMesh.setMatrixAt(i, dummy.matrix)
    }
    trafficBodyMesh.instanceMatrix.needsUpdate = true
    trafficHeadMesh.instanceMatrix.needsUpdate = true
    trafficTailMesh.instanceMatrix.needsUpdate = true

    // Foreground & Midground Varied Japanese Buildings + Glowing Shop Signs
    const totalBldgs = BLDG_PER_TYPE * 3
    const baseSlot = Math.floor((trainS - 70) / 9)
    const counts = [0, 0, 0]
    const signCounts = [0, 0, 0, 0, 0, 0]
    let roofIdx = 0

    for (let i = 0; i < totalBldgs; i++) {
      const slot = baseSlot + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 9
      const type = Math.abs(slot * 3 + (side > 0 ? 1 : 0)) % 3
      const idx = counts[type]++
      if (idx >= BLDG_PER_TYPE) continue

      if (si > TAMA_BRIDGE_START - 55 && si < TAMA_BRIDGE_END + 55) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        bldgMeshes[type].setMatrixAt(idx, dummy.matrix)
        rooftopMesh.setMatrixAt(roofIdx++, dummy.matrix)
        continue
      }

      sampleTrack(si, ts)
      const hHash = Math.abs(Math.sin(slot * 12.9898 + side * 78.233) * 43758.5453) % 1
      const wHash = Math.abs(Math.sin(slot * 39.346 + side * 11.135) * 23421.631) % 1
      const urbanBoost = si > 4300 ? 1.85 : si > 900 && si < 1450 ? 1.4 : 1.0
      const bh = (9 + hHash * 26) * urbanBoost
      const bw = 11 + wHash * 12
      const bd = 10 + hHash * 9
      const distOut = side > 0 ? 22 + wHash * 24 : -(24 + wHash * 24)

      dummy.position.copy(ts.pos).addScaledVector(ts.right, distOut)
      dummy.position.y = bh * 0.5 - 3.6
      dummy.rotation.set(0, ts.yaw, 0)
      dummy.scale.set(bw, bh, bd)
      dummy.updateMatrix()
      bldgMeshes[type].setMatrixAt(idx, dummy.matrix)

      // Rooftop penthouse
      dummy.position.y = bh - 3.6 + 1.35
      dummy.scale.set(bw * 0.44, 2.7, bd * 0.44)
      dummy.updateMatrix()
      rooftopMesh.setMatrixAt(roofIdx++, dummy.matrix)

      // Attach glowing Japanese shop signboard onto foreground buildings!
      if (wHash < 0.28) {
        const sType = Math.abs(slot + (side > 0 ? 2 : 0)) % 6
        const sIdx = signCounts[sType]
        if (sIdx < SHOP_SIGN_PER) {
          signCounts[sType]++
          const signLat = distOut - side * (bw * 0.5 + 0.14)
          dummy.position.copy(ts.pos).addScaledVector(ts.right, signLat)
          dummy.position.y = 4.2 + hHash * 4.5
          dummy.rotation.set(0, ts.yaw, 0)
          dummy.scale.set(1, 1, 1)
          dummy.updateMatrix()
          shopSignMeshes[sType].setMatrixAt(sIdx, dummy.matrix)
        }
      }
    }
    for (const m of bldgMeshes) m.instanceMatrix.needsUpdate = true
    rooftopMesh.instanceMatrix.needsUpdate = true
    for (let t = 0; t < 6; t++) {
      for (let k = signCounts[t]; k < SHOP_SIGN_PER; k++) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        shopSignMeshes[t].setMatrixAt(k, dummy.matrix)
      }
      shopSignMeshes[t].instanceMatrix.needsUpdate = true
    }

    // Distant High-Rise Skyline Towers (58..108m out) + Red Aviation Warning Beacons
    const baseSky = Math.floor((trainS - 90) / 28)
    for (let i = 0; i < SKYLINE_COUNT; i++) {
      const slot = baseSky + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 28
      const hHash = Math.abs(Math.sin(slot * 93.1 + side * 41.7) * 43758.5) % 1
      const wHash = Math.abs(Math.sin(slot * 17.3 + side * 63.9) * 23421.6) % 1
      const hubBoost = si > 4200 ? 1.55 : si > 850 && si < 1500 ? 1.3 : 0.85
      const bh = (38 + hHash * 54) * hubBoost
      const bw = 18 + wHash * 18
      const bd = 18 + hHash * 14
      const distOut = side * (62 + wHash * 46)

      sampleTrack(si, ts)
      dummy.position.copy(ts.pos).addScaledVector(ts.right, distOut)
      dummy.position.y = bh * 0.5 - 3.6
      dummy.rotation.set(0, ts.yaw, 0)
      dummy.scale.set(bw, bh, bd)
      dummy.updateMatrix()
      skylineMesh.setMatrixAt(i, dummy.matrix)

      // Blinking red aviation beacon on top of tall towers
      const blink = Math.sin(elapsed * 2.4 + slot) > -0.2
      if (bh > 55 && blink) {
        dummy.position.y = bh - 2.8
        dummy.scale.set(1, 1, 1)
      } else {
        dummy.scale.set(0, 0, 0)
      }
      dummy.updateMatrix()
      beaconMesh.setMatrixAt(i, dummy.matrix)
    }
    skylineMesh.instanceMatrix.needsUpdate = true
    beaconMesh.instanceMatrix.needsUpdate = true
  }

  return { bldgMaterials, update }
}
