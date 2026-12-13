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
  createClipboardTexture,
  createConcreteTexture,
  createPlatformTileTexture,
  createSkyTexture,
  createStationSignMat,
  createStopMarkerMat,
  createTrainSideEmissiveTexture,
  createTrainSideTexture,
} from './driveTextures'

type CameraView = 'cab' | 'front' | 'chase'
type DriveTime = 'day' | 'sunset' | 'night'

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

  // Main platform slab & coping edge
  const deck = new T.Mesh(new T.BoxGeometry(7.2, 1.15, len), deckMat)
  deck.position.set(5.3, 0.45, midZ)
  g.add(deck)

  const wall = new T.Mesh(new T.BoxGeometry(0.28, 1.1, len), concreteMat)
  wall.position.set(1.72, 0.45, midZ)
  g.add(wall)

  // Yellow tactile strip
  const tactile = new T.Mesh(new T.BoxGeometry(0.34, 0.025, len), tactileMat)
  tactile.position.set(2.38, 1.04, midZ)
  g.add(tactile)

  // Platform Screen Doors (with glass top + metallic frame + line stripe) or Open Edge Safety Line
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

  // Canopy roof, steel fascia, longitudinal fluorescent light bars & pillars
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

  // Overhead illuminated station signs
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

  // Iconic 停 STOP sign right at z = 0 with glowing green approach indicator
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
  const maskMat = new T.MeshStandardMaterial({ color: 0x161c22, roughness: 0.2, metalness: 0.6 })
  const stripeMat = new T.MeshStandardMaterial({
    color: livery === 'shonan' ? 0xf68b1e : 0x00a9e0,
    roughness: 0.38,
    metalness: 0.25,
  })
  const greenStripeMat = new T.MeshStandardMaterial({ color: 0x008c45, roughness: 0.38, metalness: 0.25 })
  const hlMat = new T.MeshBasicMaterial({ color: 0xfff8de })
  const tlMat = new T.MeshBasicMaterial({ color: 0xe82a1a })

  // BoxGeometry material order: [+x, -x, +y, -y, +z, -z]
  const carMats = [sideMat, sideMat, roofMat, underMat, faceMat, faceMat]

  for (let i = 0; i < 6; i++) {
    const cz = forwardDir * (10 + i * 20.3)
    const car = new T.Mesh(new T.BoxGeometry(2.88, 2.86, 19.6), carMats)
    car.position.set(0, 1.92, cz)
    g.add(car)

    // Underbody bogie skirt
    const under = new T.Mesh(new T.BoxGeometry(2.54, 0.52, 18.8), underMat)
    under.position.set(0, 0.38, cz)
    g.add(under)

    // Rooftop AC unit
    const ac = new T.Mesh(new T.BoxGeometry(1.75, 0.26, 4.8), roofMat)
    ac.position.set(0, 3.45, cz)
    g.add(ac)

    // Gangway connector between cars
    if (i < 5) {
      const gang = new T.Mesh(new T.BoxGeometry(1.85, 2.3, 0.75), underMat)
      gang.position.set(0, 1.85, cz + forwardDir * 10.15)
      g.add(gang)
    }

    // Pantograph on cars 2 & 5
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

  // Sculpted Lead Nose & Rear End
  for (const isLead of [true, false]) {
    const zEnd = isLead ? forwardDir * 0.18 : forwardDir * (10 + 5 * 20.3 + 9.85)
    const dir = isLead ? -forwardDir : forwardDir
    const mask = new T.Mesh(new T.BoxGeometry(2.68, 1.62, 0.12), maskMat)
    mask.position.set(0, 2.28, zEnd + dir * 0.04)
    g.add(mask)
    const band = new T.Mesh(new T.BoxGeometry(2.74, 0.34, 0.12), stripeMat)
    band.position.set(0, 1.12, zEnd + dir * 0.05)
    g.add(band)
    if (livery === 'shonan') {
      const gBand = new T.Mesh(new T.BoxGeometry(2.74, 0.12, 0.13), greenStripeMat)
      gBand.position.set(0, 1.32, zEnd + dir * 0.05)
      g.add(gBand)
    }
    for (const sx of [-0.96, 0.96]) {
      const lamp = new T.Mesh(new T.BoxGeometry(0.32, 0.14, 0.08), isLead ? hlMat : tlMat)
      lamp.position.set(sx, 2.94, zEnd + dir * 0.09)
      g.add(lamp)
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
  const camera = new T.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.08, 560)

  // Sky Dome (smooth gradient + clouds + stars per time of day)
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

  // Dynamic headlight point light illuminating rails/platforms ahead of the train
  const headlight = new T.PointLight(0xfff1d0, TIME_PALETTES[driveTime].headlightInt, 75, 1.4)
  scene.add(headlight)

  // Shared Procedural PBR Textures
  const ballastTex = createBallastTexture()
  const concreteTex = createConcreteTexture()
  const platformTileTex = createPlatformTileTexture()
  const facadeTex = createBuildingFacadeTextures(true)

  // Ground plane
  const ground = new T.Mesh(
    new T.PlaneGeometry(1400, 1400),
    new T.MeshStandardMaterial({ color: 0x262c32, roughness: 0.95 })
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -4.2
  scene.add(ground)

  // Tama River shimmering water (1480m .. 1860m)
  const river = new T.Mesh(
    new T.PlaneGeometry(420, TAMA_BRIDGE_END - TAMA_BRIDGE_START + 60),
    new T.MeshStandardMaterial({ color: 0x1e4c70, roughness: 0.18, metalness: 0.55 })
  )
  river.rotation.x = -Math.PI / 2
  const bridgeMid = (TAMA_BRIDGE_START + TAMA_BRIDGE_END) * 0.5
  river.position.set(trackCenterX(bridgeMid), -2.4, -bridgeMid)
  scene.add(river)

  // Detailed Tama River Warren Steel Truss Bridge (多摩川橋梁)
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
    // Concrete river pier under each span joint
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

  // Tokyo Tower landmark near Shimbashi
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

  // All 7 detailed stations along Tsurumi -> Tokyo
  for (const st of ROUTE_STATIONS) {
    scene.add(buildDetailedStation(st, platformTileTex, concreteTex))
  }

  // --- Recycled PBR Track, Viaduct Parapets, Catenary Wires & Textured Cityscape ---
  const SLAB_COUNT = 54
  const SLAB_LEN = 10
  const slabMesh = new T.InstancedMesh(
    new T.BoxGeometry(10.0, 0.56, SLAB_LEN + 0.25),
    new T.MeshStandardMaterial({ map: ballastTex, roughness: 0.92, metalness: 0.04 }),
    SLAB_COUNT
  )
  slabMesh.frustumCulled = false
  scene.add(slabMesh)

  // Concrete viaduct sidewalls flanking the double tracks
  const wallMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.42, 1.35, SLAB_LEN + 0.25),
    new T.MeshStandardMaterial({ map: concreteTex, roughness: 0.84, metalness: 0.05 }),
    SLAB_COUNT * 2
  )
  wallMesh.frustumCulled = false
  scene.add(wallMesh)

  // Specular metallic steel rails (4 rails = 2 tracks)
  const railMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.085, 0.15, SLAB_LEN + 0.25),
    new T.MeshStandardMaterial({ color: 0xc2c8cc, roughness: 0.24, metalness: 0.88 }),
    SLAB_COUNT * 4
  )
  railMesh.frustumCulled = false
  scene.add(railMesh)

  // Overhead contact & messenger wires (4 continuous segmented wires!)
  const wireMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.032, 0.032, SLAB_LEN + 0.25),
    new T.MeshBasicMaterial({ color: 0x1e2226 }),
    SLAB_COUNT * 4
  )
  wireMesh.frustumCulled = false
  scene.add(wireMesh)

  // Sleepers
  const SLEEPER_COUNT = 260
  const sleeperMesh = new T.InstancedMesh(
    new T.BoxGeometry(2.15, 0.13, 0.26),
    new T.MeshStandardMaterial({ color: 0x4b463f, roughness: 0.9 }),
    SLEEPER_COUNT * 2
  )
  sleeperMesh.frustumCulled = false
  scene.add(sleeperMesh)

  // Catenary Portals (every 30m)
  const PORTAL_COUNT = 18
  const portalSteel = new T.MeshStandardMaterial({ color: 0x737b80, roughness: 0.45, metalness: 0.6 })
  const portalPostMesh = new T.InstancedMesh(new T.BoxGeometry(0.28, 7.4, 0.28), portalSteel, PORTAL_COUNT * 2)
  portalPostMesh.frustumCulled = false
  scene.add(portalPostMesh)
  const portalBeamMesh = new T.InstancedMesh(new T.BoxGeometry(10.8, 0.36, 0.3), portalSteel, PORTAL_COUNT)
  portalBeamMesh.frustumCulled = false
  scene.add(portalBeamMesh)

  // Textured Japanese Cityscape Buildings + Red Rooftop Beacons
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

  // --- Player Train: Detailed 6-Car E233 Exterior + High-Detail 3D Cab Interior ---
  const playerTrain = new T.Group()
  scene.add(playerTrain)

  const exteriorGroup = buildTrainConsist('shonan', 1)
  playerTrain.add(exteriorGroup)

  // Detailed 3D E233 Cab Interior (visible in Cab View)
  const cabGroup = new T.Group()
  playerTrain.add(cabGroup)

  const cabShellMat = new T.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.55, metalness: 0.35 })
  const cabConsoleMat = new T.MeshStandardMaterial({ color: 0x2a333c, roughness: 0.42, metalness: 0.45 })
  const cabMetalMat = new T.MeshStandardMaterial({ color: 0x9aa4ac, roughness: 0.25, metalness: 0.85 })
  const cabGripMat = new T.MeshStandardMaterial({ color: 0x111518, roughness: 0.65, metalness: 0.15 })
  const cabRoofMat = new T.MeshStandardMaterial({ color: 0x262d34, roughness: 0.72 })

  // Lower curved/beveled dashboard desk & instrument hood (framed clearly above bottom HUD!)
  const deskMain = new T.Mesh(new T.BoxGeometry(2.74, 0.56, 1.05), cabConsoleMat)
  deskMain.position.set(0, 1.56, 0.62)
  cabGroup.add(deskMain)

  const deskSlope = new T.Mesh(new T.BoxGeometry(2.68, 0.28, 0.72), cabShellMat)
  deskSlope.position.set(0, 1.88, 0.54)
  deskSlope.rotation.x = 0.28
  cabGroup.add(deskSlope)

  // Angled instrument binnacle hood housing the 2 live LCD displays
  const hood = new T.Mesh(new T.BoxGeometry(1.18, 0.36, 0.36), cabShellMat)
  hood.position.set(-0.42, 2.08, 0.56)
  hood.rotation.x = -0.22
  cabGroup.add(hood)

  // LIVE LEFT LCD (Analog Speedometer + ATS + Notch Bar)
  const leftLcdMat = new T.MeshBasicMaterial({ map: displays.leftTex })
  const leftLcd = new T.Mesh(new T.PlaneGeometry(0.46, 0.34), leftLcdMat)
  leftLcd.position.set(-0.67, 2.08, 0.75)
  leftLcd.rotation.x = -0.22
  cabGroup.add(leftLcd)

  // LIVE RIGHT LCD (TIMS Train Status + 6-Car Door Diagram)
  const rightLcdMat = new T.MeshBasicMaterial({ map: displays.rightTex })
  const rightLcd = new T.Mesh(new T.PlaneGeometry(0.46, 0.34), rightLcdMat)
  rightLcd.position.set(-0.16, 2.08, 0.75)
  rightLcd.rotation.x = -0.22
  cabGroup.add(rightLcd)

  // Left-side driver switch panel + illuminated status LEDs
  const switchPanel = new T.Mesh(new T.BoxGeometry(0.32, 0.22, 0.55), cabConsoleMat)
  switchPanel.position.set(-1.12, 1.94, 0.88)
  cabGroup.add(switchPanel)
  for (let i = 0; i < 4; i++) {
    const led = new T.Mesh(
      new T.BoxGeometry(0.032, 0.02, 0.032),
      new T.MeshBasicMaterial({ color: i === 0 ? 0x2ecc71 : i === 1 ? 0x00a9e0 : 0xff9f43 })
    )
    led.position.set(-1.12, 2.06, 0.72 + i * 0.09)
    cabGroup.add(led)
  }

  // Driver's timetable clipboard (運転時刻表) on the center-right console
  const clipBoard = new T.Mesh(
    new T.BoxGeometry(0.24, 0.32, 0.018),
    new T.MeshStandardMaterial({ map: createClipboardTexture(), roughness: 0.65 })
  )
  clipBoard.position.set(0.34, 2.08, 0.64)
  clipBoard.rotation.set(-0.48, -0.18, 0)
  cabGroup.add(clipBoard)

  // Sculpted Master Controller (MasCon) housing + detent plate + tilting lever
  const masconBase = new T.Mesh(new T.BoxGeometry(0.26, 0.24, 0.34), cabShellMat)
  masconBase.position.set(-0.90, 1.94, 0.92)
  cabGroup.add(masconBase)
  const detentPlate = new T.Mesh(new T.BoxGeometry(0.08, 0.02, 0.28), cabMetalMat)
  detentPlate.position.set(-0.90, 2.07, 0.92)
  cabGroup.add(detentPlate)

  const leverPivot = new T.Group()
  leverPivot.position.set(-0.90, 2.02, 0.92)
  cabGroup.add(leverPivot)
  const leverArm = new T.Mesh(new T.CylinderGeometry(0.016, 0.02, 0.24, 10), cabMetalMat)
  leverArm.position.set(0, 0.12, 0)
  leverPivot.add(leverArm)
  const leverHandle = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.18, 12), cabGripMat)
  leverHandle.rotation.z = Math.PI / 2
  leverHandle.position.set(0, 0.24, 0)
  leverPivot.add(leverHandle)

  // Windshield pillars, roof header, sun visor & animated wiper
  for (const [px, w] of [[-1.32, 0.18], [0.16, 0.07], [1.32, 0.18]] as const) {
    const pil = new T.Mesh(new T.BoxGeometry(w, 1.56, 0.14), cabShellMat)
    pil.position.set(px, 2.52, 0.26)
    pil.rotation.x = 0.12
    cabGroup.add(pil)
  }
  const cabTop = new T.Mesh(new T.BoxGeometry(2.84, 0.36, 1.45), cabRoofMat)
  cabTop.position.set(0, 3.24, 0.86)
  cabGroup.add(cabTop)
  const visor = new T.Mesh(
    new T.BoxGeometry(1.12, 0.22, 0.02),
    new T.MeshStandardMaterial({ color: 0x0b1620, transparent: true, opacity: 0.62, roughness: 0.2 })
  )
  visor.position.set(-0.52, 3.04, 0.34)
  visor.rotation.x = 0.25
  cabGroup.add(visor)

  // Windshield wiper pivot
  const wiperPivot = new T.Group()
  wiperPivot.position.set(-0.56, 1.86, 0.18)
  cabGroup.add(wiperPivot)
  const wiperArm = new T.Mesh(new T.BoxGeometry(0.022, 0.62, 0.02), cabGripMat)
  wiperArm.position.set(0, 0.31, 0)
  wiperPivot.add(wiperArm)

  // Subtle cab interior ambient light so dashboard details stay crisp at night
  const cabLight = new T.PointLight(0xd8ecff, 0.45, 3.2)
  cabLight.position.set(-0.35, 2.85, 0.95)
  cabGroup.add(cabLight)

  // --- Detailed Oncoming Passing Train (Keihin-Tōhoku E233-1000) ---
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
  let dwellTimer = 0
  let stopGradeText = ''
  let routeComplete = false
  let oncomingS = 540

  // Smooth mouse-drag look offsets (like tokyo-subway-sim!)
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
    targetLookYaw = T.MathUtils.clamp(targetLookYaw - (e.clientX - lastX) * 0.0032, -0.85, 0.85)
    targetLookPitch = T.MathUtils.clamp(targetLookPitch - (e.clientY - lastY) * 0.0028, -0.45, 0.45)
    lastX = e.clientX
    lastY = e.clientY
  })
  window.addEventListener('pointerup', () => { dragging = false })

  // --- HUD References ---
  const elNextName = document.getElementById('drvNextName')!
  const elNextCode = document.getElementById('drvNextCode')!
  const elDist = document.getElementById('drvDist')!
  const elGrade = document.getElementById('drvGrade')!
  const elProgress = document.getElementById('drvProgressFill')!
  const elSpeed = document.getElementById('drvSpeed')!
  const elLimit = document.getElementById('drvLimit')!
  const elNotch = document.getElementById('drvNotch')!
  const elTarget = document.getElementById('drvTarget')!
  const elBraking = document.getElementById('drvBraking')!
  const elPrompt = document.getElementById('drvPrompt')!
  const elClock = document.getElementById('drvClock')!
  const elDoorsBtn = document.getElementById('drvDoorsBtn') as HTMLButtonElement
  const elAutoBtn = document.getElementById('drvAutoBtn') as HTMLButtonElement
  const elAssistBtn = document.getElementById('drvAssistBtn') as HTMLButtonElement
  const elSimSpeedBtn = document.getElementById('drvSimSpeedBtn') as HTMLButtonElement
  const elTimeBtn = document.getElementById('drvTimeBtn') as HTMLButtonElement
  const elMuteBtn = document.getElementById('drvMuteBtn') as HTMLButtonElement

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
    cabGroup.visible = view === 'cab'
    exteriorGroup.visible = view === 'chase'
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
  document.getElementById('drvPowerBtn')!.onclick = () => setNotch(notch + 1)
  document.getElementById('drvBrakeBtn')!.onclick = () => setNotch(notch - 1)
  document.getElementById('drvCoastBtn')!.onclick = () => setNotch(0)
  document.getElementById('drvEbBtn')!.onclick = () => setNotch(-8)
  document.getElementById('drvHornBtn')!.onclick = () => { audio.start(); audio.playHorn() }
  elDoorsBtn.onclick = toggleDoors
  elAutoBtn.onclick = () => {
    audio.start()
    autoRide = !autoRide
    elAutoBtn.setAttribute('aria-pressed', String(autoRide))
    elAutoBtn.textContent = autoRide ? 'Auto-Ride: ON' : 'Manual Drive'
  }
  elAssistBtn.onclick = () => {
    brakeAssist = !brakeAssist
    elAssistBtn.setAttribute('aria-pressed', String(brakeAssist))
  }
  elSimSpeedBtn.onclick = () => {
    simSpeed = simSpeed === 1 ? 2 : simSpeed === 2 ? 4 : 1
    elSimSpeedBtn.textContent = `${simSpeed}×`
  }
  elTimeBtn.onclick = () => {
    setDriveTime(driveTime === 'day' ? 'sunset' : driveTime === 'sunset' ? 'night' : 'day')
  }
  elMuteBtn.onclick = () => {
    audio.start()
    const muted = audio.toggleMute()
    elMuteBtn.setAttribute('aria-pressed', String(muted))
    elMuteBtn.textContent = muted ? 'Muted' : 'Sound'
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
    else if (e.code === 'KeyH') { audio.start(); audio.playHorn() }
    else if (e.code === 'KeyT') { elTimeBtn.click() }
    else if (e.code === 'KeyM') { elMuteBtn.click() }
    else if (e.code === 'KeyP') { paused = !paused }
    else if (e.code === 'KeyR') { targetLookYaw = 0; targetLookPitch = 0 }
    else if (e.code === 'KeyV') { setView(view === 'cab' ? 'front' : view === 'front' ? 'chase' : 'cab') }
    else if (e.code === 'Digit1') { setView('cab') }
    else if (e.code === 'Digit2') { setView('front') }
    else if (e.code === 'Digit3') { setView('chase') }
    else if (e.code === 'KeyG' || e.code === 'Escape') { document.getElementById('drvMenuBtn')!.click() }
  })

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight, false)
  })

  const dummy = new T.Object3D()
  function updateScenery(trainS: number) {
    const baseSlab = Math.floor((trainS - 80) / SLAB_LEN) * SLAB_LEN
    let railIdx = 0
    let wireIdx = 0
    let wallIdx = 0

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

      // Hide viaduct walls at station platforms and Tama bridge
      const nearStation = ROUTE_STATIONS.some(st => si > st.km - 30 && si < st.km + st.platformLen + 10)
      const onBridge = si > TAMA_BRIDGE_START - 12 && si < TAMA_BRIDGE_END + 12
      for (const wx of [-7.1, 2.9]) {
        const hideRight = wx > 0 && nearStation
        if (hideRight || onBridge) {
          dummy.scale.set(0, 0, 0)
        } else {
          dummy.position.set(cx + wx * cosY, cy + 0.32, -si - wx * sinY)
          dummy.rotation.set(0, yaw, 0)
          dummy.scale.set(1, 1, 1)
        }
        dummy.updateMatrix()
        wallMesh.setMatrixAt(wallIdx++, dummy.matrix)
      }

      // 4 specular steel rails
      for (const rx of [-0.54, 0.54, -4.74, -3.66]) {
        dummy.position.set(cx + rx * cosY, cy + 0.08, -si - rx * sinY)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        railMesh.setMatrixAt(railIdx++, dummy.matrix)
      }

      // 4 overhead catenary wires (contact @ 5.05m & messenger @ 5.85m for both tracks)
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

    // Sleepers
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

    // Catenary Portals every 30m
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

    // Textured Tokyo / Kawasaki Cityscape Buildings + Rooftop Aviation Beacons
    const baseBldg = Math.floor((trainS - 60) / 14)
    for (let i = 0; i < BLDG_COUNT; i++) {
      const slot = baseBldg + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 14
      const inRiver = si > TAMA_BRIDGE_START - 24 && si < TAMA_BRIDGE_END + 24
      if (inRiver) {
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

      // Red aviation warning beacon on tall towers
      if (bh > 38) {
        dummy.position.set(cx + distOut, bh - 3.6, -si)
        dummy.scale.set(1, 1, 1)
      } else {
        dummy.scale.set(0, 0, 0)
      }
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
    const distToStop = targetSt.km - s
    const limitKmh = speedLimitAt(s, targetSt.km)
    const speedKmh = v * 3.6
    const grade = trackGradePermille(s)
    const stopCurveKmh = distToStop <= 1 ? 0 : Math.min(limitKmh, Math.sqrt(Math.max(0, distToStop) * 1.35) * 3.6)

    // Auto-Ride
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
      } else {
        notch = 0
      }
    }

    // Physics
    if (dt > 0) {
      let accel = 0
      if (doorsOpen) {
        accel = v > 0 ? -1.8 : 0
      } else if (notch > 0) {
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

    // Animate MasCon handle & subtle parked wiper
    leverPivot.rotation.x = T.MathUtils.lerp(leverPivot.rotation.x, -notch * 0.09, 0.22)
    wiperPivot.rotation.z = -0.35 + Math.sin(now * 0.0018) * (v > 2 ? 0.02 : 0)

    // Move sky dome, ground, and headlight with train
    skyDome.position.set(cx, cy, -s)
    ground.position.set(cx, -4.2, -s)
    headlight.position.set(cx - 12 * sinY, cy + 2.6, -s - 12 * cosY)

    // Oncoming train
    const ocx = trackCenterX(oncomingS)
    const ocy = trackElevation(oncomingS)
    const oyaw = Math.atan(trackSlopeX(oncomingS))
    oncoming.position.set(ocx - 4.2 * Math.cos(oyaw), ocy, -oncomingS + 4.2 * Math.sin(oyaw))
    oncoming.rotation.y = oyaw

    // Smooth mouse-look damping
    lookYaw = T.MathUtils.lerp(lookYaw, targetLookYaw, 0.16)
    lookPitch = T.MathUtils.lerp(lookPitch, targetLookPitch, 0.16)

    const sway = Math.sin(s * 0.28) * Math.min(0.016, v * 0.0007)
    if (view === 'cab') {
      camera.position.set(cx + (-0.45 + sway) * cosY + 1.68 * sinY, cy + 2.48, -s - (-0.45 + sway) * sinY + 1.68 * cosY)
      camera.rotation.set(-0.145 + lookPitch, yaw + lookYaw, 0, 'YXZ')
    } else if (view === 'front') {
      camera.position.set(cx + sway * cosY - 0.15 * sinY, cy + 2.38, -s - sway * sinY - 0.15 * cosY)
      camera.rotation.set(-0.03 + lookPitch, yaw + lookYaw, 0, 'YXZ')
    } else {
      // Classic chase camera behind & slightly left of lead car showing the full 6-car E233!
      camera.position.set(cx + (-8.8) * cosY + 24 * sinY, cy + 7.2, -s - (-8.8) * sinY + 24 * cosY)
      camera.lookAt(cx - 22 * sinY, cy + 2.0, -s - 22 * cosY)
    }

    updateScenery(s)
    audio.update(speedKmh, notch, s)

    // Update live in-cab dual LCDs at ~15 Hz (super crisp & zero overhead!)
    if (now - lastLcdUpdate > 66) {
      lastLcdUpdate = now
      displays.update({ speedKmh, limitKmh, notch, doorsOpen, nextStation: targetSt, distToStop, autoRide })
    }

    // Update HUD telemetry
    elNextCode.textContent = targetSt.code
    elNextCode.style.borderColor = targetSt.accentHex
    elNextName.textContent = `${targetSt.ja} ${targetSt.en}`
    elDist.textContent = distToStop >= 1000 ? `${(distToStop / 1000).toFixed(2)} km` : `${Math.round(distToStop)} m`
    elGrade.textContent = `${grade >= 0 ? '+' : ''}${grade.toFixed(1)}‰`
    elProgress.style.width = `${Math.min(100, (s / ROUTE_TOTAL_M) * 100).toFixed(1)}%`

    elSpeed.textContent = String(Math.round(speedKmh))
    elSpeed.classList.toggle('over', speedKmh > limitKmh + 2)
    elLimit.textContent = String(limitKmh)
    elNotch.textContent = notch === -8 ? 'EB' : notch < 0 ? `B${-notch}` : notch === 0 ? 'N' : `P${notch}`
    elNotch.dataset.state = notch < 0 ? 'brake' : notch > 0 ? 'power' : 'coast'
    elTarget.textContent = `${Math.round(stopCurveKmh)} km/h`
    const estBrakeM = v > 0.2 ? (v * v) / (2 * 0.92) : 0
    elBraking.textContent = `${Math.round(estBrakeM)} m`

    elDoorsBtn.disabled = v > 0.25
    elDoorsBtn.textContent = doorsOpen ? 'Close Doors [Space]' : v > 0.25 ? 'Doors Locked' : 'Open Doors [Space]'
    elDoorsBtn.setAttribute('aria-pressed', String(doorsOpen))

    if (routeComplete) {
      elPrompt.textContent = `Arrived at Tōkyō! ${stopGradeText} · Press G for Menu`
    } else if (stopGradeText) {
      elPrompt.textContent = `${stopGradeText} · Close doors [Space] to depart`
    } else if (doorsOpen) {
      elPrompt.textContent = `Doors open (Right) · Press [Space] to close doors & depart`
    } else if (v < 0.2 && Math.abs(distToStop) <= 6) {
      elPrompt.textContent = `Stopped at ${targetSt.ja} (${distToStop >= 0 ? '-' : '+'}${Math.abs(distToStop).toFixed(2)} m) · Press [Space] to open doors`
    } else if (distToStop < -6) {
      elPrompt.textContent = `Overshot ${targetSt.ja} by ${Math.abs(distToStop).toFixed(1)} m · Continue to next station or brake`
    } else if (distToStop < 180) {
      elPrompt.textContent = `Approaching ${targetSt.ja} ${targetSt.en} · Align with 停 STOP (${Math.round(distToStop)} m)`
    } else {
      elPrompt.textContent = autoRide
        ? `Auto-Ride active · Next stop: ${targetSt.ja} ${targetSt.en}`
        : `Drag mouse to look · W/S Power & Brake · H Horn · 1-3 Camera`
    }

    if (now - lastClockUpdate > 500) {
      lastClockUpdate = now
      const jst = new Date(Date.now() + 9 * 3600 * 1000)
      elClock.textContent = `${jst.toISOString().slice(11, 19)} JST`
    }

    renderer.render(scene, camera)
    requestAnimationFrame(frame)
  }

  document.body.classList.add('ready', 'drive-mode')
  requestAnimationFrame(frame)
}
