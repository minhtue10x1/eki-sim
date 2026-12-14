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
import { createBuildingFacadeTextures, createStationSignMat, createStopMarkerMat } from './driveTextures'
import { surface } from './surface'

// Build a smooth, zero-seam extruded ribbon mesh along the entire route [sStart..sEnd].
// Profile is a list of [latX, offY] cross-section points in track-local coordinates.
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

  // Cumulative profile length for clean U mapping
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
        indices.push(a, c, b, b, c, d)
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
  const tactileMat = new T.MeshStandardMaterial({ color: 0xebb628, roughness: 0.58 })
  const accentMat = new T.MeshStandardMaterial({ color: st.accentNum, roughness: 0.38, metalness: 0.18 })
  const pillarMat = new T.MeshStandardMaterial({
    color: st.isMajor ? 0x2d343c : 0xd4d6ce,
    roughness: 0.46,
    metalness: st.isMajor ? 0.48 : 0.18,
  })
  const lampMat = new T.MeshBasicMaterial({ color: 0xf0fcff })
  const gateGlassMat = new T.MeshStandardMaterial({
    color: 0xa6d4e2,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.34,
  })
  const benchMat = new T.MeshStandardMaterial({ color: st.isMajor ? 0x24425c : 0xc47732, roughness: 0.52 })

  // Platform deck (using real scanned concrete_floor_worn_001 KTX2 PBR!)
  const deck = new T.Mesh(new T.BoxGeometry(7.4, 1.16, len), platformMat)
  deck.position.set(5.4, 0.44, midZ)
  deck.receiveShadow = true
  g.add(deck)

  const coping = new T.Mesh(new T.BoxGeometry(0.32, 1.16, len), concreteMat)
  coping.position.set(1.74, 0.44, midZ)
  g.add(coping)

  // Yellow tactile paving strip
  const tactile = new T.Mesh(new T.BoxGeometry(0.34, 0.025, len), tactileMat)
  tactile.position.set(2.38, 1.035, midZ)
  g.add(tactile)

  // Platform Screen Doors (glass top + metallic cabinets + line stripe) OR Open Edge safety line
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

  // Canopy roof (using real scanned corrugated_iron KTX2 PBR!) + steel beams + fluorescent tubes
  const roof = new T.Mesh(new T.BoxGeometry(8.0, 0.24, len * 0.9), roofMat)
  roof.position.set(5.4, 4.98, midZ)
  roof.castShadow = true
  g.add(roof)

  const fascia = new T.Mesh(new T.BoxGeometry(0.16, 0.42, len * 0.9), darkMetal)
  fascia.position.set(1.42, 4.86, midZ)
  g.add(fascia)

  for (const lx of [2.75, 6.2]) {
    const tube = new T.Mesh(new T.BoxGeometry(0.24, 0.06, len * 0.86), lampMat)
    tube.position.set(lx, 4.78, midZ)
    g.add(tube)
  }

  // Steel H-columns + benches along platform centerline
  const pillarGeo = new T.BoxGeometry(0.38, 3.92, 0.38)
  const collarGeo = new T.BoxGeometry(0.42, 0.22, 0.42)
  for (let z = -6; z <= len - 14; z += 14) {
    const p = new T.Mesh(pillarGeo, pillarMat)
    p.position.set(5.2, 2.98, z)
    p.castShadow = true
    g.add(p)
    const col = new T.Mesh(collarGeo, accentMat)
    col.position.set(5.2, 3.45, z)
    g.add(col)
    if (z > 10 && z % 28 === 0) {
      const bench = new T.Mesh(new T.BoxGeometry(0.7, 0.46, 2.8), benchMat)
      bench.position.set(5.2, 1.26, z + 5)
      g.add(bench)
    }
  }

  // Major Hub Overhead Concourse Skybridge (Kawasaki, Shinagawa, Tokyo)
  if (st.isMajor) {
    const bridge = new T.Mesh(new T.BoxGeometry(24, 3.2, 9.5), concreteMat)
    bridge.position.set(-0.5, 6.8, midZ - 12)
    g.add(bridge)
    const bStripe = new T.Mesh(new T.BoxGeometry(24.1, 0.26, 9.6), accentMat)
    bStripe.position.set(-0.5, 5.45, midZ - 12)
    g.add(bStripe)
  }

  // Backlit Overhead Station Nameboards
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

  // Iconic 停 STOP sign right at z = 0 (exact target stopping point!)
  const stopPost = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 2.8, 8), darkMetal)
  stopPost.position.set(1.88, 1.85, -0.4)
  g.add(stopPost)
  const stopBoard = new T.Mesh(new T.BoxGeometry(0.72, 1.02, 0.1), createStopMarkerMat(st.accentHex))
  stopBoard.position.set(1.88, 2.55, -0.4)
  g.add(stopBoard)

  // Trackside 3-aspect departure signal ahead of platform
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
  update: (trainS: number) => void
}

export function buildDriveWorld(scene: T.Scene): DriveWorldRig {
  // Real scanned KTX2 PBR textures from public/ (same assets that make Tsurumi & Kawasaki look photoreal!)
  const ballastMap = surface('ballast')
  const ballastNorm = surface('ballast-normal')
  ballastMap.wrapS = ballastMap.wrapT = T.RepeatWrapping
  ballastNorm.wrapS = ballastNorm.wrapT = T.RepeatWrapping

  const ballastMat = new T.MeshStandardMaterial({
    map: ballastMap,
    normalMap: ballastNorm,
    normalScale: new T.Vector2(1.25, 1.25),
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
    color: 0xd6d4ca,
    map: concreteMap,
    normalMap: concreteNorm,
    normalScale: new T.Vector2(0.75, 0.75),
    roughness: 0.78,
    metalness: 0.06,
  })

  const roofMap = surface('corrugated_iron')
  const roofNorm = surface('corrugated_iron-normal')
  roofMap.wrapS = roofMap.wrapT = T.RepeatWrapping
  roofNorm.wrapS = roofNorm.wrapT = T.RepeatWrapping

  const roofMat = new T.MeshStandardMaterial({
    color: 0x868b86,
    map: roofMap,
    normalMap: roofNorm,
    normalScale: new T.Vector2(0.8, 0.8),
    roughness: 0.64,
    metalness: 0.34,
  })

  const railHeadMat = new T.MeshStandardMaterial({ color: 0xd0d4d6, roughness: 0.2, metalness: 0.9 })
  const railWebMat = new T.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.78, metalness: 0.35 })
  const wireMat = new T.MeshBasicMaterial({ color: 0x1b1e21 })

  const sMin = -120
  const sMax = ROUTE_TOTAL_M + 220

  // 1. Continuous Smooth Ballast Bed & Viaduct Embankment (ZERO stair-stepping on curves!)
  scene.add(
    buildTrackRibbon(
      sMin,
      sMax,
      5,
      [
        [-7.2, -0.55],
        [-6.6, -0.04],
        [2.2, -0.04],
        [2.8, -0.55],
      ],
      3.0,
      3.0,
      ballastMat
    )
  )

  // Concrete viaduct lower deck underneath ballast
  scene.add(
    buildTrackRibbon(
      sMin,
      sMax,
      10,
      [
        [-7.4, -2.4],
        [-7.4, -0.45],
        [3.0, -0.45],
        [3.0, -2.4],
      ],
      4.0,
      4.0,
      concreteMat
    )
  )

  // 2. 4 Continuous Smooth Rolled Steel Rails (1.067m Cape gauge on active track 0 & adjacent track -4.2)
  const gaugeHalf = 1.067 / 2
  for (const trackX of [0, -4.2]) {
    for (const side of [-1, 1]) {
      const rx = trackX + side * gaugeHalf
      // Shiny metallic rail crown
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
      // Rusted steel rail sides
      scene.add(
        buildTrackRibbon(
          sMin,
          sMax,
          5,
          [
            [rx - 0.04, 0.0],
            [rx - 0.032, 0.142],
            [rx + 0.032, 0.142],
            [rx + 0.04, 0.0],
          ],
          1,
          5,
          railWebMat
        )
      )
    }
    // Continuous overhead contact wire (y = 5.02m) & messenger wire (y = 5.82m)
    for (const wy of [5.02, 5.82]) {
      scene.add(
        buildTrackRibbon(
          sMin,
          sMax,
          6,
          [
            [trackX - 0.018, wy],
            [trackX + 0.018, wy],
          ],
          1,
          10,
          wireMat
        )
      )
    }
  }

  // 3. Tama River Water + Detailed Steel Warren Truss Bridge (多摩川橋梁)
  const river = new T.Mesh(
    new T.PlaneGeometry(460, TAMA_BRIDGE_END - TAMA_BRIDGE_START + 80),
    new T.MeshStandardMaterial({ color: 0x1c4a6e, roughness: 0.14, metalness: 0.65 })
  )
  river.rotation.x = -Math.PI / 2
  const bridgeMid = (TAMA_BRIDGE_START + TAMA_BRIDGE_END) * 0.5
  const bMidPt = trackPoint(bridgeMid, 0, -2.6)
  river.position.copy(bMidPt)
  scene.add(river)

  const trussMat = new T.MeshStandardMaterial({ color: 0x486274, roughness: 0.45, metalness: 0.64 })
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
  const tPos = trackPoint(5720, -118, -4.2)
  tower.position.copy(tPos)
  const redTower = new T.MeshStandardMaterial({ color: 0xe64026, roughness: 0.45, emissive: 0x551208, emissiveIntensity: 0.45 })
  const whiteTower = new T.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.45, emissive: 0x33302c, emissiveIntensity: 0.3 })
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

  // 6. Recycled Instanced Concrete Sleepers, Catenary Portals & Real CityAtlas Japanese Buildings
  const SLEEPER_COUNT = 260
  const sleeperMesh = new T.InstancedMesh(
    new T.BoxGeometry(2.15, 0.14, 0.25),
    new T.MeshStandardMaterial({ color: 0x5c574f, roughness: 0.92 }),
    SLEEPER_COUNT * 2
  )
  sleeperMesh.frustumCulled = false
  scene.add(sleeperMesh)

  const PORTAL_COUNT = 18
  const poleMat = new T.MeshStandardMaterial({ color: 0x85827a, roughness: 0.82, metalness: 0.08 })
  const trussSteelMat = new T.MeshStandardMaterial({ color: 0x676d70, roughness: 0.45, metalness: 0.65 })
  const insulMat = new T.MeshStandardMaterial({ color: 0xd0cec0, roughness: 0.25, metalness: 0.08 })

  const portalPostMesh = new T.InstancedMesh(new T.CylinderGeometry(0.15, 0.19, 7.6, 8), poleMat, PORTAL_COUNT * 2)
  portalPostMesh.frustumCulled = false
  scene.add(portalPostMesh)

  const portalBeamMesh = new T.InstancedMesh(new T.BoxGeometry(11.2, 0.42, 0.32), trussSteelMat, PORTAL_COUNT)
  portalBeamMesh.frustumCulled = false
  scene.add(portalBeamMesh)

  const insulMesh = new T.InstancedMesh(new T.CylinderGeometry(0.08, 0.08, 0.45, 8), insulMat, PORTAL_COUNT * 2)
  insulMesh.frustumCulled = false
  scene.add(insulMesh)

  // Illuminated Japanese building facade PBR material
  const facadeTex = createBuildingFacadeTextures(true)
  const facadeMat = new T.MeshStandardMaterial({
    map: facadeTex.colorTex,
    emissive: 0xffd9a0,
    emissiveMap: facadeTex.emissiveTex,
    emissiveIntensity: 0.78,
    roughness: 0.58,
    metalness: 0.25,
  })
  const BLDG_COUNT = 84
  const bldgMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), facadeMat, BLDG_COUNT)
  bldgMesh.frustumCulled = false
  scene.add(bldgMesh)

  const beaconMesh = new T.InstancedMesh(
    new T.SphereGeometry(0.45, 6, 6),
    new T.MeshBasicMaterial({ color: 0xff3b30 }),
    BLDG_COUNT
  )
  beaconMesh.frustumCulled = false
  scene.add(beaconMesh)

  const dummy = new T.Object3D()
  const ts = sampleTrack(0)

  function update(trainS: number) {
    // Concrete sleepers every 1.25m on both tracks (100% tangent-locked via sampleTrack!)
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

    // Overhead catenary portals + ceramic insulators every 30m
    const basePort = Math.floor((trainS - 50) / 30) * 30
    for (let i = 0; i < PORTAL_COUNT; i++) {
      const si = basePort + i * 30
      sampleTrack(si, ts)
      for (let side = 0; side < 2; side++) {
        const px = side === 0 ? -7.5 : 3.2
        dummy.position.copy(ts.pos).addScaledVector(ts.right, px)
        dummy.position.y += 3.55
        dummy.rotation.set(0, ts.yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        portalPostMesh.setMatrixAt(i * 2 + side, dummy.matrix)

        // Ceramic insulator above each track centerline
        const ix = side === 0 ? -4.2 : 0
        dummy.position.copy(ts.pos).addScaledVector(ts.right, ix)
        dummy.position.y += 6.15
        dummy.updateMatrix()
        insulMesh.setMatrixAt(i * 2 + side, dummy.matrix)
      }
      dummy.position.copy(ts.pos).addScaledVector(ts.right, -2.15)
      dummy.position.y += 6.62
      dummy.rotation.set(0, ts.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      portalBeamMesh.setMatrixAt(i, dummy.matrix)
    }
    portalPostMesh.instanceMatrix.needsUpdate = true
    portalBeamMesh.instanceMatrix.needsUpdate = true
    insulMesh.instanceMatrix.needsUpdate = true

    // Japanese Cityscape Buildings using cityAtlas facade texture
    const baseBldg = Math.floor((trainS - 60) / 14)
    for (let i = 0; i < BLDG_COUNT; i++) {
      const slot = baseBldg + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 14
      if (si > TAMA_BRIDGE_START - 55 && si < TAMA_BRIDGE_END + 55) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        bldgMesh.setMatrixAt(i, dummy.matrix)
        beaconMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      sampleTrack(si, ts)
      const hHash = Math.abs(Math.sin(slot * 12.9898 + side * 78.233) * 43758.5453) % 1
      const wHash = Math.abs(Math.sin(slot * 39.346 + side * 11.135) * 23421.631) % 1
      const urbanBoost = si > 4300 ? 2.0 : si > 900 && si < 1450 ? 1.5 : 1.05
      const bh = (12 + hHash * 32) * urbanBoost
      const bw = 11 + wHash * 12
      const bd = 11 + hHash * 9
      const distOut = side > 0 ? 21 + wHash * 26 : -(25 + wHash * 26)

      dummy.position.copy(ts.pos).addScaledVector(ts.right, distOut)
      dummy.position.y = bh * 0.5 - 4.2
      dummy.rotation.set(0, ts.yaw, 0)
      dummy.scale.set(bw, bh, bd)
      dummy.updateMatrix()
      bldgMesh.setMatrixAt(i, dummy.matrix)

      if (bh > 38) {
        dummy.position.y = bh - 3.6
        dummy.scale.set(1, 1, 1)
      } else dummy.scale.set(0, 0, 0)
      dummy.updateMatrix()
      beaconMesh.setMatrixAt(i, dummy.matrix)
    }
    bldgMesh.instanceMatrix.needsUpdate = true
    beaconMesh.instanceMatrix.needsUpdate = true
  }

  return { bldgMaterials: [facadeMat], update }
}
