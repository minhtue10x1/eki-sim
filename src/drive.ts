import * as T from 'three'
import { NodeMaterial, PMREMGenerator, WebGPURenderer } from 'three/webgpu'
import {
  Fn, cameraProjectionMatrix, cameraViewMatrix, distance, dot, exp, float, floor, fract,
  mat3, max, min, mix, normalize, positionGeometry, sin, smoothstep, uniform, varying, vec3, vec4
} from 'three/tsl'
import {
  ROUTE_STATIONS,
  ROUTE_TOTAL_M,
  sampleTrack,
  speedLimitAt,
  trackElevation,
  trackGradePermille,
  trackPoint,
} from './driveRoute'
import { DriveAudio } from './driveAudio'
import { CabDisplays, PassengerDisplays } from './driveTextures'
import { buildPassengerInterior, buildTokyoCab } from './driveInterior'
import { buildDriveWorld } from './driveWorld'
import { createDetailedE233Car } from './train'
import { skyRadianceTSL, sunDir, summerSun } from './daylight'
import { checkTextureSupport, readTexture } from './ktx'
import { loadSurfaces, surface } from './surface'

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
    sunOffset: [number, number, number]
    hemiSky: number
    hemiGnd: number
    hemiInt: number
    bldgEmissive: number
    headlightInt: number
    exposure: number
  }
> = {
  day: {
    fog: 0xa4cbe6,
    fogNear: 160,
    fogFar: 540,
    sun: 0xfff8ec,
    sunInt: 2.5,
    sunOffset: [75, 115, 50],
    hemiSky: 0x9fd0ff,
    hemiGnd: 0x5c646a,
    hemiInt: 1.05,
    bldgEmissive: 0.08,
    headlightInt: 0.4,
    exposure: 1.05,
  },
  sunset: {
    fog: 0xb56b4a,
    fogNear: 130,
    fogFar: 490,
    sun: 0xff9b4e,
    sunInt: 2.6,
    sunOffset: [-95, 34, -75],
    hemiSky: 0xffb37d,
    hemiGnd: 0x3b333c,
    hemiInt: 0.85,
    bldgEmissive: 0.78,
    headlightInt: 3.4,
    exposure: 1.12,
  },
  night: {
    fog: 0x0c1628,
    fogNear: 100,
    fogFar: 440,
    sun: 0x6284be,
    sunInt: 0.55,
    sunOffset: [55, 85, -40],
    hemiSky: 0x223659,
    hemiGnd: 0x10151e,
    hemiInt: 0.58,
    bldgEmissive: 1.4,
    headlightInt: 8.5,
    exposure: 1.18,
  },
}

// Build an articulated 6-car photorealistic E233 consist using the EXACT station-grade
// builder from src/train.ts (beveled nose, recessed sliding doors, wipers, interior seats,
// hanging straps, bogies, wheels & pantographs!) — each car bogie-locked to the rail spline.
function buildArticulatedTrain(livery: 'shonan' | 'keihin', scene: T.Scene): T.Group[] {
  const cars: T.Group[] = []
  for (let i = 0; i < 6; i++) {
    const car = createDetailedE233Car(i, 6, livery)
    car.traverse(o => {
      if (o instanceof T.Mesh) o.castShadow = true
    })
    scene.add(car)
    cars.push(car)
  }
  return cars
}

// Exact station-grade HDR TSL Sky Dome (using public/sunrise.ktx2 & public/summer.ktx2!)
function createHdrSkyDome(
  sunrisePanorama: T.Texture,
  summerPanorama: T.Texture,
  skyWeightsU: any
) {
  const sunNode = uniform(sunDir)
  const dir = varying(positionGeometry, 'vDriveSkyDir')
  const material = new NodeMaterial()
  material.side = T.BackSide
  material.depthWrite = false
  material.fog = false
  material.vertexNode = Fn(() => {
    const viewDir = mat3(cameraViewMatrix).mul(positionGeometry)
    const p = cameraProjectionMatrix.mul(vec4(viewDir, 1))
    return vec4(p.xy, p.w.mul(0.9999), p.w)
  })()
  material.fragmentNode = Fn(() => {
    const ray = normalize(dir)
    const d = distance(ray, sunNode)
    const w = skyWeightsU // x: day, y: sunset, z: night

    // Sunset (real sunrise.ktx2 HDR panorama)
    const hdrSunset = max(skyRadianceTSL(sunrisePanorama, sunDir, ray, false), vec3(0))
    const zenithS = vec3(0.19, 0.4, 0.78)
    const highS = mix(zenithS, hdrSunset.mul(vec3(0.38, 0.46, 0.65)), 0.71)
    const horizonS = mix(vec3(0.89, 0.485, 0.232), vec3(0.27, 0.51, 0.85), smoothstep(0.015, 0.52, ray.y))
    const baseS = mix(horizonS, highS, smoothstep(0.23, 0.57, ray.y))
    const sunHaloS = vec3(1, 0.465, 0.091).mul(
      float(0.047).div(d.mul(d).add(0.014)).add(smoothstep(0.007, 0.009, d).oneMinus().mul(22))
    )
    const glowS = vec3(1, 0.53, 0.19).mul(min(vec3(0.53), hdrSunset.mul(0.049))).mul(exp(d.mul(-2.9)))
    const sunsetSky = baseS.add(sunHaloS).add(glowS)

    // Day (real summer.ktx2 HDR panorama)
    const hdrDay = max(skyRadianceTSL(summerPanorama, summerSun, ray, true), vec3(0))
    const clouds = smoothstep(0.46, 0.93, hdrDay.r.div(max(0.001, hdrDay.b)))
    const clearD = mix(vec3(0.14, 0.46, 1.04), vec3(0.022, 0.19, 0.74), smoothstep(0.02, 0.75, ray.y))
    const blueD = clearD.mul(float(0.67).add(min(2, hdrDay.b).mul(1.34)))
    const daySky = min(
      mix(blueD, hdrDay.mul(vec3(1.83, 2.02, 2.26)), clouds).add(
        vec3(1, 0.96, 0.88).mul(float(0.014).div(d.mul(d).add(0.008)))
      ),
      vec3(18)
    )

    // Night (deep Yokohama navy + warm horizon glow + crisp stars)
    const nightBase = mix(vec3(0.048, 0.064, 0.11), vec3(0.006, 0.012, 0.032), smoothstep(-0.02, 0.48, ray.y))
    const cityGlow = vec3(0.16, 0.11, 0.075).mul(exp(max(0, ray.y).mul(-7.5)))
    const starGrid = floor(ray.mul(260))
    const starHash = fract(sin(dot(starGrid, vec3(12.9898, 78.233, 37.719))).mul(43758.5453))
    const star = smoothstep(0.9965, 0.9995, starHash).mul(smoothstep(0.08, 0.35, ray.y)).mul(1.6)
    const nightSky = nightBase.add(cityGlow).add(vec3(0.82, 0.88, 1).mul(star))

    const sky = daySky.mul(w.x).add(sunsetSky.mul(w.y)).add(nightSky.mul(w.z))
    return vec4(sky, 1)
  })()
  const sky = new T.Mesh(new T.SphereGeometry(1, 48, 24), material)
  sky.frustumCulled = false
  sky.renderOrder = 1000
  return sky
}

const _bogieF = new T.Vector3()
const _bogieR = new T.Vector3()
const _carMid = new T.Vector3()

// Position each of the 6 cars between its exact front & rear bogie points on the rail spline!
// `dir = +1` for northbound (+s, lead car at noseS, trailing toward noseS - 120m)
// `dir = -1` for southbound (-s, lead car at noseS, trailing toward noseS + 120m)
function placeArticulatedTrain(cars: T.Group[], noseS: number, latX: number, dir: 1 | -1) {
  const carSpacing = 20.2
  for (let i = 0; i < cars.length; i++) {
    const centerS = noseS - dir * (10.0 + i * carSpacing)
    const frontS = centerS + dir * 6.8
    const rearS = centerS - dir * 6.8
    trackPoint(frontS, latX, 0, _bogieF)
    trackPoint(rearS, latX, 0, _bogieR)
    _carMid.addVectors(_bogieF, _bogieR).multiplyScalar(0.5)
    cars[i].position.copy(_carMid)
    // In Three.js Object3D.lookAt(target), local +Z points to target; our car front is local -Z,
    // so looking at _bogieR points local -Z straight toward _bogieF!
    cars[i].lookAt(_bogieR)
  }
}

export async function startDriveMode() {
  const canvas = document.querySelector('canvas')!
  const hud = document.getElementById('driveHud')!
  const loading = document.getElementById('loading')!
  const line = loading.querySelector<HTMLElement>('.line')!
  const setProgress = (p: number) => line.style.setProperty('--progress', String(p / 100))

  // Show loading overlay briefly while loading real scanned KTX2 PBR textures (~0.6s)
  document.getElementById('loadBadge')!.innerHTML = '運転<b>SIM</b>'
  document.getElementById('loadJa')!.textContent = '鶴見 → 東京'
  document.getElementById('loadEn')!.textContent = 'Tsurumi → Tōkyō'
  document.getElementById('statusJa')!.textContent = '東海道・京浜東北回廊　/　読み込み中…'
  document.getElementById('statusEn')!.textContent = 'LOADING PBR ASSETS & TRACKS…'
  setProgress(15)

  const audio = new DriveAudio()
  const displays = new CabDisplays()
  const passengerDisplays = new PassengerDisplays()

  const renderer = new WebGPURenderer({ canvas, antialias: true })
  await renderer.init()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = TIME_PALETTES.sunset.exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  checkTextureSupport(renderer)
  setProgress(30)

  // Load real scanned KTX2 PBR surfaces + real sunrise/summer HDR sky panoramas from public/!
  const [sunriseSky, summerSky] = await Promise.all([
    readTexture('sunrise'),
    readTexture('summer'),
    loadSurfaces(name => readTexture(name)),
  ])
  setProgress(70)

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.06, 560)

  let driveTime: DriveTime = 'sunset'
  const skyWeightsU = uniform(new T.Vector3(0, 1, 0))
  const skyDome = createHdrSkyDome(sunriseSky, summerSky, skyWeightsU)
  scene.add(skyDome)

  // Capture real PMREM environment map from the HDR sky dome
  const pmrem = new PMREMGenerator(renderer)
  const envScene = new T.Scene()
  envScene.add(createHdrSkyDome(sunriseSky, summerSky, uniform(new T.Vector3(0, 1, 0))))
  const envRT = pmrem.fromScene(envScene)
  scene.environment = envRT.texture
  scene.environmentIntensity = 0.88
  pmrem.dispose()

  const fog = new T.Fog(TIME_PALETTES[driveTime].fog, TIME_PALETTES[driveTime].fogNear, TIME_PALETTES[driveTime].fogFar)
  scene.fog = fog

  const hemi = new T.HemisphereLight(
    TIME_PALETTES[driveTime].hemiSky,
    TIME_PALETTES[driveTime].hemiGnd,
    TIME_PALETTES[driveTime].hemiInt
  )
  scene.add(hemi)

  const sun = new T.DirectionalLight(TIME_PALETTES[driveTime].sun, TIME_PALETTES[driveTime].sunInt)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, near: 5, far: 280 })
  sun.shadow.bias = -0.0005
  scene.add(sun, sun.target)

  const headlight = new T.PointLight(0xfff1d0, TIME_PALETTES[driveTime].headlightInt, 85, 1.35)
  scene.add(headlight)

  // Real scanned KTX2 urban asphalt ground (NO MORE pitch-black void!)
  const asphaltMap = surface('asphalt_02')
  const asphaltNorm = surface('asphalt_02-normal')
  asphaltMap.wrapS = asphaltMap.wrapT = T.RepeatWrapping
  asphaltNorm.wrapS = asphaltNorm.wrapT = T.RepeatWrapping
  asphaltMap.repeat.set(90, 90)
  asphaltNorm.repeat.set(90, 90)
  const ground = new T.Mesh(
    new T.PlaneGeometry(1400, 1400),
    new T.MeshStandardMaterial({
      color: 0x6f7270,
      map: asphaltMap,
      normalMap: asphaltNorm,
      normalScale: new T.Vector2(0.8, 0.8),
      roughness: 0.9,
    })
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -3.6
  ground.receiveShadow = true
  scene.add(ground)

  // Build Photorealistic PBR Corridor, 7 Stations, Tama River Bridge & CityAtlas Skyline!
  const world = buildDriveWorld(scene)
  setProgress(90)

  // Articulated bogie-locked 6-car trains (Player Shōnan E233-3000 + Oncoming Keihin-Tōhoku E233-1000)
  const playerCars = buildArticulatedTrain('shonan', scene)
  const oncomingCars = buildArticulatedTrain('keihin', scene)

  // Lead-car-anchored frame for 3D Cab & 3D Passenger Interior (locks 100% to Car 0!)
  const leadAnchor = new T.Group()
  scene.add(leadAnchor)

  const cabRig = buildTokyoCab(displays)
  leadAnchor.add(cabRig.group)

  const interiorRig = buildPassengerInterior(passengerDisplays)
  const interiorGroup = interiorRig.group
  leadAnchor.add(interiorGroup)

  let doorSlide = 1 // 1 = open, 0 = closed
  let strapSway = 0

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
    skyWeightsU.value.set(mode === 'day' ? 1 : 0, mode === 'sunset' ? 1 : 0, mode === 'night' ? 1 : 0)
    fog.color.setHex(pal.fog)
    fog.near = pal.fogNear
    fog.far = pal.fogFar
    sun.color.setHex(pal.sun)
    sun.intensity = pal.sunInt
    hemi.color.setHex(pal.hemiSky)
    hemi.groundColor.setHex(pal.hemiGnd)
    hemi.intensity = pal.hemiInt
    for (const m of world.bldgMaterials) m.emissiveIntensity = mode === 'day' ? 0.0 : mode === 'sunset' ? 0.45 : 1.15
    headlight.intensity = pal.headlightInt
    scene.environmentIntensity = mode === 'night' ? 0.3 : 0.88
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
    const showExt = view === 'exterior'
    for (const car of playerCars) car.visible = showExt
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

  const ts = sampleTrack(0)
  const localCam = new T.Vector3()
  const lookTarget = new T.Vector3()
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

    let curAccel = 0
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
      const prevV = v
      v = v > 0 || accel > drag ? Math.max(0, Math.min(115 / 3.6, v + (accel - drag) * dt)) : 0
      curAccel = (v - prevV) / Math.max(0.001, dt)
      s = Math.min(ROUTE_TOTAL_M + 15, s + v * dt)

      // Auto-advance to the next upcoming station if the train passes > 25m beyond current target
      while (nextIdx < ROUTE_STATIONS.length - 1 && s > ROUTE_STATIONS[nextIdx].km + 25) {
        nextIdx++
        stopGradeText = ''
      }

      oncomingS -= (26 + simSpeed * 2) * dt
      if (oncomingS < s - 180) oncomingS = s + 480 + Math.random() * 240
    }

    // 1. Exact rail alignment for lead anchor (Cab + Interior) & all 6 articulated bogie-locked cars!
    sampleTrack(s, ts)
    leadAnchor.position.copy(ts.pos)
    leadAnchor.rotation.set(ts.pitch, ts.yaw, 0, 'YXZ')
    leadAnchor.updateMatrixWorld(true)

    placeArticulatedTrain(playerCars, s, 0, 1)
    placeArticulatedTrain(oncomingCars, oncomingS, -4.2, -1)

    cabRig.leverPivot.rotation.x = T.MathUtils.lerp(cabRig.leverPivot.rotation.x, -notch * 0.09, 0.22)
    cabRig.wiperPivot.rotation.z = -0.52 + Math.sin(now * 0.0018) * (v > 2 ? 0.015 : 0)

    // Reactive Cab pilot lamps: [0] 戸閉 Door-Closed (green when closed), [1] 回生 Brake (amber when braking)
    cabRig.lampMats[0].color.setHex(doorsOpen ? 0x1e2b24 : 0x22c55e)
    cabRig.lampMats[1].color.setHex(notch < 0 && v > 0.5 ? 0xf5a623 : 0x332818)

    // Smoothly animate right-side sliding passenger doors & inertia-swaying hanging straps (吊り革)
    doorSlide = T.MathUtils.lerp(doorSlide, doorsOpen ? 1 : 0, Math.min(1, rawDt * 4.5))
    for (const leaf of interiorRig.rightDoorLeaves) {
      leaf.mesh.position.z = leaf.baseZ + leaf.dir * doorSlide * 0.58
    }
    const targetStrap = T.MathUtils.clamp(curAccel * 0.12 + Math.sin(now * 0.003) * Math.min(0.035, v * 0.0014), -0.22, 0.22)
    strapSway = T.MathUtils.lerp(strapSway, targetStrap, Math.min(1, rawDt * 6))
    for (const piv of interiorRig.strapPivots) piv.rotation.x = strapSway

    // Keep ground, moving shadow sun, and headlight centered on the train (skyDome is view-space!)
    ground.position.set(ts.pos.x, -3.6, ts.pos.z)
    const pal = TIME_PALETTES[driveTime]
    sun.position.set(ts.pos.x + pal.sunOffset[0], ts.pos.y + pal.sunOffset[1], ts.pos.z + pal.sunOffset[2])
    sun.target.position.copy(ts.pos)
    sun.target.updateMatrixWorld()

    localCam.set(0, 2.5, -14)
    headlight.position.copy(leadAnchor.localToWorld(localCam))

    lookYaw = T.MathUtils.lerp(lookYaw, targetLookYaw, 0.16)
    lookPitch = T.MathUtils.lerp(lookPitch, targetLookPitch, 0.16)

    // Exact camera placement using leadAnchor.localToWorld() -> mathematically 100% track-locked!
    const sway = Math.sin(s * 0.28) * Math.min(0.014, v * 0.0005)
    if (view === 'cab') {
      localCam.set(-0.24 + sway, 2.52, 1.84)
      camera.position.copy(leadAnchor.localToWorld(localCam))
      camera.rotation.set(ts.pitch - 0.18 + lookPitch, ts.yaw + lookYaw, 0, 'YXZ')
    } else if (view === 'interior') {
      localCam.set(sitting ? -0.92 : sway, sitting ? 1.98 : 2.38, sitting ? 12.2 : 14.8)
      camera.position.copy(leadAnchor.localToWorld(localCam))
      camera.rotation.set(ts.pitch - 0.04 + lookPitch, ts.yaw + (sitting ? -0.45 : 0) + lookYaw, 0, 'YXZ')
    } else if (view === 'window') {
      localCam.set(-0.55, 2.15, 11.8)
      camera.position.copy(leadAnchor.localToWorld(localCam))
      camera.rotation.set(ts.pitch - 0.03 + lookPitch, ts.yaw - 1.15 + lookYaw, 0, 'YXZ')
    } else if (view === 'exterior') {
      // 3/4 Front-Left elevated hero shot clearing oncoming trains on track x = -4.2!
      localCam.set(-6.8, 3.85, -14.2)
      camera.position.copy(leadAnchor.localToWorld(localCam))
      lookTarget.set(0.4, 2.0, 14)
      camera.lookAt(leadAnchor.localToWorld(lookTarget))
    } else {
      localCam.set(sway, 2.38, -0.25)
      camera.position.copy(leadAnchor.localToWorld(localCam))
      camera.rotation.set(ts.pitch - 0.03 + lookPitch, ts.yaw + lookYaw, 0, 'YXZ')
    }

    world.update(s, now * 0.001)
    audio.update(speedKmh, notch, s)

    if (now - lastLcdUpdate > 66) {
      lastLcdUpdate = now
      displays.update({ speedKmh, limitKmh, notch, doorsOpen, nextStation: targetSt, distToStop, autoRide })
      passengerDisplays.update(ROUTE_STATIONS, nextIdx, doorsOpen, distToStop)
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

  setProgress(100)
  hud.hidden = false
  document.body.classList.add('ready', 'drive-mode')
  requestAnimationFrame(frame)
}
