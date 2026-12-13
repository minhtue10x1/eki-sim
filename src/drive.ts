import * as T from 'three'
import { WebGPURenderer } from 'three/webgpu'
import {
  ROUTE_STATIONS,
  ROUTE_TOTAL_M,
  TAMA_BRIDGE_END,
  TAMA_BRIDGE_START,
  speedLimitAt,
  trackCenterX,
  trackElevation,
  trackGradePermille,
  trackSlopeX,
  type RouteStation,
} from './driveRoute'
import { DriveAudio } from './driveAudio'
import {
  CabDisplays,
  createBallastTexture,
  createBuildingFacadeTextures,
  createConcreteTexture,
  createPlatformTileTexture,
  createSkyTexture,
  createStationSignMat,
  createStopMarkerMat,
  createTrainSideEmissiveTexture,
  createTrainSideTexture,
} from './driveTextures'
import { buildPassengerInterior, buildTokyoCab } from './driveInterior'

type CameraView = 'cab' | 'interior' | 'window' | 'exterior' | 'front'
type DriveTime = 'day' | 'sunset' | 'night'

const CAMERA_ORDER: readonly CameraView[] = ['cab', 'interior', 'window', 'exterior', 'front']

const TIME_PALETTES: Record<
  DriveTime,
  {
    fog: number
    fogNear: number
    fogFar: number
    sun: number
    sunInt: number
    sunPos: [number, number, number]
    hemiSky: number
    hemiGnd: number
    hemiInt: number
    bldgEmissive: number
    headlightInt: number
    exposure: number
  }
> = {
  day: {
    fog: 0xa7cde8,
    fogNear: 140,
    fogFar: 520,
    sun: 0xfff8ec,
    sunInt: 2.35,
    sunPos: [70, 120, 45],
    hemiSky: 0x9fd0ff,
    hemiGnd: 0x5c646a,
    hemiInt: 1.05,
    bldgEmissive: 0.08,
    headlightInt: 0.4,
    exposure: 1.05,
  },
  sunset: {
    fog: 0xb86d4c,
    fogNear: 120,
    fogFar: 480,
    sun: 0xff9d52,
    sunInt: 2.4,
    sunPos: [-90, 32, -80],
    hemiSky: 0xffb37d,
    hemiGnd: 0x3b333c,
    hemiInt: 0.85,
    bldgEmissive: 0.72,
    headlightInt: 3.2,
    exposure: 1.12,
  },
  night: {
    fog: 0x0d1729,
    fogNear: 95,
    fogFar: 440,
    sun: 0x6284be,
    sunInt: 0.55,
    sunPos: [50, 85, -40],
    hemiSky: 0x223659,
    hemiGnd: 0x10151e,
    hemiInt: 0.58,
    bldgEmissive: 1.35,
    headlightInt: 7.5,
    exposure: 1.18,
  },
}

function buildDetailedStation(
  st: RouteStation,
  platformTileTex: T.CanvasTexture,
  concreteTex: T.CanvasTexture
): T.Group {
  const g = new T.Group()
  const cx = trackCenterX(st.km)
  const cy = trackElevation(st.km)
  g.position.set(cx, cy, -st.km)
  g.rotation.y = Math.atan(trackSlopeX(st.km))

  const len = st.platformLen
  const midZ = len * 0.42

  const deckMat = new T.MeshStandardMaterial({ map: platformTileTex, roughness: 0.78, metalness: 0.05 })
  const concreteMat = new T.MeshStandardMaterial({ map: concreteTex, roughness: 0.85, metalness: 0.05 })
  const darkMetal = new T.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.42, metalness: 0.65 })
  const silverMetal = new T.MeshStandardMaterial({ color: 0xb8c0c4, roughness: 0.34, metalness: 0.78 })
  const tactileMat = new T.MeshStandardMaterial({ color: 0xf0bc2e, roughness: 0.65 })
  const accentMat = new T.MeshStandardMaterial({ color: st.accentNum, roughness: 0.4, metalness: 0.15 })
  const pillarMat = new T.MeshStandardMaterial({
    color: st.isMajor ? 0x2b323a : 0xd8dad2,
    roughness: 0.48,
    metalness: st.isMajor ? 0.45 : 0.15,
  })
  const roofMat = new T.MeshStandardMaterial({
    color: st.isMajor ? 0x3f4852 : 0x767e7c,
    roughness: 0.65,
    metalness: 0.32,
  })
  const lampMat = new T.MeshBasicMaterial({ color: 0xf2fbff })
  const gateGlassMat = new T.MeshStandardMaterial({
    color: 0x9fd0df,
    roughness: 0.12,
    metalness: 0.3,
    transparent: true,
    opacity: 0.36,
  })

  const deck = new T.Mesh(new T.BoxGeometry(7.2, 1.15, len), deckMat)
  deck.position.set(5.3, 0.45, midZ)
  g.add(deck)

  const wall = new T.Mesh(new T.BoxGeometry(0.28, 1.1, len), concreteMat)
  wall.position.set(1.72, 0.45, midZ)
  g.add(wall)

  const tactile = new T.Mesh(new T.BoxGeometry(0.34, 0.025, len), tactileMat)
  tactile.position.set(2.38, 1.04, midZ)
  g.add(tactile)

  if (st.hasGates) {
    const lower = new T.Mesh(new T.BoxGeometry(0.16, 0.62, len - 4), silverMetal)
    lower.position.set(1.88, 1.34, midZ)
    g.add(lower)
    const upperGlass = new T.Mesh(new T.BoxGeometry(0.06, 0.52, len - 4), gateGlassMat)
    upperGlass.position.set(1.88, 1.9, midZ)
    g.add(upperGlass)
    const topRail = new T.Mesh(new T.BoxGeometry(0.18, 0.08, len - 4), darkMetal)
    topRail.position.set(1.88, 2.18, midZ)
    g.add(topRail)
    const stripe = new T.Mesh(new T.BoxGeometry(0.19, 0.12, len - 4), accentMat)
    stripe.position.set(1.88, 1.56, midZ)
    g.add(stripe)
  } else {
    const safety = new T.Mesh(new T.BoxGeometry(0.16, 0.03, len), accentMat)
    safety.position.set(1.92, 1.04, midZ)
    g.add(safety)
  }

  const roof = new T.Mesh(new T.BoxGeometry(7.8, 0.28, len * 0.9), roofMat)
  roof.position.set(5.3, 4.95, midZ)
  g.add(roof)

  const fascia = new T.Mesh(new T.BoxGeometry(0.16, 0.42, len * 0.9), darkMetal)
  fascia.position.set(1.45, 4.82, midZ)
  g.add(fascia)

  for (const lx of [2.8, 6.2]) {
    const lightStrip = new T.Mesh(new T.BoxGeometry(0.28, 0.07, len * 0.86), lampMat)
    lightStrip.position.set(lx, 4.76, midZ)
    g.add(lightStrip)
  }

  const pillarGeo = new T.BoxGeometry(0.38, 3.88, 0.38)
  const collarGeo = new T.BoxGeometry(0.42, 0.24, 0.42)
  for (let z = -8; z <= len - 14; z += 16) {
    const p = new T.Mesh(pillarGeo, pillarMat)
    p.position.set(5.1, 2.98, z)
    g.add(p)
    const col = new T.Mesh(collarGeo, accentMat)
    col.position.set(5.1, 3.45, z)
    g.add(col)
  }

  const signMat = createStationSignMat(st)
  const signGeo = new T.BoxGeometry(2.65, 0.84, 0.16)
  for (const sz of [14, 48, 84, 120]) {
    if (sz > len - 14) continue
    const frame = new T.Mesh(new T.BoxGeometry(2.74, 0.92, 0.14), darkMetal)
    frame.position.set(3.25, 3.85, sz)
    g.add(frame)
    const sMesh = new T.Mesh(signGeo, signMat)
    sMesh.position.set(3.25, 3.85, sz)
    g.add(sMesh)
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

function buildTrainConsist(livery: 'shonan' | 'keihin', forwardDir: 1 | -1): T.Group {
  const g = new T.Group()
  const sideTex = createTrainSideTexture(livery)
  const sideEmissiveTex = createTrainSideEmissiveTexture()
  const sideMat = new T.MeshStandardMaterial({
    map: sideTex,
    emissive: 0xffe8ba,
    emissiveMap: sideEmissiveTex,
    emissiveIntensity: 0.95,
    roughness: 0.34,
    metalness: 0.58,
  })
  const roofMat = new T.MeshStandardMaterial({ color: 0x9aa2a6, roughness: 0.5, metalness: 0.45 })
  const underMat = new T.MeshStandardMaterial({ color: 0x25282b, roughness: 0.78, metalness: 0.35 })
  const faceMat = new T.MeshStandardMaterial({ color: 0xdfe3e4, roughness: 0.32, metalness: 0.4 })
  const maskMat = new T.MeshStandardMaterial({ color: 0x161c22, roughness: 0.16, metalness: 0.65 })
  const stripeMat = new T.MeshStandardMaterial({
    color: livery === 'shonan' ? 0xf68b1e : 0x00a9e0,
    roughness: 0.36,
    metalness: 0.25,
  })
  const greenStripeMat = new T.MeshStandardMaterial({ color: 0x008c45, roughness: 0.36, metalness: 0.25 })
  const hlMat = new T.MeshBasicMaterial({ color: 0xfff8de })
  const tlMat = new T.MeshBasicMaterial({ color: 0xe82a1a })

  const carMats = [sideMat, sideMat, roofMat, underMat, faceMat, faceMat]

  for (let i = 0; i < 6; i++) {
    const cz = forwardDir * (10 + i * 20.3)
    const car = new T.Mesh(new T.BoxGeometry(2.88, 2.86, 19.6), carMats)
    car.position.set(0, 1.92, cz)
    g.add(car)

    const under = new T.Mesh(new T.BoxGeometry(2.54, 0.52, 18.8), underMat)
    under.position.set(0, 0.38, cz)
    g.add(under)

    const ac = new T.Mesh(new T.BoxGeometry(1.75, 0.26, 4.8), roofMat)
    ac.position.set(0, 3.45, cz)
    g.add(ac)

    if (i < 5) {
      const gang = new T.Mesh(new T.BoxGeometry(1.85, 2.3, 0.75), underMat)
      gang.position.set(0, 1.85, cz + forwardDir * 10.15)
      g.add(gang)
    }

    if (i === 1 || i === 4) {
      const panBase = new T.Mesh(new T.BoxGeometry(1.4, 0.14, 1.6), underMat)
      panBase.position.set(0, 3.42, cz + forwardDir * 5.2)
      g.add(panBase)
      const panArm = new T.Mesh(new T.BoxGeometry(0.14, 1.15, 0.14), underMat)
      panArm.position.set(0, 4.02, cz + forwardDir * 5.2)
      panArm.rotation.x = 0.45
      g.add(panArm)
      const panHead = new T.Mesh(new T.BoxGeometry(1.5, 0.06, 0.28), underMat)
      panHead.position.set(0, 4.62, cz + forwardDir * 5.2)
      g.add(panHead)
    }
  }

  for (const isLead of [true, false]) {
    const zEnd = isLead ? forwardDir * 0.18 : forwardDir * (10 + 5 * 20.3 + 9.85)
    const dir = isLead ? -forwardDir : forwardDir
    const mask = new T.Mesh(new T.BoxGeometry(2.68, 1.62, 0.14), maskMat)
    mask.position.set(0, 2.28, zEnd + dir * 0.04)
    g.add(mask)
    // Coupler & front skirt
    const skirt = new T.Mesh(new T.BoxGeometry(2.64, 0.46, 0.24), underMat)
    skirt.position.set(0, 0.48, zEnd + dir * 0.08)
    g.add(skirt)
    const coupler = new T.Mesh(new T.BoxGeometry(0.42, 0.28, 0.48), underMat)
    coupler.position.set(0, 0.74, zEnd + dir * 0.26)
    g.add(coupler)

    const band = new T.Mesh(new T.BoxGeometry(2.74, 0.34, 0.14), stripeMat)
    band.position.set(0, 1.12, zEnd + dir * 0.05)
    g.add(band)
    if (livery === 'shonan') {
      const gBand = new T.Mesh(new T.BoxGeometry(2.74, 0.12, 0.15), greenStripeMat)
      gBand.position.set(0, 1.32, zEnd + dir * 0.05)
      g.add(gBand)
    }
    for (const sx of [-0.96, 0.96]) {
      const lamp = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.08, 12), isLead ? hlMat : tlMat)
      lamp.rotation.x = Math.PI / 2
      lamp.position.set(sx, 2.94, zEnd + dir * 0.1)
      g.add(lamp)
      const tail = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.08, 10), isLead ? tlMat : hlMat)
      tail.rotation.x = Math.PI / 2
      tail.position.set(sx, 1.48, zEnd + dir * 0.1)
      g.add(tail)
    }
  }
  return g
}

export async function startDriveMode() {
  const canvas = document.querySelector('canvas')!
  const hud = document.getElementById('driveHud')!
  hud.hidden = false

  const audio = new DriveAudio()
  const displays = new CabDisplays()

  const renderer = new WebGPURenderer({ canvas, antialias: true })
  await renderer.init()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = TIME_PALETTES.sunset.exposure

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.06, 560)

  const skyTextures: Record<DriveTime, T.CanvasTexture> = {
    day: createSkyTexture('day'),
    sunset: createSkyTexture('sunset'),
    night: createSkyTexture('night'),
  }
  let driveTime: DriveTime = 'sunset'
  const skyMat = new T.MeshBasicMaterial({ map: skyTextures[driveTime], side: T.BackSide, fog: false, depthWrite: false })
  const skyDome = new T.Mesh(new T.SphereGeometry(480, 32, 20), skyMat)
  scene.add(skyDome)

  const fog = new T.Fog(TIME_PALETTES[driveTime].fog, TIME_PALETTES[driveTime].fogNear, TIME_PALETTES[driveTime].fogFar)
  scene.fog = fog

  const hemi = new T.HemisphereLight(
    TIME_PALETTES[driveTime].hemiSky,
    TIME_PALETTES[driveTime].hemiGnd,
    TIME_PALETTES[driveTime].hemiInt
  )
  scene.add(hemi)

  const sun = new T.DirectionalLight(TIME_PALETTES[driveTime].sun, TIME_PALETTES[driveTime].sunInt)
  sun.position.set(...TIME_PALETTES[driveTime].sunPos)
  scene.add(sun)

  const headlight = new T.PointLight(0xfff1d0, TIME_PALETTES[driveTime].headlightInt, 75, 1.4)
  scene.add(headlight)

  const ballastTex = createBallastTexture()
  const concreteTex = createConcreteTexture()
  const platformTileTex = createPlatformTileTexture()
  const facadeTex = createBuildingFacadeTextures(true)

  const ground = new T.Mesh(
    new T.PlaneGeometry(1400, 1400),
    new T.MeshStandardMaterial({ color: 0x262c32, roughness: 0.95 })
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -4.2
  scene.add(ground)

  const river = new T.Mesh(
    new T.PlaneGeometry(420, TAMA_BRIDGE_END - TAMA_BRIDGE_START + 60),
    new T.MeshStandardMaterial({ color: 0x1e4c70, roughness: 0.18, metalness: 0.55 })
  )
  river.rotation.x = -Math.PI / 2
  const bridgeMid = (TAMA_BRIDGE_START + TAMA_BRIDGE_END) * 0.5
  river.position.set(trackCenterX(bridgeMid), -2.4, -bridgeMid)
  scene.add(river)

  const bridgeGroup = new T.Group()
  const trussMat = new T.MeshStandardMaterial({ color: 0x456072, roughness: 0.48, metalness: 0.62 })
  const pierMat = new T.MeshStandardMaterial({ map: concreteTex, roughness: 0.85 })
  const spanLen = 36
  for (let bs = TAMA_BRIDGE_START; bs < TAMA_BRIDGE_END; bs += spanLen) {
    const cx = trackCenterX(bs + spanLen * 0.5)
    const cy = trackElevation(bs + spanLen * 0.5)
    const yaw = Math.atan(trackSlopeX(bs + spanLen * 0.5))
    const seg = new T.Group()
    seg.position.set(cx, cy, -(bs + spanLen * 0.5))
    seg.rotation.y = yaw
    const pier = new T.Mesh(new T.BoxGeometry(11.5, 8, 2.2), pierMat)
    pier.position.set(-2.1, -4.4, -spanLen * 0.5)
    seg.add(pier)
    for (const side of [-6.8, 2.6]) {
      const topBeam = new T.Mesh(new T.BoxGeometry(0.46, 0.48, spanLen), trussMat)
      topBeam.position.set(side, 6.6, 0)
      seg.add(topBeam)
      for (let k = -2; k <= 2; k++) {
        const z = k * (spanLen / 4)
        const post = new T.Mesh(new T.BoxGeometry(0.36, 7.0, 0.36), trussMat)
        post.position.set(side, 3.1, z)
        seg.add(post)
        if (k < 2) {
          const diag = new T.Mesh(new T.BoxGeometry(0.24, 9.6, 0.24), trussMat)
          diag.position.set(side, 3.2, z + spanLen / 8)
          diag.rotation.x = k % 2 === 0 ? 0.88 : -0.88
          seg.add(diag)
        }
      }
    }
    for (const bz of [-spanLen * 0.3, spanLen * 0.3]) {
      const cross = new T.Mesh(new T.BoxGeometry(9.6, 0.36, 0.36), trussMat)
      cross.position.set(-2.1, 6.6, bz)
      seg.add(cross)
    }
    bridgeGroup.add(seg)
  }
  scene.add(bridgeGroup)

  const tower = new T.Group()
  tower.position.set(trackCenterX(5700) - 110, -4.0, -5720)
  const redTower = new T.MeshStandardMaterial({ color: 0xe64026, roughness: 0.45, emissive: 0x551208, emissiveIntensity: 0.4 })
  const whiteTower = new T.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.45, emissive: 0x33302c, emissiveIntensity: 0.3 })
  for (let i = 0; i < 6; i++) {
    const h = 25
    const rBot = 14 - i * 2.1
    const rTop = 14 - (i + 1) * 2.1
    const part = new T.Mesh(new T.CylinderGeometry(Math.max(0.8, rTop), rBot, h, 4), i % 2 === 0 ? redTower : whiteTower)
    part.position.y = i * h + h * 0.5
    tower.add(part)
  }
  const spireLight = new T.Mesh(new T.SphereGeometry(1.4, 8, 8), new T.MeshBasicMaterial({ color: 0xff3b30 }))
  spireLight.position.y = 152
  tower.add(spireLight)
  scene.add(tower)

  for (const st of ROUTE_STATIONS) {
    scene.add(buildDetailedStation(st, platformTileTex, concreteTex))
  }

  // Recycled PBR Track, Viaduct, Catenary Wires & Textured Cityscape
  const SLAB_COUNT = 54
  const SLAB_LEN = 10
  const slabMesh = new T.InstancedMesh(
    new T.BoxGeometry(10.0, 0.56, SLAB_LEN + 0.25),
    new T.MeshStandardMaterial({ map: ballastTex, roughness: 0.92, metalness: 0.04 }),
    SLAB_COUNT
  )
  slabMesh.frustumCulled = false
  scene.add(slabMesh)

  const wallMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.42, 1.35, SLAB_LEN + 0.25),
    new T.MeshStandardMaterial({ map: concreteTex, roughness: 0.84, metalness: 0.05 }),
    SLAB_COUNT * 2
  )
  wallMesh.frustumCulled = false
  scene.add(wallMesh)

  const railMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.085, 0.15, SLAB_LEN + 0.25),
    new T.MeshStandardMaterial({ color: 0xc2c8cc, roughness: 0.24, metalness: 0.88 }),
    SLAB_COUNT * 4
  )
  railMesh.frustumCulled = false
  scene.add(railMesh)

  const wireMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.032, 0.032, SLAB_LEN + 0.25),
    new T.MeshBasicMaterial({ color: 0x1e2226 }),
    SLAB_COUNT * 4
  )
  wireMesh.frustumCulled = false
  scene.add(wireMesh)

  const SLEEPER_COUNT = 260
  const sleeperMesh = new T.InstancedMesh(
    new T.BoxGeometry(2.15, 0.13, 0.26),
    new T.MeshStandardMaterial({ color: 0x4b463f, roughness: 0.9 }),
    SLEEPER_COUNT * 2
  )
  sleeperMesh.frustumCulled = false
  scene.add(sleeperMesh)

  const PORTAL_COUNT = 18
  const portalSteel = new T.MeshStandardMaterial({ color: 0x737b80, roughness: 0.45, metalness: 0.6 })
  const portalPostMesh = new T.InstancedMesh(new T.BoxGeometry(0.28, 7.4, 0.28), portalSteel, PORTAL_COUNT * 2)
  portalPostMesh.frustumCulled = false
  scene.add(portalPostMesh)
  const portalBeamMesh = new T.InstancedMesh(new T.BoxGeometry(10.8, 0.36, 0.3), portalSteel, PORTAL_COUNT)
  portalBeamMesh.frustumCulled = false
  scene.add(portalBeamMesh)

  const BLDG_COUNT = 80
  const bldgMat = new T.MeshStandardMaterial({
    map: facadeTex.colorTex,
    emissive: 0xffd9a0,
    emissiveMap: facadeTex.emissiveTex,
    emissiveIntensity: TIME_PALETTES[driveTime].bldgEmissive,
    roughness: 0.62,
    metalness: 0.22,
  })
  const bldgMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), bldgMat, BLDG_COUNT)
  bldgMesh.frustumCulled = false
  scene.add(bldgMesh)

  const beaconMesh = new T.InstancedMesh(
    new T.SphereGeometry(0.45, 6, 6),
    new T.MeshBasicMaterial({ color: 0xff3b30 }),
    BLDG_COUNT
  )
  beaconMesh.frustumCulled = false
  scene.add(beaconMesh)

  // --- Player Train: 3D Cab + 3D Passenger Car Interior + 6-Car Exterior ---
  const playerTrain = new T.Group()
  scene.add(playerTrain)

  const cabRig = buildTokyoCab(displays)
  playerTrain.add(cabRig.group)

  const interiorGroup = buildPassengerInterior()
  playerTrain.add(interiorGroup)

  const exteriorGroup = buildTrainConsist('shonan', 1)
  playerTrain.add(exteriorGroup)

  const oncoming = buildTrainConsist('keihin', -1)
  scene.add(oncoming)

  // --- Simulation State ---
  let s = 0
  let v = 0
  let notch = -3
  let doorsOpen = true
  let nextIdx = 1
  let autoRide = false
  let brakeAssist = true
  let simSpeed = 1
  let paused = false
  let view: CameraView = 'cab'
  let interiorCar = 1
  let sitting = false
  let dwellTimer = 0
  let stopGradeText = ''
  let routeComplete = false
  let oncomingS = 540

  // Smooth mouse-drag look
  let lookYaw = 0, lookPitch = 0
  let targetLookYaw = 0, targetLookPitch = 0
  let dragging = false, lastX = 0, lastY = 0
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    dragging = true
    lastX = e.clientX
    lastY = e.clientY
  })
  window.addEventListener('pointermove', e => {
    if (!dragging) return
    targetLookYaw = T.MathUtils.clamp(targetLookYaw - (e.clientX - lastX) * 0.0032, -1.1, 1.1)
    targetLookPitch = T.MathUtils.clamp(targetLookPitch - (e.clientY - lastY) * 0.0028, -0.5, 0.5)
    lastX = e.clientX
    lastY = e.clientY
  })
  window.addEventListener('pointerup', () => { dragging = false })

  // --- HUD Element References ---
  const elStVerb = document.getElementById('drvStVerb')!
  const elNextName = document.getElementById('drvNextName')!
  const elNextCode = document.getElementById('drvNextCode')!
  const elDist = document.getElementById('drvDist')!
  const elArcFill = document.getElementById('drvArcFill')!
  const elSpeed = document.getElementById('drvSpeed')!
  const elLimit = document.getElementById('drvLimit')!
  const elNotch = document.getElementById('drvNotch')!
  const elNotchSub = document.getElementById('drvNotchSub')!
  const elTarget = document.getElementById('drvTarget')!
  const elBraking = document.getElementById('drvBraking')!
  const elPromptText = document.getElementById('drvPromptText')!
  const elPromptKey = document.getElementById('drvPromptKey')!
  const elClock = document.getElementById('drvClock')!
  const elStatusDot = document.getElementById('drvStatusDot')!
  const elStatusText = document.getElementById('drvStatusText')!
  const elCarPill = document.getElementById('drvCarPill')!
  const elCarLabel = document.getElementById('drvCarLabel')!
  const elSitBtn = document.getElementById('drvSitBtn')!
  const elModeTitle = document.getElementById('drvModeTitle')!
  const elDoorsBtn = document.getElementById('drvDoorsBtn') as HTMLButtonElement
  const elAutoBtn = document.getElementById('drvAutoBtn') as HTMLButtonElement
  const elAssistBtn = document.getElementById('drvAssistBtn') as HTMLButtonElement
  const elSimSpeedBtn = document.getElementById('drvSimSpeedBtn') as HTMLButtonElement
  const elPauseBtn = document.getElementById('drvPauseBtn') as HTMLButtonElement
  const elTimeBtn = document.getElementById('drvTimeBtn') as HTMLButtonElement
  const elMuteBtn = document.getElementById('drvMuteBtn') as HTMLButtonElement
  const elHideBtn = document.getElementById('drvHideBtn') as HTMLButtonElement
  const elRouteModal = document.getElementById('drvRouteModal')!
  const elElevSvg = document.getElementById('drvElevSvg')!
  const elStopList = document.getElementById('drvStopList')!
  const elModalGrade = document.getElementById('drvModalGrade')!
  const elTraveled = document.getElementById('drvTraveled')!

  function renderRouteModal() {
    const grade = trackGradePermille(s)
    elModalGrade.textContent = `Est. grade ${grade >= 0 ? '+' : ''}${grade.toFixed(1)}‰`
    elTraveled.textContent = s >= 1000 ? `${(s / 1000).toFixed(2)} km traveled` : `${Math.round(s)} m traveled`

    // Elevation SVG curve
    const pts: string[] = []
    const samples = 48
    for (let i = 0; i <= samples; i++) {
      const ms = (i / samples) * ROUTE_TOTAL_M
      const x = 10 + (i / samples) * 330
      const y = 64 - (trackElevation(ms) / 8.5) * 48
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
    }
    const curX = 10 + (Math.min(s, ROUTE_TOTAL_M) / ROUTE_TOTAL_M) * 330
    const curY = 64 - (trackElevation(s) / 8.5) * 48
    const dots = ROUTE_STATIONS.map(st => {
      const sx = 10 + (st.km / ROUTE_TOTAL_M) * 330
      const sy = 64 - (trackElevation(st.km) / 8.5) * 48
      return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="2.8" fill="#f8fafc"/>`
    }).join('')

    elElevSvg.innerHTML = `
      <defs>
        <linearGradient id="elevFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f5a623" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#f5a623" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <polygon points="10,74 ${pts.join(' ')} 340,74" fill="url(#elevFill)"/>
      <polyline points="${pts.join(' ')}" fill="none" stroke="#f5a623" stroke-width="2.2"/>
      ${dots}
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="5" fill="#11161f" stroke="#f5a623" stroke-width="2.5"/>
    `

    // Station spine list
    elStopList.innerHTML = ROUTE_STATIONS.map((st, idx) => {
      const passed = idx < nextIdx && !(idx === nextIdx - 1 && doorsOpen && Math.abs(s - st.km) < 10)
      const isNext = idx === nextIdx
      const cls = isNext ? 'current' : passed ? 'passed' : ''
      const rem = st.km - s
      const distTxt = passed
        ? 'Departed'
        : isNext
        ? rem <= 10
          ? 'Arriving'
          : `Next · ${rem >= 1000 ? (rem / 1000).toFixed(1) + ' km' : Math.round(rem) + ' m'}`
        : `${(rem / 1000).toFixed(1)} km`
      return `<div class="drv-stop-row ${cls}">
        <span class="drv-stop-node"></span>
        <span class="drv-stop-code">${st.code}</span>
        <span class="drv-stop-name">${st.ja} ${st.en}</span>
        <span class="drv-stop-dist">${distTxt}</span>
      </div>`
    }).join('')
  }

  function toggleRouteModal(force?: boolean) {
    const show = force ?? elRouteModal.hidden
    elRouteModal.hidden = !show
    if (show) renderRouteModal()
  }

  function setDriveTime(mode: DriveTime) {
    driveTime = mode
    const pal = TIME_PALETTES[mode]
    skyMat.map = skyTextures[mode]
    skyMat.needsUpdate = true
    fog.color.setHex(pal.fog)
    fog.near = pal.fogNear
    fog.far = pal.fogFar
    sun.color.setHex(pal.sun)
    sun.intensity = pal.sunInt
    sun.position.set(...pal.sunPos)
    hemi.color.setHex(pal.hemiSky)
    hemi.groundColor.setHex(pal.hemiGnd)
    hemi.intensity = pal.hemiInt
    bldgMat.emissiveIntensity = pal.bldgEmissive
    headlight.intensity = pal.headlightInt
    renderer.toneMappingExposure = pal.exposure
    elTimeBtn.textContent = mode === 'day' ? 'Day' : mode === 'sunset' ? 'Sunset' : 'Night'
  }
  setDriveTime('sunset')

  function setView(next: CameraView) {
    view = next
    targetLookYaw = 0
    targetLookPitch = 0
    cabRig.group.visible = view === 'cab'
    interiorGroup.visible = view === 'interior' || view === 'window'
    exteriorGroup.visible = view === 'exterior'
    elCarPill.classList.toggle('show', view === 'interior' || view === 'window')
    document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.cam === view))
    })
  }
  setView('cab')

  function setNotch(n: number) {
    audio.start()
    notch = Math.max(-8, Math.min(4, n))
  }

  function toggleDoors() {
    audio.start()
    if (v > 0.25) return
    doorsOpen = !doorsOpen
    audio.playDoorChime(!doorsOpen)
    if (!doorsOpen && stopGradeText) stopGradeText = ''
    if (doorsOpen && nextIdx < ROUTE_STATIONS.length) {
      const targetSt = ROUTE_STATIONS[nextIdx]
      const err = s - targetSt.km
      if (Math.abs(err) <= 6) {
        const absErr = Math.abs(err)
        const grade = absErr <= 0.6 ? 'S PERFECT' : absErr <= 1.8 ? 'A GREAT' : 'B GOOD'
        const sign = err >= 0 ? '+' : ''
        stopGradeText = `${targetSt.ja} ${targetSt.en} · ${sign}${err.toFixed(2)} m (${grade})`
        if (nextIdx === ROUTE_STATIONS.length - 1) routeComplete = true
        else nextIdx++
      }
    }
  }

  // Controls binding
  document.getElementById('drvRouteBtn')!.onclick = () => toggleRouteModal()
  document.getElementById('drvModalClose')!.onclick = () => toggleRouteModal(false)
  document.getElementById('drvModalBack')!.onclick = () => toggleRouteModal(false)
  elRouteModal.onclick = e => { if (e.target === elRouteModal) toggleRouteModal(false) }

  document.getElementById('drvPowerBtn')!.onclick = () => setNotch(notch + 1)
  document.getElementById('drvBrakeBtn')!.onclick = () => setNotch(notch - 1)
  document.getElementById('drvCoastBtn')!.onclick = () => setNotch(0)
  document.getElementById('drvEbBtn')!.onclick = () => setNotch(-8)
  elDoorsBtn.onclick = toggleDoors
  elAutoBtn.onclick = () => {
    audio.start()
    autoRide = !autoRide
    elAutoBtn.setAttribute('aria-pressed', String(autoRide))
    elModeTitle.textContent = autoRide ? 'Riding' : 'Driving'
    elAutoBtn.textContent = autoRide ? 'Drive →' : 'Ride →'
  }
  elAssistBtn.onclick = () => {
    brakeAssist = !brakeAssist
    elAssistBtn.setAttribute('aria-pressed', String(brakeAssist))
  }
  elSimSpeedBtn.onclick = () => {
    simSpeed = simSpeed === 1 ? 2 : simSpeed === 2 ? 4 : 1
    elSimSpeedBtn.textContent = `${simSpeed}×`
  }
  elPauseBtn.onclick = () => {
    paused = !paused
    elPauseBtn.setAttribute('aria-pressed', String(paused))
  }
  elTimeBtn.onclick = () => {
    setDriveTime(driveTime === 'day' ? 'sunset' : driveTime === 'sunset' ? 'night' : 'day')
  }
  elMuteBtn.onclick = () => {
    audio.start()
    const muted = audio.toggleMute()
    elMuteBtn.setAttribute('aria-pressed', String(muted))
  }
  elHideBtn.onclick = () => {
    const hidden = hud.classList.toggle('hud-hidden')
    elHideBtn.setAttribute('aria-pressed', String(hidden))
  }
  document.getElementById('drvCarPrev')!.onclick = () => {
    interiorCar = interiorCar > 1 ? interiorCar - 1 : 6
    elCarLabel.textContent = `Car ${interiorCar}`
  }
  document.getElementById('drvCarNext')!.onclick = () => {
    interiorCar = interiorCar < 6 ? interiorCar + 1 : 1
    elCarLabel.textContent = `Car ${interiorCar}`
  }
  elSitBtn.onclick = () => {
    sitting = !sitting
    elSitBtn.textContent = sitting ? 'Stand' : 'Sit'
  }
  document.getElementById('drvMenuBtn')!.onclick = () => {
    const url = new URL(location.href)
    url.searchParams.delete('mode')
    url.searchParams.delete('station')
    location.href = url.toString()
  }
  document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach(btn => {
    btn.onclick = () => setView(btn.dataset.cam as CameraView)
  })

  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'KeyW' || e.code === 'ArrowUp') { e.preventDefault(); autoRide = false; setNotch(notch + 1) }
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') { e.preventDefault(); autoRide = false; setNotch(notch - 1) }
    else if (e.code === 'KeyN') { e.preventDefault(); autoRide = false; setNotch(0) }
    else if (e.code === 'KeyB') { e.preventDefault(); autoRide = false; setNotch(-8) }
    else if (e.code === 'Space') { e.preventDefault(); toggleDoors() }
    else if (e.code === 'KeyC') { elAutoBtn.click() }
    else if (e.code === 'KeyL') { toggleRouteModal() }
    else if (e.code === 'KeyH') { elHideBtn.click() }
    else if (e.code === 'KeyT') { elTimeBtn.click() }
    else if (e.code === 'KeyM') { elMuteBtn.click() }
    else if (e.code === 'KeyP') { elPauseBtn.click() }
    else if (e.code === 'KeyR') { targetLookYaw = 0; targetLookPitch = 0 }
    else if (e.code === 'KeyV') {
      const idx = CAMERA_ORDER.indexOf(view)
      setView(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length])
    }
    else if (e.code === 'Digit1') setView('cab')
    else if (e.code === 'Digit2') setView('interior')
    else if (e.code === 'Digit3') setView('window')
    else if (e.code === 'Digit4') setView('exterior')
    else if (e.code === 'Digit5') setView('front')
    else if (e.code === 'KeyG' || e.code === 'Escape') {
      if (!elRouteModal.hidden) toggleRouteModal(false)
      else document.getElementById('drvMenuBtn')!.click()
    }
  })

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight, false)
  })

  const dummy = new T.Object3D()
  function updateScenery(trainS: number) {
    const baseSlab = Math.floor((trainS - 80) / SLAB_LEN) * SLAB_LEN
    let railIdx = 0, wireIdx = 0, wallIdx = 0

    for (let i = 0; i < SLAB_COUNT; i++) {
      const si = baseSlab + i * SLAB_LEN
      const cx = trackCenterX(si)
      const cy = trackElevation(si)
      const yaw = Math.atan(trackSlopeX(si))
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw)

      dummy.position.set(cx - 2.1 * cosY, cy - 0.28, -si + 2.1 * sinY)
      dummy.rotation.set(0, yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      slabMesh.setMatrixAt(i, dummy.matrix)

      const nearStation = ROUTE_STATIONS.some(st => si > st.km - 30 && si < st.km + st.platformLen + 10)
      const onBridge = si > TAMA_BRIDGE_START - 12 && si < TAMA_BRIDGE_END + 12
      for (const wx of [-7.1, 2.9]) {
        if ((wx > 0 && nearStation) || onBridge) dummy.scale.set(0, 0, 0)
        else {
          dummy.position.set(cx + wx * cosY, cy + 0.32, -si - wx * sinY)
          dummy.rotation.set(0, yaw, 0)
          dummy.scale.set(1, 1, 1)
        }
        dummy.updateMatrix()
        wallMesh.setMatrixAt(wallIdx++, dummy.matrix)
      }

      for (const rx of [-0.54, 0.54, -4.74, -3.66]) {
        dummy.position.set(cx + rx * cosY, cy + 0.08, -si - rx * sinY)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        railMesh.setMatrixAt(railIdx++, dummy.matrix)
      }

      for (const [wx, wy] of [[0, 5.05], [0, 5.85], [-4.2, 5.05], [-4.2, 5.85]] as const) {
        dummy.position.set(cx + wx * cosY, cy + wy, -si - wx * sinY)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        wireMesh.setMatrixAt(wireIdx++, dummy.matrix)
      }
    }
    slabMesh.instanceMatrix.needsUpdate = true
    wallMesh.instanceMatrix.needsUpdate = true
    railMesh.instanceMatrix.needsUpdate = true
    wireMesh.instanceMatrix.needsUpdate = true

    const baseSlp = Math.floor((trainS - 40) / 1.4) * 1.4
    let slpIdx = 0
    for (let i = 0; i < SLEEPER_COUNT; i++) {
      const si = baseSlp + i * 1.4
      const cx = trackCenterX(si)
      const cy = trackElevation(si)
      const yaw = Math.atan(trackSlopeX(si))
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw)
      for (const tx of [0, -4.2]) {
        dummy.position.set(cx + tx * cosY, cy - 0.01, -si - tx * sinY)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        sleeperMesh.setMatrixAt(slpIdx++, dummy.matrix)
      }
    }
    sleeperMesh.instanceMatrix.needsUpdate = true

    const basePort = Math.floor((trainS - 50) / 30) * 30
    for (let i = 0; i < PORTAL_COUNT; i++) {
      const si = basePort + i * 30
      const cx = trackCenterX(si)
      const cy = trackElevation(si)
      const yaw = Math.atan(trackSlopeX(si))
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw)
      for (let side = 0; side < 2; side++) {
        const px = side === 0 ? -7.4 : 3.0
        dummy.position.set(cx + px * cosY, cy + 3.5, -si - px * sinY)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        portalPostMesh.setMatrixAt(i * 2 + side, dummy.matrix)
      }
      dummy.position.set(cx - 2.2 * cosY, cy + 6.6, -si + 2.2 * sinY)
      dummy.rotation.set(0, yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      portalBeamMesh.setMatrixAt(i, dummy.matrix)
    }
    portalPostMesh.instanceMatrix.needsUpdate = true
    portalBeamMesh.instanceMatrix.needsUpdate = true

    const baseBldg = Math.floor((trainS - 60) / 14)
    for (let i = 0; i < BLDG_COUNT; i++) {
      const slot = baseBldg + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 14
      if (si > TAMA_BRIDGE_START - 24 && si < TAMA_BRIDGE_END + 24) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        bldgMesh.setMatrixAt(i, dummy.matrix)
        beaconMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      const hHash = Math.abs(Math.sin(slot * 12.9898 + side * 78.233) * 43758.5453) % 1
      const wHash = Math.abs(Math.sin(slot * 39.346 + side * 11.135) * 23421.631) % 1
      const urbanBoost = si > 4300 ? 1.95 : si > 900 && si < 1450 ? 1.45 : 1.05
      const bh = (12 + hHash * 32) * urbanBoost
      const bw = 10 + wHash * 12
      const bd = 11 + hHash * 9
      const cx = trackCenterX(si)
      const distOut = side > 0 ? 20 + wHash * 26 : -(24 + wHash * 26)

      dummy.position.set(cx + distOut, bh * 0.5 - 4.2, -si)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(bw, bh, bd)
      dummy.updateMatrix()
      bldgMesh.setMatrixAt(i, dummy.matrix)

      if (bh > 38) {
        dummy.position.set(cx + distOut, bh - 3.6, -si)
        dummy.scale.set(1, 1, 1)
      } else dummy.scale.set(0, 0, 0)
      dummy.updateMatrix()
      beaconMesh.setMatrixAt(i, dummy.matrix)
    }
    bldgMesh.instanceMatrix.needsUpdate = true
    beaconMesh.instanceMatrix.needsUpdate = true
  }

  let prev = performance.now()
  let lastClockUpdate = 0
  let lastLcdUpdate = 0

  function frame(now: number) {
    const rawDt = Math.min(0.06, Math.max(0, (now - prev) * 0.001))
    prev = now
    const dt = paused ? 0 : rawDt * simSpeed

    const targetSt = ROUTE_STATIONS[Math.min(nextIdx, ROUTE_STATIONS.length - 1)]
    const prevSt = ROUTE_STATIONS[Math.max(0, nextIdx - 1)]
    const distToStop = targetSt.km - s
    const limitKmh = speedLimitAt(s, targetSt.km)
    const speedKmh = v * 3.6
    const grade = trackGradePermille(s)
    const stopCurveKmh = distToStop <= 1 ? 0 : Math.min(limitKmh, Math.sqrt(Math.max(0, distToStop) * 1.35) * 3.6)

    if (autoRide && !routeComplete && dt > 0) {
      if (doorsOpen) {
        dwellTimer += dt
        notch = -3
        if (dwellTimer > 2.6) {
          dwellTimer = 0
          toggleDoors()
        }
      } else if (distToStop <= 0.45 && v < 1.2) {
        v = 0
        s = targetSt.km
        notch = -4
        toggleDoors()
      } else if (speedKmh > stopCurveKmh + 2.5) {
        const over = speedKmh - stopCurveKmh
        notch = over > 14 ? -6 : over > 7 ? -4 : -2
      } else if (speedKmh < stopCurveKmh - 4 && distToStop > 18) {
        notch = stopCurveKmh - speedKmh > 18 ? 4 : 2
      } else notch = 0
    }

    if (dt > 0) {
      let accel = 0
      if (doorsOpen) accel = v > 0 ? -1.8 : 0
      else if (notch > 0) {
        const powerTable = [0, 0.34, 0.56, 0.78, 0.96]
        accel = powerTable[notch] * Math.max(0.25, 1 - (speedKmh / 135) * 0.7)
      } else if (notch < 0) {
        const brakeTable = [0, 0.18, 0.34, 0.52, 0.72, 0.92, 1.12, 1.32, 1.75]
        accel = -brakeTable[-notch]
      }
      if (!autoRide && brakeAssist && !doorsOpen && notch < 0 && distToStop > -2 && distToStop < 160 && v > 0.2) {
        const idealDecel = (v * v) / Math.max(1, 2 * distToStop)
        accel = T.MathUtils.lerp(accel, -Math.min(1.45, idealDecel), 0.35)
      }
      const drag = 0.012 + 0.00018 * v * v + grade * 0.0098
      v = v > 0 || accel > drag ? Math.max(0, Math.min(115 / 3.6, v + (accel - drag) * dt)) : 0
      s = Math.min(ROUTE_TOTAL_M + 15, s + v * dt)

      oncomingS -= (26 + simSpeed * 2) * dt
      if (oncomingS < s - 180) oncomingS = s + 480 + Math.random() * 240
    }

    const cx = trackCenterX(s)
    const cy = trackElevation(s)
    const yaw = Math.atan(trackSlopeX(s))
    const sinY = Math.sin(yaw), cosY = Math.cos(yaw)

    playerTrain.position.set(cx, cy, -s)
    playerTrain.rotation.y = yaw

    cabRig.leverPivot.rotation.x = T.MathUtils.lerp(cabRig.leverPivot.rotation.x, -notch * 0.09, 0.22)
    cabRig.wiperPivot.rotation.z = -0.52 + Math.sin(now * 0.0018) * (v > 2 ? 0.015 : 0)

    skyDome.position.set(cx, cy, -s)
    ground.position.set(cx, -4.2, -s)
    headlight.position.set(cx - 12 * sinY, cy + 2.6, -s - 12 * cosY)

    const ocx = trackCenterX(oncomingS)
    const ocy = trackElevation(oncomingS)
    const oyaw = Math.atan(trackSlopeX(oncomingS))
    oncoming.position.set(ocx - 4.2 * Math.cos(oyaw), ocy, -oncomingS + 4.2 * Math.sin(oyaw))
    oncoming.rotation.y = oyaw

    lookYaw = T.MathUtils.lerp(lookYaw, targetLookYaw, 0.16)
    lookPitch = T.MathUtils.lerp(lookPitch, targetLookPitch, 0.16)

    // Helper: local train offset (lx, ly, lz) -> world space
    const placeLocal = (lx: number, ly: number, lz: number) => {
      camera.position.set(cx + lx * cosY + lz * sinY, cy + ly, -s - lx * sinY + lz * cosY)
    }

    const sway = Math.sin(s * 0.28) * Math.min(0.015, v * 0.0006)
    if (view === 'cab') {
      // Exact tokyo-subway-sim cab framing: left radio wall + multi-pane windshield + BOTH recessed LCDs + MasCon + clipboard
      placeLocal(-0.24 + sway, 2.52, 1.84)
      camera.rotation.set(-0.18 + lookPitch, yaw + lookYaw, 0, 'YXZ')
    } else if (view === 'interior') {
      // Passenger car interior (standing in aisle or sitting on left bench)
      const lx = sitting ? -0.92 : sway
      const ly = sitting ? 1.98 : 2.38
      const lz = sitting ? 12.2 : 14.8
      placeLocal(lx, ly, lz)
      camera.rotation.set(-0.04 + lookPitch, yaw + (sitting ? -0.45 : 0) + lookYaw, 0, 'YXZ')
    } else if (view === 'window') {
      // Seated window view looking diagonally out at platforms & skyline
      placeLocal(-0.55, 2.15, 11.8)
      camera.rotation.set(-0.03 + lookPitch, yaw - 1.15 + lookYaw, 0, 'YXZ')
    } else if (view === 'exterior') {
      // Exact tokyo-subway-sim 3/4 Front-Left Track-Level Hero Shot!
      placeLocal(-5.2, 2.45, -13.2)
      camera.lookAt(cx + 0.6 * cosY + 14 * sinY, cy + 2.0, -s - 0.6 * sinY + 14 * cosY)
    } else {
      // 5 Front: clean unobstructed railfan view
      placeLocal(sway, 2.38, -0.25)
      camera.rotation.set(-0.03 + lookPitch, yaw + lookYaw, 0, 'YXZ')
    }

    updateScenery(s)
    audio.update(speedKmh, notch, s)

    if (now - lastLcdUpdate > 66) {
      lastLcdUpdate = now
      displays.update({ speedKmh, limitKmh, notch, doorsOpen, nextStation: targetSt, distToStop, autoRide })
      if (!elRouteModal.hidden) renderRouteModal()
    }

    // Update exact tokyo-subway-sim HUD
    const atStation = doorsOpen && Math.abs(s - prevSt.km) < 12
    elStVerb.textContent = atStation ? 'At' : 'Next'
    elNextName.textContent = atStation ? prevSt.en : targetSt.en
    elNextCode.textContent = atStation ? prevSt.code : targetSt.code
    elDist.textContent = atStation
      ? `Next · ${targetSt.en}`
      : distToStop >= 1000
      ? `${(distToStop / 1000).toFixed(2)} km`
      : `${Math.round(distToStop)} m`

    // Animated SVG 240° speedometer arc (total arc length = 216)
    const arcFrac = Math.min(1, speedKmh / 120)
    elArcFill.setAttribute('stroke-dashoffset', String((216 * (1 - arcFrac)).toFixed(1)))
    elArcFill.setAttribute('stroke', speedKmh > limitKmh + 2 ? '#ef4444' : '#f5a623')

    elSpeed.textContent = String(Math.round(speedKmh))
    elSpeed.classList.toggle('over', speedKmh > limitKmh + 2)
    elLimit.textContent = String(limitKmh)
    elNotch.textContent = notch === -8 ? 'EB' : notch < 0 ? `B${-notch}` : notch === 0 ? 'N' : `P${notch}`
    elNotch.dataset.state = notch === -8 ? 'eb' : notch < 0 ? 'brake' : notch > 0 ? 'power' : 'coast'
    elNotchSub.textContent = notch === -8 ? 'Emerg.' : notch < 0 ? 'Brake' : notch > 0 ? 'Power' : 'Coast'
    elTarget.textContent = `${Math.round(stopCurveKmh)} km/h`
    const estBrakeM = v > 0.2 ? (v * v) / (2 * 0.92) : 0
    elBraking.textContent = `${Math.round(estBrakeM)} m`

    elStatusDot.className = doorsOpen ? 'drv-dot' : 'drv-dot amber'
    elStatusText.textContent = doorsOpen ? 'Doors open · right' : autoRide ? 'Auto-Ride' : 'Manual'

    elDoorsBtn.disabled = v > 0.25
    elDoorsBtn.textContent = doorsOpen ? 'Close doors' : v > 0.25 ? 'Doors locked' : 'Open doors'
    elDoorsBtn.setAttribute('aria-pressed', String(doorsOpen))

    // Prompt pill
    if (routeComplete) {
      elPromptText.textContent = `Arrived at Tōkyō! ${stopGradeText}`
      elPromptKey.textContent = 'G'
    } else if (stopGradeText) {
      elPromptText.textContent = `${stopGradeText} · Close doors`
      elPromptKey.textContent = 'Space'
    } else if (doorsOpen) {
      elPromptText.textContent = 'Close the doors to depart'
      elPromptKey.textContent = 'Space'
    } else if (v < 0.2 && Math.abs(distToStop) <= 6) {
      elPromptText.textContent = `Stopped (${distToStop >= 0 ? '-' : '+'}${Math.abs(distToStop).toFixed(2)} m) · Open doors`
      elPromptKey.textContent = 'Space'
    } else if (distToStop < 180) {
      elPromptText.textContent = `Approaching ${targetSt.en} · Stop at 停 STOP (${Math.round(distToStop)} m)`
      elPromptKey.textContent = 'S'
    } else {
      elPromptText.textContent = autoRide ? `Riding to ${targetSt.en} · Press L for elevation` : 'Drag to look · Press L for elevation'
      elPromptKey.textContent = 'L'
    }

    if (now - lastClockUpdate > 500) {
      lastClockUpdate = now
      const jst = new Date(Date.now() + 9 * 3600 * 1000)
      elClock.textContent = jst.toISOString().slice(11, 19)
    }

    renderer.render(scene, camera)
    requestAnimationFrame(frame)
  }

  document.body.classList.add('ready', 'drive-mode')
  requestAnimationFrame(frame)
}
