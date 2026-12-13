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

type CameraView = 'cab' | 'front' | 'chase'
type DriveTime = 'day' | 'sunset' | 'night'

const TIME_PALETTES: Record<
  DriveTime,
  { sky: number; fog: number; sun: number; sunInt: number; hemiSky: number; hemiGnd: number; hemiInt: number; winEmissive: number }
> = {
  day: {
    sky: 0x6ea8df,
    fog: 0x9ec4e6,
    sun: 0xfff7e8,
    sunInt: 2.1,
    hemiSky: 0x9fd0ff,
    hemiGnd: 0x5c6266,
    hemiInt: 1.0,
    winEmissive: 0x111820,
  },
  sunset: {
    sky: 0xd97d48,
    fog: 0xc97b52,
    sun: 0xffa65c,
    sunInt: 2.0,
    hemiSky: 0xffb885,
    hemiGnd: 0x4a3d42,
    hemiInt: 0.85,
    winEmissive: 0xffd28a,
  },
  night: {
    sky: 0x0b1222,
    fog: 0x0f192d,
    sun: 0x6c8cc4,
    sunInt: 0.55,
    hemiSky: 0x26395e,
    hemiGnd: 0x141922,
    hemiInt: 0.55,
    winEmissive: 0xffe09c,
  },
}

function makeCanvasMat(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, emissive = false) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return emissive
    ? new T.MeshBasicMaterial({ map: tex })
    : new T.MeshLambertMaterial({ map: tex })
}

function buildStationSign(st: RouteStation) {
  return makeCanvasMat(
    512,
    160,
    c => {
      c.fillStyle = '#f2f5f0'
      c.fillRect(0, 0, 512, 160)
      c.fillStyle = '#208238'
      c.fillRect(0, 92, 512, 24)
      c.fillStyle = st.accentHex
      c.fillRect(236, 92, 40, 24)
      // Badge
      c.fillStyle = st.accentHex
      c.fillRect(22, 20, 62, 62)
      c.fillStyle = '#ffffff'
      c.fillRect(30, 28, 46, 46)
      c.fillStyle = '#121820'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '800 18px Arial'
      c.fillText(st.code.slice(0, 2), 53, 42)
      c.font = '800 22px Arial'
      c.fillText(st.code.slice(2), 53, 62)
      // Name
      c.font = '700 54px "Yu Gothic", Meiryo, sans-serif'
      c.fillText(st.ja, 266, 54)
      c.font = '700 28px Arial'
      c.fillText(st.en, 256, 138)
    },
    true
  )
}

function buildStopMarkerMat(accentHex: string) {
  return makeCanvasMat(
    128,
    192,
    c => {
      c.fillStyle = '#161a1d'
      c.fillRect(0, 0, 128, 192)
      c.fillStyle = accentHex
      c.fillRect(0, 0, 128, 22)
      c.fillStyle = '#f7f7f2'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '900 72px "Yu Gothic", sans-serif'
      c.fillText('停', 64, 86)
      c.font = '800 26px Arial'
      c.fillText('STOP', 64, 154)
    },
    true
  )
}

function buildStationMesh(st: RouteStation): T.Group {
  const g = new T.Group()
  const cx = trackCenterX(st.km)
  const cy = trackElevation(st.km)
  g.position.set(cx, cy, -st.km)
  g.rotation.y = Math.atan(trackSlopeX(st.km))

  const len = st.platformLen
  const deckMat = new T.MeshLambertMaterial({ color: 0xc8c7be })
  const sideMat = new T.MeshLambertMaterial({ color: 0x565a5e })
  const tactileMat = new T.MeshLambertMaterial({ color: 0xebb628 })
  const accentMat = new T.MeshLambertMaterial({ color: st.accentNum })
  const pillarMat = new T.MeshLambertMaterial({ color: st.isMajor ? 0x2d343c : 0xd6d7ce })
  const roofMat = new T.MeshLambertMaterial({ color: st.isMajor ? 0x454e57 : 0x7e8582 })
  const lampMat = new T.MeshBasicMaterial({ color: 0xf4fbff })

  // Platform deck sits on the right side (+X = +5.2), extending backwards from stop point (z = 0..+len)
  const midZ = len * 0.42
  const deck = new T.Mesh(new T.BoxGeometry(6.8, 1.15, len), deckMat)
  deck.position.set(5.1, 0.45, midZ)
  g.add(deck)

  const fascia = new T.Mesh(new T.BoxGeometry(0.18, 0.25, len), sideMat)
  fascia.position.set(1.72, 0.92, midZ)
  g.add(fascia)

  // Yellow tactile strip
  const tactile = new T.Mesh(new T.BoxGeometry(0.32, 0.03, len), tactileMat)
  tactile.position.set(2.35, 1.04, midZ)
  g.add(tactile)

  // Platform screen doors (Tsurumi / Kamata / Oimachi / Shimbashi / Tokyo) or open orange line (Kawasaki / Shinagawa)
  if (st.hasGates) {
    const gateBase = new T.Mesh(new T.BoxGeometry(0.18, 1.15, len - 4), new T.MeshLambertMaterial({ color: 0xd8dcd8 }))
    gateBase.position.set(1.85, 1.58, midZ)
    g.add(gateBase)
    const gateStripe = new T.Mesh(new T.BoxGeometry(0.21, 0.14, len - 4), accentMat)
    gateStripe.position.set(1.85, 1.98, midZ)
    g.add(gateStripe)
  } else {
    const safety = new T.Mesh(new T.BoxGeometry(0.18, 0.03, len), accentMat)
    safety.position.set(1.92, 1.04, midZ)
    g.add(safety)
  }

  // Canopy roof & pillars
  const roof = new T.Mesh(new T.BoxGeometry(7.4, 0.24, len * 0.88), roofMat)
  roof.position.set(5.1, 4.9, midZ)
  g.add(roof)

  const lightStrip = new T.Mesh(new T.BoxGeometry(0.35, 0.08, len * 0.84), lampMat)
  lightStrip.position.set(3.2, 4.72, midZ)
  g.add(lightStrip)

  const pillarGeo = new T.BoxGeometry(0.36, 3.85, 0.36)
  for (let z = -8; z <= len - 16; z += 18) {
    const p = new T.Mesh(pillarGeo, pillarMat)
    p.position.set(5.1, 2.95, z)
    g.add(p)
  }

  // Overhead station signs
  const signMat = buildStationSign(st)
  const signGeo = new T.BoxGeometry(2.6, 0.82, 0.14)
  for (const sz of [14, 52, 92]) {
    if (sz > len - 15) continue
    const sMesh = new T.Mesh(signGeo, signMat)
    sMesh.position.set(3.4, 3.85, sz)
    g.add(sMesh)
  }

  // Iconic 停 STOP sign right at z = 0 (exact target stopping point!)
  const stopPost = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 2.6, 6), sideMat)
  stopPost.position.set(1.85, 1.8, -0.4)
  g.add(stopPost)
  const stopBoard = new T.Mesh(new T.BoxGeometry(0.68, 0.98, 0.08), buildStopMarkerMat(st.accentHex))
  stopBoard.position.set(1.85, 2.55, -0.4)
  g.add(stopBoard)

  // Glowing green approach beacon on the stop sign
  const beacon = new T.Mesh(new T.SphereGeometry(0.11, 8, 8), new T.MeshBasicMaterial({ color: 0x38ff8c }))
  beacon.position.set(1.85, 3.18, -0.4)
  g.add(beacon)

  return g
}

export async function startDriveMode() {
  const canvas = document.querySelector('canvas')!
  const hud = document.getElementById('driveHud')!
  hud.hidden = false

  const audio = new DriveAudio()

  // Lightweight WebGPURenderer (uses shared three/webgpu bundle, 0 shadows, 0 post-FX -> 60-120 FPS!)
  const renderer = new WebGPURenderer({ canvas, antialias: true })
  await renderer.init()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.setSize(window.innerWidth, window.innerHeight, false)

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 480)

  let driveTime: DriveTime = 'day'
  const skyColor = new T.Color(TIME_PALETTES[driveTime].sky)
  scene.background = skyColor
  const fog = new T.Fog(TIME_PALETTES[driveTime].fog, 110, 440)
  scene.fog = fog

  const hemi = new T.HemisphereLight(
    TIME_PALETTES[driveTime].hemiSky,
    TIME_PALETTES[driveTime].hemiGnd,
    TIME_PALETTES[driveTime].hemiInt
  )
  scene.add(hemi)
  const sun = new T.DirectionalLight(TIME_PALETTES[driveTime].sun, TIME_PALETTES[driveTime].sunInt)
  sun.position.set(60, 95, 45)
  scene.add(sun)

  // Ground plane that tracks the train horizontally
  const groundMat = new T.MeshLambertMaterial({ color: 0x2f3539 })
  const ground = new T.Mesh(new T.PlaneGeometry(1200, 1200), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -3.8
  scene.add(ground)

  // Tama River water surface (1480m .. 1860m)
  const river = new T.Mesh(
    new T.PlaneGeometry(340, TAMA_BRIDGE_END - TAMA_BRIDGE_START + 40),
    new T.MeshLambertMaterial({ color: 0x265d85 })
  )
  river.rotation.x = -Math.PI / 2
  const bridgeMid = (TAMA_BRIDGE_START + TAMA_BRIDGE_END) * 0.5
  river.position.set(trackCenterX(bridgeMid), -2.2, -bridgeMid)
  scene.add(river)

  // Tama River Steel Truss Bridge arches (between Kawasaki and Kamata)
  const bridgeGroup = new T.Group()
  const trussMat = new T.MeshLambertMaterial({ color: 0x4e6778 })
  const spanLen = 38
  for (let s = TAMA_BRIDGE_START; s < TAMA_BRIDGE_END; s += spanLen) {
    const cx = trackCenterX(s + spanLen * 0.5)
    const cy = trackElevation(s + spanLen * 0.5)
    const yaw = Math.atan(trackSlopeX(s + spanLen * 0.5))
    const seg = new T.Group()
    seg.position.set(cx, cy, -(s + spanLen * 0.5))
    seg.rotation.y = yaw
    for (const side of [-6.4, 2.2]) {
      const topBeam = new T.Mesh(new T.BoxGeometry(0.42, 0.45, spanLen), trussMat)
      topBeam.position.set(side, 6.2, 0)
      seg.add(topBeam)
      for (let k = -1; k <= 1; k++) {
        const post = new T.Mesh(new T.BoxGeometry(0.38, 6.6, 0.38), trussMat)
        post.position.set(side, 3.0, k * 14)
        seg.add(post)
      }
    }
    // Cross bracing overhead
    const cross = new T.Mesh(new T.BoxGeometry(8.8, 0.35, 0.4), trussMat)
    cross.position.set(-2.1, 6.2, 0)
    seg.add(cross)
    bridgeGroup.add(seg)
  }
  scene.add(bridgeGroup)

  // Tokyo Tower iconic red/white silhouette near Shimbashi (5850m)
  const tower = new T.Group()
  tower.position.set(trackCenterX(5700) - 115, -3.5, -5720)
  const redMat = new T.MeshLambertMaterial({ color: 0xe03c24 })
  const whiteMat = new T.MeshLambertMaterial({ color: 0xf4f2ed })
  for (let i = 0; i < 6; i++) {
    const h = 24
    const rBot = 14 - i * 2.1
    const rTop = 14 - (i + 1) * 2.1
    const part = new T.Mesh(new T.CylinderGeometry(Math.max(0.8, rTop), rBot, h, 4), i % 2 === 0 ? redMat : whiteMat)
    part.position.y = i * h + h * 0.5
    tower.add(part)
  }
  scene.add(tower)

  // All 7 stations along Tsurumi -> Tokyo
  for (const st of ROUTE_STATIONS) {
    scene.add(buildStationMesh(st))
  }

  // --- Recycled Track & Scenery Pools (InstancedMesh -> ~10 draw calls total!) ---
  const SLAB_COUNT = 52
  const SLAB_LEN = 10
  const slabMesh = new T.InstancedMesh(
    new T.BoxGeometry(9.6, 0.5, SLAB_LEN + 0.2),
    new T.MeshLambertMaterial({ color: 0x5c5b55 }),
    SLAB_COUNT
  )
  slabMesh.frustumCulled = false
  scene.add(slabMesh)

  const RAIL_COUNT = SLAB_COUNT * 4
  const railMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.09, 0.14, SLAB_LEN + 0.25),
    new T.MeshLambertMaterial({ color: 0xadb2b5 }),
    RAIL_COUNT
  )
  railMesh.frustumCulled = false
  scene.add(railMesh)

  const SLEEPER_COUNT = 260
  const sleeperMesh = new T.InstancedMesh(
    new T.BoxGeometry(2.1, 0.12, 0.26),
    new T.MeshLambertMaterial({ color: 0x45413b }),
    SLEEPER_COUNT * 2
  )
  sleeperMesh.frustumCulled = false
  scene.add(sleeperMesh)

  // Overhead catenary portals (every 32m)
  const PORTAL_COUNT = 16
  const portalPostMesh = new T.InstancedMesh(
    new T.BoxGeometry(0.28, 7.2, 0.28),
    new T.MeshLambertMaterial({ color: 0x7a8082 }),
    PORTAL_COUNT * 2
  )
  portalPostMesh.frustumCulled = false
  scene.add(portalPostMesh)

  const portalBeamMesh = new T.InstancedMesh(
    new T.BoxGeometry(10.6, 0.34, 0.28),
    new T.MeshLambertMaterial({ color: 0x62686c }),
    PORTAL_COUNT
  )
  portalBeamMesh.frustumCulled = false
  scene.add(portalBeamMesh)

  // City skyline buildings (recycled around train)
  const BLDG_COUNT = 72
  const bldgMat = new T.MeshLambertMaterial({ color: 0x7e8790 })
  const bldgMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), bldgMat, BLDG_COUNT)
  bldgMesh.frustumCulled = false
  scene.add(bldgMesh)

  const winMat = new T.MeshBasicMaterial({ color: TIME_PALETTES[driveTime].winEmissive })
  const winMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), winMat, BLDG_COUNT)
  winMesh.frustumCulled = false
  scene.add(winMesh)

  // --- Player Train (6-car lightweight E233 exterior + 3D Cab interior) ---
  const playerTrain = new T.Group()
  scene.add(playerTrain)

  const exteriorGroup = new T.Group()
  playerTrain.add(exteriorGroup)
  const bodySilver = new T.MeshLambertMaterial({ color: 0xcad0d2 })
  const stripeBlue = new T.MeshLambertMaterial({ color: 0x00a9e0 })
  const stripeOrange = new T.MeshLambertMaterial({ color: 0xf68b1e })
  const stripeGreen = new T.MeshLambertMaterial({ color: 0x008c45 })
  const darkGlass = new T.MeshLambertMaterial({ color: 0x1e2c36 })
  const headlightMat = new T.MeshBasicMaterial({ color: 0xfff7dc })

  for (let i = 0; i < 6; i++) {
    const cz = 10 + i * 20.3
    const car = new T.Mesh(new T.BoxGeometry(2.86, 2.9, 19.6), bodySilver)
    car.position.set(0, 1.85, cz)
    exteriorGroup.add(car)
    const winBand = new T.Mesh(new T.BoxGeometry(2.9, 1.05, 18.8), darkGlass)
    winBand.position.set(0, 2.15, cz)
    exteriorGroup.add(winBand)
    const st1 = new T.Mesh(new T.BoxGeometry(2.92, 0.24, 19.65), stripeOrange)
    st1.position.set(0, 1.15, cz)
    exteriorGroup.add(st1)
    const st2 = new T.Mesh(new T.BoxGeometry(2.92, 0.14, 19.65), stripeGreen)
    st2.position.set(0, 1.34, cz)
    exteriorGroup.add(st2)
  }
  for (const sx of [-0.95, 0.95]) {
    const hl = new T.Mesh(new T.BoxGeometry(0.28, 0.14, 0.08), headlightMat)
    hl.position.set(sx, 2.8, 0.16)
    exteriorGroup.add(hl)
  }

  // 3D Cab Interior (visible in Cab View)
  const cabGroup = new T.Group()
  playerTrain.add(cabGroup)
  const cabDark = new T.MeshLambertMaterial({ color: 0x1d2329 })
  const cabConsole = new T.MeshLambertMaterial({ color: 0x2b333c })
  const cabAccent = new T.MeshBasicMaterial({ color: 0x00a9e0 })

  // Dashboard desk
  const desk = new T.Mesh(new T.BoxGeometry(2.6, 0.55, 0.95), cabConsole)
  desk.position.set(0, 1.52, 0.72)
  cabGroup.add(desk)
  // Windshield left/right/center pillars & top header
  for (const px of [-1.24, 0.12, 1.24]) {
    const pil = new T.Mesh(new T.BoxGeometry(px === 0.12 ? 0.07 : 0.16, 1.5, 0.12), cabDark)
    pil.position.set(px, 2.48, 0.32)
    cabGroup.add(pil)
  }
  const cabTop = new T.Mesh(new T.BoxGeometry(2.7, 0.38, 1.2), cabDark)
  cabTop.position.set(0, 3.22, 0.8)
  cabGroup.add(cabTop)
  // In-cab glowing monitor screen
  const screenMesh = new T.Mesh(new T.BoxGeometry(0.44, 0.24, 0.03), new T.MeshBasicMaterial({ color: 0x102838 }))
  screenMesh.position.set(-0.36, 1.88, 0.56)
  screenMesh.rotation.x = -0.32
  cabGroup.add(screenMesh)
  const screenBar = new T.Mesh(new T.BoxGeometry(0.36, 0.04, 0.04), cabAccent)
  screenBar.position.set(-0.36, 1.94, 0.55)
  cabGroup.add(screenBar)
  // Master Controller Handle (tilts forward for Power, back for Brake!)
  const leverPivot = new T.Group()
  leverPivot.position.set(-0.78, 1.82, 0.85)
  cabGroup.add(leverPivot)
  const leverStick = new T.Mesh(new T.CylinderGeometry(0.018, 0.022, 0.26, 8), new T.MeshLambertMaterial({ color: 0x9aa4ac }))
  leverStick.position.set(0, 0.13, 0)
  leverPivot.add(leverStick)
  const leverGrip = new T.Mesh(new T.BoxGeometry(0.14, 0.055, 0.055), new T.MeshLambertMaterial({ color: 0x14181c }))
  leverGrip.position.set(0, 0.26, 0)
  leverPivot.add(leverGrip)

  // --- Oncoming Passing Train on Adjacent Track (-4.2m) ---
  const oncoming = new T.Group()
  scene.add(oncoming)
  for (let i = 0; i < 6; i++) {
    const car = new T.Mesh(new T.BoxGeometry(2.84, 2.88, 19.5), bodySilver)
    car.position.set(0, 1.85, -10 - i * 20.2)
    oncoming.add(car)
    const band = new T.Mesh(new T.BoxGeometry(2.88, 0.24, 19.55), stripeBlue)
    band.position.set(0, 1.2, -10 - i * 20.2)
    oncoming.add(band)
    const win = new T.Mesh(new T.BoxGeometry(2.88, 1.0, 18.6), darkGlass)
    win.position.set(0, 2.15, -10 - i * 20.2)
    oncoming.add(win)
  }
  for (const sx of [-0.9, 0.9]) {
    const hl = new T.Mesh(new T.BoxGeometry(0.28, 0.14, 0.08), headlightMat)
    hl.position.set(sx, 2.78, -0.2)
    oncoming.add(hl)
  }

  // --- Simulation State ---
  let s = 0 // distance in meters along route (0 = Tsurumi stop line)
  let v = 0 // speed in m/s
  let notch = -3 // -8 (EB), -7..-1 (B7..B1), 0 (N), +1..+4 (P1..P4)
  let doorsOpen = true
  let nextIdx = 1 // currently at Tsurumi (0), next target is Kawasaki (1)
  let autoRide = false
  let brakeAssist = true
  let simSpeed = 1
  let paused = false
  let view: CameraView = 'cab'
  let dwellTimer = 0
  let stopGradeText = ''
  let routeComplete = false
  let oncomingS = 620

  // --- HUD Element References ---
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
    skyColor.setHex(pal.sky)
    fog.color.setHex(pal.fog)
    sun.color.setHex(pal.sun)
    sun.intensity = pal.sunInt
    hemi.color.setHex(pal.hemiSky)
    hemi.groundColor.setHex(pal.hemiGnd)
    hemi.intensity = pal.hemiInt
    winMat.color.setHex(pal.winEmissive)
    elTimeBtn.textContent = mode === 'day' ? 'Day' : mode === 'sunset' ? 'Sunset' : 'Night'
  }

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
        if (nextIdx === ROUTE_STATIONS.length - 1) {
          routeComplete = true
        } else {
          nextIdx++
        }
      }
    }
  }

  // Button bindings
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

  // Keyboard controls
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
    else if (e.code === 'KeyV') { setView(view === 'cab' ? 'front' : view === 'front' ? 'chase' : 'cab') }
    else if (e.code === 'Digit1') { setView('cab') }
    else if (e.code === 'Digit2') { setView('front') }
    else if (e.code === 'Digit3') { setView('chase') }
    else if (e.code === 'KeyG' || e.code === 'Escape') { document.getElementById('drvMenuBtn')!.click() }
  })

  // Resize handler
  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight, false)
  }
  window.addEventListener('resize', onResize)

  // Scratch transform helpers (zero per-frame allocations!)
  const dummy = new T.Object3D()
  function updateScenery(trainS: number) {
    const baseSlab = Math.floor((trainS - 80) / SLAB_LEN) * SLAB_LEN
    let railIdx = 0
    for (let i = 0; i < SLAB_COUNT; i++) {
      const si = baseSlab + i * SLAB_LEN
      const cx = trackCenterX(si)
      const cy = trackElevation(si)
      const yaw = Math.atan(trackSlopeX(si))
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw)

      dummy.position.set(cx - 2.1 * cosY, cy - 0.25, -si + 2.1 * sinY)
      dummy.rotation.set(0, yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      slabMesh.setMatrixAt(i, dummy.matrix)

      // 4 rails: active track (±0.54) and adjacent oncoming track (-4.2 ± 0.54)
      for (const rx of [-0.54, 0.54, -4.74, -3.66]) {
        dummy.position.set(cx + rx * cosY, cy + 0.07, -si - rx * sinY)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        railMesh.setMatrixAt(railIdx++, dummy.matrix)
      }
    }
    slabMesh.instanceMatrix.needsUpdate = true
    railMesh.instanceMatrix.needsUpdate = true

    // Sleepers every 1.4m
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

    // Overhead catenary portals every 32m
    const basePort = Math.floor((trainS - 50) / 32) * 32
    for (let i = 0; i < PORTAL_COUNT; i++) {
      const si = basePort + i * 32
      const cx = trackCenterX(si)
      const cy = trackElevation(si)
      const yaw = Math.atan(trackSlopeX(si))
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw)
      // Left & right poles
      for (let side = 0; side < 2; side++) {
        const px = side === 0 ? -7.2 : 2.8
        dummy.position.set(cx + px * cosY, cy + 3.4, -si - px * sinY)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        portalPostMesh.setMatrixAt(i * 2 + side, dummy.matrix)
      }
      // Top cross-beam
      dummy.position.set(cx - 2.2 * cosY, cy + 6.5, -si + 2.2 * sinY)
      dummy.rotation.set(0, yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      portalBeamMesh.setMatrixAt(i, dummy.matrix)
    }
    portalPostMesh.instanceMatrix.needsUpdate = true
    portalBeamMesh.instanceMatrix.needsUpdate = true

    // Cityscape buildings (deterministic pseudo-random by slot index, cleared over Tama River)
    const baseBldg = Math.floor((trainS - 60) / 16)
    for (let i = 0; i < BLDG_COUNT; i++) {
      const slot = baseBldg + Math.floor(i / 2)
      const side = i % 2 === 0 ? -1 : 1
      const si = slot * 16
      const inRiver = si > TAMA_BRIDGE_START - 20 && si < TAMA_BRIDGE_END + 20
      if (inRiver) {
        dummy.scale.set(0, 0, 0)
        dummy.updateMatrix()
        bldgMesh.setMatrixAt(i, dummy.matrix)
        winMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      const hHash = Math.abs(Math.sin(slot * 12.9898 + side * 78.233) * 43758.5453) % 1
      const wHash = Math.abs(Math.sin(slot * 39.346 + side * 11.135) * 23421.631) % 1
      // Taller skyscrapers as you approach Shinagawa & Tokyo!
      const urbanBoost = si > 4400 ? 1.85 : si > 950 && si < 1450 ? 1.35 : 1.0
      const bh = (10 + hHash * 28) * urbanBoost
      const bw = 9 + wHash * 10
      const bd = 10 + hHash * 8
      const cx = trackCenterX(si)
      const distOut = side > 0 ? 18 + wHash * 24 : -(22 + wHash * 24)

      dummy.position.set(cx + distOut, bh * 0.5 - 3.8, -si)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(bw, bh, bd)
      dummy.updateMatrix()
      bldgMesh.setMatrixAt(i, dummy.matrix)

      // Subtle glowing window band
      dummy.position.set(cx + distOut - side * (bw * 0.51), bh * 0.55 - 3.8, -si)
      dummy.scale.set(0.12, bh * 0.65, bd * 0.72)
      dummy.updateMatrix()
      winMesh.setMatrixAt(i, dummy.matrix)
    }
    bldgMesh.instanceMatrix.needsUpdate = true
    winMesh.instanceMatrix.needsUpdate = true
  }

  let prev = performance.now()
  let lastClockUpdate = 0

  function frame(now: number) {
    const rawDt = Math.min(0.06, Math.max(0, (now - prev) * 0.001))
    prev = now
    const dt = paused ? 0 : rawDt * simSpeed

    const targetSt = ROUTE_STATIONS[Math.min(nextIdx, ROUTE_STATIONS.length - 1)]
    const distToStop = targetSt.km - s
    const limitKmh = speedLimitAt(s, targetSt.km)
    const speedKmh = v * 3.6
    const grade = trackGradePermille(s)

    // Recommended target speed curve approaching next station
    const stopCurveKmh = distToStop <= 1 ? 0 : Math.min(limitKmh, Math.sqrt(Math.max(0, distToStop) * 1.35) * 3.6)

    // Auto-Ride autopilot
    if (autoRide && !routeComplete && dt > 0) {
      if (doorsOpen) {
        dwellTimer += dt
        notch = -3
        if (dwellTimer > 2.6) {
          dwellTimer = 0
          toggleDoors()
        }
      } else {
        if (distToStop <= 0.45 && v < 1.2) {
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
    }

    // Train longitudinal physics
    if (dt > 0) {
      let accel = 0
      if (doorsOpen) {
        // Interlock: cannot power while doors are open
        accel = v > 0 ? -1.8 : 0
      } else if (notch > 0) {
        const powerTable = [0, 0.34, 0.56, 0.78, 0.96]
        const highSpeedTaper = Math.max(0.25, 1 - (speedKmh / 135) * 0.7)
        accel = powerTable[notch] * highSpeedTaper
      } else if (notch < 0) {
        const brakeTable = [0, 0.18, 0.34, 0.52, 0.72, 0.92, 1.12, 1.32, 1.75]
        accel = -brakeTable[-notch]
      }
      // Subtle brake assist when manually braking near the stop marker
      if (!autoRide && brakeAssist && !doorsOpen && notch < 0 && distToStop > -2 && distToStop < 160 && v > 0.2) {
        const idealDecel = (v * v) / Math.max(1, 2 * distToStop)
        accel = T.MathUtils.lerp(accel, -Math.min(1.45, idealDecel), 0.35)
      }
      // Grade & rolling drag
      const drag = 0.012 + 0.00018 * v * v + grade * 0.0098
      if (v > 0 || accel > drag) {
        v = Math.max(0, Math.min(115 / 3.6, v + (accel - drag) * dt))
      } else {
        v = 0
      }
      s = Math.min(ROUTE_TOTAL_M + 15, s + v * dt)

      // Oncoming train animation
      oncomingS -= (24 + simSpeed * 2) * dt
      if (oncomingS < s - 180) oncomingS = s + 520 + Math.random() * 240
    }

    // Position player train & camera
    const cx = trackCenterX(s)
    const cy = trackElevation(s)
    const yaw = Math.atan(trackSlopeX(s))
    playerTrain.position.set(cx, cy, -s)
    playerTrain.rotation.y = yaw

    // Tilt master controller lever with notch
    leverPivot.rotation.x = T.MathUtils.lerp(leverPivot.rotation.x, -notch * 0.085, 0.22)
    screenBar.scale.x = Math.max(0.05, speedKmh / 110)

    // Position oncoming train on adjacent track (-4.2m)
    const ocx = trackCenterX(oncomingS)
    const ocy = trackElevation(oncomingS)
    const oyaw = Math.atan(trackSlopeX(oncomingS))
    oncoming.position.set(ocx - 4.2 * Math.cos(oyaw), ocy, -oncomingS + 4.2 * Math.sin(oyaw))
    oncoming.rotation.y = oyaw

    // Move ground with train
    ground.position.set(cx, -3.8, -s)

    // Camera placement
    const sinY = Math.sin(yaw), cosY = Math.cos(yaw)
    const sway = Math.sin(s * 0.28) * Math.min(0.018, v * 0.0008)
    if (view === 'cab') {
      camera.position.set(cx + (-0.52 + sway) * cosY + 1.15 * sinY, cy + 2.38, -s - (-0.52 + sway) * sinY + 1.15 * cosY)
      camera.rotation.set(-0.045, yaw, 0, 'YXZ')
    } else if (view === 'front') {
      camera.position.set(cx + sway * cosY - 0.1 * sinY, cy + 2.35, -s - sway * sinY - 0.1 * cosY)
      camera.rotation.set(-0.03, yaw, 0, 'YXZ')
    } else {
      // Classic chase camera behind & slightly left of the lead car, looking forward along the train
      camera.position.set(cx + (-8.5) * cosY + 22 * sinY, cy + 7.2, -s - (-8.5) * sinY + 22 * cosY)
      camera.lookAt(cx - 24 * sinY, cy + 2.0, -s - 24 * cosY)
    }

    updateScenery(s)
    audio.update(speedKmh, notch, s)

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
    elNotch.textContent =
      notch === -8 ? 'EB' : notch < 0 ? `B${-notch}` : notch === 0 ? 'N' : `P${notch}`
    elNotch.dataset.state = notch < 0 ? 'brake' : notch > 0 ? 'power' : 'coast'
    elTarget.textContent = `${Math.round(stopCurveKmh)} km/h`
    const estBrakeM = v > 0.2 ? (v * v) / (2 * 0.92) : 0
    elBraking.textContent = `${Math.round(estBrakeM)} m`

    elDoorsBtn.disabled = v > 0.25
    elDoorsBtn.textContent = doorsOpen ? 'Close Doors [Space]' : v > 0.25 ? 'Doors Locked' : 'Open Doors [Space]'
    elDoorsBtn.setAttribute('aria-pressed', String(doorsOpen))

    // Contextual prompt pill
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
        : `W/S or ↑/↓ Power & Brake · N Coast · H Horn · 1-3 Camera`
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
