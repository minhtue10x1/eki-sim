import * as T from 'three'
import {
  type CabDisplays,
  type PassengerDisplays,
  createCabConsoleTexture,
  createCabMetalTexture,
  createClipboardTexture,
  createDoorMatTexture,
  createHangingAdTexture,
  createLinoleumTexture,
  createMoquetteTexture,
  createPrioritySeatTexture,
  createRadioPanelTexture,
} from './driveTextures'

export type CabRig = {
  group: T.Group
  leverPivot: T.Group
  wiperPivot: T.Group
  lampMats: T.MeshBasicMaterial[]
}

export type DoorLeaf = {
  mesh: T.Group
  baseZ: number
  dir: -1 | 1 // -1 slides toward -Z, +1 slides toward +Z when opening
}

export type InteriorRig = {
  group: T.Group
  rightDoorLeaves: DoorLeaf[]
  strapPivots: T.Group[]
}

// Detailed asymmetric 3D E233 Cab modeled on tokyo-subway-sim:
// - Textured powder-coat console + brushed chrome trim lip
// - Flush-mounted radio panel + handset + 3D coiled cord
// - Dual recessed live LCD displays + reactive 戸閉/回生/ATS-P pilot lamps
// - Sculpted MasCon lever, colored rotary switches, timetable clipboard & 2-part wiper
export function buildTokyoCab(displays: CabDisplays): CabRig {
  const g = new T.Group()

  const metalWallMat = new T.MeshStandardMaterial({
    map: createCabMetalTexture(),
    roughness: 0.6,
    metalness: 0.28,
  })
  const radioTex = createRadioPanelTexture()
  const radioPanelMat = new T.MeshStandardMaterial({
    map: radioTex,
    emissive: 0x38d9f5,
    emissiveMap: radioTex,
    emissiveIntensity: 0.24,
    roughness: 0.42,
    metalness: 0.3,
  })
  const deskMat = new T.MeshStandardMaterial({
    map: createCabConsoleTexture(),
    roughness: 0.54,
    metalness: 0.36,
  })
  const bezelMat = new T.MeshStandardMaterial({ color: 0x11151b, roughness: 0.36, metalness: 0.52 })
  const pillarMat = new T.MeshStandardMaterial({ color: 0x181c22, roughness: 0.55, metalness: 0.32 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xd0d7dd, roughness: 0.16, metalness: 0.94 })
  const gripMat = new T.MeshStandardMaterial({ color: 0x101317, roughness: 0.72, metalness: 0.12 })
  const roofMat = new T.MeshStandardMaterial({ color: 0x262b32, roughness: 0.72 })

  // 1. Left Side Cabinet & Radio Console (flush-mounted, zero clipping!)
  const leftCabinet = new T.Mesh(new T.BoxGeometry(0.46, 1.85, 1.35), metalWallMat)
  leftCabinet.position.set(-1.38, 2.02, 0.95)
  g.add(leftCabinet)

  const radioHousing = new T.Mesh(new T.BoxGeometry(0.036, 0.5, 0.46), bezelMat)
  radioHousing.position.set(-1.132, 2.22, 0.98)
  g.add(radioHousing)

  const radioFace = new T.Mesh(new T.PlaneGeometry(0.42, 0.46), radioPanelMat)
  radioFace.position.set(-1.112, 2.22, 0.98)
  radioFace.rotation.y = Math.PI / 2
  g.add(radioFace)

  // Matte-black handset + wall cradle + 3D coiled cord
  const cradle = new T.Mesh(new T.BoxGeometry(0.04, 0.14, 0.08), bezelMat)
  cradle.position.set(-1.13, 2.16, 1.29)
  g.add(cradle)
  const handset = new T.Mesh(new T.BoxGeometry(0.045, 0.21, 0.055), gripMat)
  handset.position.set(-1.105, 2.18, 1.29)
  g.add(handset)

  const cordPts: T.Vector3[] = []
  for (let i = 0; i <= 18; i++) {
    const t = i / 18
    cordPts.push(
      new T.Vector3(
        -1.11 + Math.sin(t * Math.PI * 5) * 0.012,
        2.07 - t * 0.18 + Math.sin(t * Math.PI) * -0.04,
        1.29 - t * 0.18 + Math.cos(t * Math.PI * 5) * 0.012
      )
    )
  }
  const cord = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(cordPts), 24, 0.005, 6, false), gripMat)
  g.add(cord)

  const sideTrim = new T.Mesh(new T.BoxGeometry(0.05, 1.25, 0.45), chromeMat)
  sideTrim.position.set(-1.26, 2.52, 0.52)
  g.add(sideTrim)

  // 2. Asymmetric Multi-Pane Front Windshield Frame & Pillars
  for (const [px, w] of [
    [-1.24, 0.14],
    [0.24, 0.075],
    [0.98, 0.06],
    [1.38, 0.16],
  ] as const) {
    const pil = new T.Mesh(new T.BoxGeometry(w, 1.62, 0.12), pillarMat)
    pil.position.set(px, 2.54, 0.24)
    pil.rotation.x = 0.1
    g.add(pil)
  }
  const topHeader = new T.Mesh(new T.BoxGeometry(2.85, 0.34, 1.6), roofMat)
  topHeader.position.set(0, 3.26, 0.92)
  g.add(topHeader)

  // Ceiling cab dome light fixture
  const cabFixture = new T.Mesh(new T.BoxGeometry(0.42, 0.03, 0.14), new T.MeshBasicMaterial({ color: 0xf4f8ff }))
  cabFixture.position.set(-0.2, 3.08, 1.15)
  g.add(cabFixture)

  // Sun visor + chrome mounting brackets
  const visor = new T.Mesh(
    new T.BoxGeometry(1.38, 0.24, 0.015),
    new T.MeshStandardMaterial({ color: 0x09131c, transparent: true, opacity: 0.68, roughness: 0.2 })
  )
  visor.position.set(-0.48, 3.04, 0.32)
  visor.rotation.x = 0.2
  g.add(visor)
  for (const bx of [-0.95, -0.02]) {
    const brk = new T.Mesh(new T.BoxGeometry(0.03, 0.08, 0.04), chromeMat)
    brk.position.set(bx, 3.16, 0.34)
    g.add(brk)
  }

  // 2-part windshield wiper (arm + rubber blade)
  const wiperPivot = new T.Group()
  wiperPivot.position.set(-0.35, 1.98, 0.18)
  g.add(wiperPivot)
  const wiperArm = new T.Mesh(new T.BoxGeometry(0.016, 0.56, 0.016), gripMat)
  wiperArm.position.set(0, 0.28, 0)
  wiperPivot.add(wiperArm)
  const wiperBlade = new T.Mesh(new T.BoxGeometry(0.014, 0.44, 0.024), gripMat)
  wiperBlade.position.set(0.02, 0.52, -0.01)
  wiperBlade.rotation.z = -0.08
  wiperPivot.add(wiperBlade)

  // 3. Center Instrument Desk, Beveled Hood & Brushed Chrome Lip
  const deskBase = new T.Mesh(new T.BoxGeometry(2.65, 0.55, 1.15), deskMat)
  deskBase.position.set(0.05, 1.54, 0.68)
  g.add(deskBase)

  const cowlTop = new T.Mesh(new T.BoxGeometry(1.54, 0.08, 0.58), deskMat)
  cowlTop.position.set(-0.26, 2.24, 0.58)
  cowlTop.rotation.x = 0.08
  g.add(cowlTop)

  const chromeTrim = new T.Mesh(new T.BoxGeometry(1.52, 0.014, 0.018), chromeMat)
  chromeTrim.position.set(-0.26, 2.21, 0.87)
  g.add(chromeTrim)

  const binnacleBack = new T.Mesh(new T.BoxGeometry(1.48, 0.42, 0.38), bezelMat)
  binnacleBack.position.set(-0.26, 2.02, 0.58)
  binnacleBack.rotation.x = -0.22
  g.add(binnacleBack)

  // Dual Recessed Live LCD Displays
  const leftLcd = new T.Mesh(new T.PlaneGeometry(0.56, 0.38), new T.MeshBasicMaterial({ map: displays.leftTex }))
  leftLcd.position.set(-0.62, 2.03, 0.78)
  leftLcd.rotation.x = -0.22
  g.add(leftLcd)

  const rightLcd = new T.Mesh(new T.PlaneGeometry(0.56, 0.38), new T.MeshBasicMaterial({ map: displays.rightTex }))
  rightLcd.position.set(0.1, 2.03, 0.78)
  rightLcd.rotation.x = -0.22
  g.add(rightLcd)

  // 4 reactive pilot lamps between LCDs: [0] 戸閉 Door-Closed, [1] 回生 Brake, [2] ATS-P, [3] Power
  const lampMats: T.MeshBasicMaterial[] = []
  const lampColors = [0x22c55e, 0xf5a623, 0x38bdf8, 0xe2e8f0]
  for (let i = 0; i < 4; i++) {
    const lm = new T.MeshBasicMaterial({ color: lampColors[i] })
    lampMats.push(lm)
    const lamp = new T.Mesh(new T.BoxGeometry(0.042, 0.055, 0.02), lm)
    lamp.position.set(-0.26, 2.13 - i * 0.072, 0.78)
    lamp.rotation.x = -0.22
    g.add(lamp)
  }

  // Lower pushbuttons & colored rotary switches
  for (let i = 0; i < 8; i++) {
    const btn = new T.Mesh(new T.BoxGeometry(0.036, 0.022, 0.036), i % 3 === 0 ? chromeMat : bezelMat)
    btn.position.set(-0.68 + i * 0.11, 1.83, 0.94)
    g.add(btn)
  }
  const rotaryColors = [0x16a34a, 0xdc2626, 0xf1f5f9]
  rotaryColors.forEach((col, i) => {
    const sw = new T.Mesh(
      new T.CylinderGeometry(0.022, 0.026, 0.03, 12),
      new T.MeshStandardMaterial({ color: col, roughness: 0.35 })
    )
    sw.position.set(0.32 + i * 0.085, 1.84, 0.94)
    g.add(sw)
  })

  // Sculpted MasCon Lever
  const masconHousing = new T.Mesh(new T.BoxGeometry(0.22, 0.16, 0.3), bezelMat)
  masconHousing.position.set(-0.88, 1.84, 0.96)
  g.add(masconHousing)
  const detentPlate = new T.Mesh(new T.BoxGeometry(0.06, 0.015, 0.25), chromeMat)
  detentPlate.position.set(-0.88, 1.925, 0.96)
  g.add(detentPlate)

  const leverPivot = new T.Group()
  leverPivot.position.set(-0.88, 1.92, 0.96)
  g.add(leverPivot)
  const leverStick = new T.Mesh(new T.CylinderGeometry(0.014, 0.018, 0.21, 10), chromeMat)
  leverStick.position.set(0, 0.105, 0)
  leverPivot.add(leverStick)
  const leverGrip = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.16, 12), gripMat)
  leverGrip.rotation.z = Math.PI / 2
  leverGrip.position.set(0, 0.21, 0)
  leverPivot.add(leverGrip)

  // Timetable Clipboard + Chrome Clip + Curved Grab Rail
  const boardBack = new T.Mesh(new T.BoxGeometry(0.28, 0.36, 0.02), gripMat)
  boardBack.position.set(0.66, 2.02, 0.78)
  boardBack.rotation.set(-0.35, -0.28, 0)
  g.add(boardBack)
  const paper = new T.Mesh(
    new T.PlaneGeometry(0.24, 0.31),
    new T.MeshStandardMaterial({ map: createClipboardTexture(), roughness: 0.7 })
  )
  paper.position.set(0.655, 2.02, 0.792)
  paper.rotation.set(-0.35, -0.28, 0)
  g.add(paper)
  const clip = new T.Mesh(new T.BoxGeometry(0.09, 0.032, 0.025), chromeMat)
  clip.position.set(0.65, 2.17, 0.74)
  clip.rotation.set(-0.35, -0.28, 0)
  g.add(clip)

  const grabRail = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.62, 10), chromeMat)
  grabRail.position.set(0.95, 1.88, 0.88)
  grabRail.rotation.set(0.2, 0, -0.62)
  g.add(grabRail)

  const cabLight = new T.PointLight(0xdbeafe, 0.65, 4.0)
  cabLight.position.set(-0.2, 2.95, 1.1)
  g.add(cabLight)

  return { group: g, leverPivot, wiperPivot, lampMats }
}

// High-Detail JR East E233 Passenger Car Interior (for `2 Interior` & `3 Window` views!):
// - Animated sliding double doors (right side opens/closes smoothly with Space!)
// - Live above-door dual LCDs (トレインチャンネル: 7-station route map + Tokyo weather)
// - Colorful hanging ceiling ads (中吊り広告: Lazona Kawasaki, Yokohama, Kamakura, Suica)
// - Contoured moquette seats + Priority Seat blue/red bay + under-seat heater grilles
// - Curved tubular chrome stanchion poles + inertia-swaying white triangular straps (吊り革)
export function buildPassengerInterior(passengerDisplays: PassengerDisplays): InteriorRig {
  const g = new T.Group()
  const rightDoorLeaves: DoorLeaf[] = []
  const strapPivots: T.Group[] = []

  const floorMat = new T.MeshStandardMaterial({
    map: createLinoleumTexture(),
    roughness: 0.36,
    metalness: 0.08,
  })
  const wallMat = new T.MeshStandardMaterial({ color: 0xeae8e0, roughness: 0.62, metalness: 0.06 })
  const ceilingMat = new T.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.68 })
  const seatMat = new T.MeshStandardMaterial({ map: createMoquetteTexture(), roughness: 0.88 })
  const priorityMat = new T.MeshStandardMaterial({ map: createPrioritySeatTexture(), roughness: 0.88 })
  const doorMat = new T.MeshStandardMaterial({ map: createDoorMatTexture(), roughness: 0.72 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xd6dce0, roughness: 0.15, metalness: 0.94 })
  const stainlessDoorMat = new T.MeshStandardMaterial({ color: 0xc9cfd4, roughness: 0.28, metalness: 0.78 })
  const darkTrimMat = new T.MeshStandardMaterial({ color: 0x22282e, roughness: 0.45, metalness: 0.48 })
  const heaterMat = new T.MeshStandardMaterial({ color: 0x6f757a, roughness: 0.55, metalness: 0.6 })
  const frostedMat = new T.MeshStandardMaterial({
    color: 0xdce8ee,
    roughness: 0.22,
    transparent: true,
    opacity: 0.46,
  })
  const doorGlassMat = new T.MeshStandardMaterial({
    color: 0x1b2f3c,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.28,
  })
  const ledStripMat = new T.MeshBasicMaterial({ color: 0xfff9ee })
  const strapMat = new T.MeshStandardMaterial({ color: 0xf6f7f4, roughness: 0.42 })
  const doorYellowMat = new T.MeshStandardMaterial({ color: 0xf4c41c, roughness: 0.45 })
  const intercomRedMat = new T.MeshStandardMaterial({ color: 0xcc221e, roughness: 0.38 })
  const routeLcdMat = new T.MeshBasicMaterial({ map: passengerDisplays.routeTex })
  const infoLcdMat = new T.MeshBasicMaterial({ map: passengerDisplays.infoTex })

  const carLen = 19.0
  const midZ = 12.0

  // Floor & Vaulted Ceiling with Curved Upper Cove Panels
  const floor = new T.Mesh(new T.BoxGeometry(2.74, 0.08, carLen), floorMat)
  floor.position.set(0, 0.92, midZ)
  g.add(floor)

  const ceiling = new T.Mesh(new T.BoxGeometry(2.4, 0.12, carLen), ceilingMat)
  ceiling.position.set(0, 3.26, midZ)
  g.add(ceiling)

  for (const side of [-1, 1]) {
    const cove = new T.Mesh(new T.BoxGeometry(0.45, 0.08, carLen), ceilingMat)
    cove.position.set(side * 1.18, 3.16, midZ)
    cove.rotation.z = side * -0.42
    g.add(cove)
  }

  // Twin continuous warm-white linear LED diffuser strips + detailed louvered center HVAC spine
  for (const lx of [-0.52, 0.52]) {
    const strip = new T.Mesh(new T.BoxGeometry(0.14, 0.03, carLen - 0.8), ledStripMat)
    strip.position.set(lx, 3.19, midZ)
    g.add(strip)
  }
  const hvacSpine = new T.Mesh(new T.BoxGeometry(0.54, 0.05, carLen - 1.2), darkTrimMat)
  hvacSpine.position.set(0, 3.19, midZ)
  g.add(hvacSpine)
  // Transverse metallic louver ribs along the HVAC diffuser
  for (let z = 3.5; z <= 20.5; z += 0.6) {
    const slat = new T.Mesh(new T.BoxGeometry(0.48, 0.02, 0.04), heaterMat)
    slat.position.set(0, 3.16, z)
    g.add(slat)
  }

  // Authentic Japanese Hanging Ceiling Ads (中吊り広告 — Nakazuri) down the center aisle!
  const adZs = [5.2, 8.8, 12.6, 16.4]
  adZs.forEach((az, i) => {
    const rod = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.92, 6), chromeMat)
    rod.rotation.z = Math.PI / 2
    rod.position.set(0, 3.04, az)
    g.add(rod)
    const poster = new T.Mesh(new T.PlaneGeometry(0.84, 0.44), createHangingAdTexture(i))
    poster.position.set(0, 2.81, az)
    g.add(poster)
  })

  // Left & Right Walls, Seats, Curved Poles, Swaying Straps, Sliding Doors & Live Above-Door LCDs
  const doorZs = [3.5, 9.1, 14.9, 20.5]
  const bayCenters = [6.3, 12.0, 17.7]

  for (const side of [-1, 1]) {
    const wx = side * 1.36

    // Lower wainscot & upper header (interrupted at doorways so sliding doors sit cleanly!)
    const upperWall = new T.Mesh(new T.BoxGeometry(0.08, 0.56, carLen), wallMat)
    upperWall.position.set(wx, 2.98, midZ)
    g.add(upperWall)

    // Continuous overhead chrome grab rail & slatted wire luggage rack
    const grabBar = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, carLen - 1.0, 8), chromeMat)
    grabBar.rotation.x = Math.PI / 2
    grabBar.position.set(side * 0.72, 2.74, midZ)
    g.add(grabBar)

    for (const rx of [0.98, 1.12, 1.24]) {
      const wire = new T.Mesh(new T.CylinderGeometry(0.007, 0.007, carLen - 1.6, 6), chromeMat)
      wire.rotation.x = Math.PI / 2
      wire.position.set(side * rx, 2.72, midZ)
      g.add(wire)
    }

    // Swaying white triangular hanging straps (吊り革 — Tsurikawa)
    for (let z = 3.8; z <= 20.2; z += 0.72) {
      const pivot = new T.Group()
      pivot.position.set(side * 0.72, 2.74, z)
      g.add(pivot)
      strapPivots.push(pivot)

      const clip = new T.Mesh(new T.BoxGeometry(0.032, 0.032, 0.024), darkTrimMat)
      pivot.add(clip)
      const cord = new T.Mesh(new T.BoxGeometry(0.015, 0.16, 0.015), strapMat)
      cord.position.set(0, -0.09, 0)
      pivot.add(cord)
      const ring = new T.Mesh(new T.TorusGeometry(0.054, 0.011, 6, 3), strapMat)
      ring.position.set(0, -0.21, 0)
      ring.rotation.y = Math.PI / 2
      ring.rotation.z = Math.PI
      pivot.add(ring)
    }

    // 3 Contoured 7-Seat Longitudinal Bench Bays (Bay 0 = Priority Seat blue/red!)
    bayCenters.forEach((bz, bIdx) => {
      const isPriority = bIdx === 0
      const activeSeatMat = isPriority ? priorityMat : seatMat

      // Lower wall panel behind bench
      const bayWall = new T.Mesh(new T.BoxGeometry(0.08, 0.86, 4.1), wallMat)
      bayWall.position.set(wx, 1.38, bz)
      g.add(bayWall)

      // Under-seat recessed kick panel & metallic heater louver grille
      const baseBox = new T.Mesh(new T.BoxGeometry(0.38, 0.36, 3.62), heaterMat)
      baseBox.position.set(side * 1.12, 1.14, bz)
      g.add(baseBox)

      // Contoured cushion + rounded front thigh bolster + sculpted lumbar backrest
      const cushion = new T.Mesh(new T.BoxGeometry(0.46, 0.13, 3.68), activeSeatMat)
      cushion.position.set(side * 1.07, 1.38, bz)
      g.add(cushion)
      const bolster = new T.Mesh(new T.CylinderGeometry(0.065, 0.065, 3.68, 10), activeSeatMat)
      bolster.rotation.x = Math.PI / 2
      bolster.position.set(side * 0.84, 1.38, bz)
      g.add(bolster)
      const backrest = new T.Mesh(new T.BoxGeometry(0.12, 0.5, 3.68), activeSeatMat)
      backrest.position.set(side * 1.26, 1.69, bz)
      backrest.rotation.z = side * 0.08
      g.add(backrest)

      // Frosted-glass end partitions + curved tubular stainless stanchion poles
      for (const endDir of [-1, 1]) {
        const ez = bz + endDir * 1.86
        const partBase = new T.Mesh(new T.BoxGeometry(0.5, 0.64, 0.05), wallMat)
        partBase.position.set(side * 1.06, 1.56, ez)
        g.add(partBase)
        const partGlass = new T.Mesh(new T.BoxGeometry(0.45, 0.48, 0.024), frostedMat)
        partGlass.position.set(side * 1.06, 2.08, ez)
        g.add(partGlass)
        const curve = new T.CatmullRomCurve3([
          new T.Vector3(side * 0.84, 0.96, ez),
          new T.Vector3(side * 0.8, 1.75, ez),
          new T.Vector3(side * 0.72, 2.74, ez),
        ])
        g.add(new T.Mesh(new T.TubeGeometry(curve, 10, 0.017, 8, false), chromeMat))
      }
      // Mid-bay curved stanchion pole
      const midCurve = new T.CatmullRomCurve3([
        new T.Vector3(side * 0.86, 1.38, bz),
        new T.Vector3(side * 0.82, 2.02, bz),
        new T.Vector3(side * 0.72, 2.74, bz),
      ])
      g.add(new T.Mesh(new T.TubeGeometry(midCurve, 10, 0.016, 8, false), chromeMat))

      // Dark panoramic window mullions
      for (const mz of [bz - 1.88, bz, bz + 1.88]) {
        const mullion = new T.Mesh(new T.BoxGeometry(0.09, 0.98, 0.08), darkTrimMat)
        mullion.position.set(wx, 2.26, mz)
        g.add(mullion)
      }
    })

    // 4 Sliding Double Doorways + Threshold Yellow Floor Mats + Live Above-Door Dual LCDs!
    for (const dz of doorZs) {
      // Yellow dotted non-slip threshold mat inlaid on floor
      const matMesh = new T.Mesh(new T.PlaneGeometry(0.56, 1.28), doorMat)
      matMesh.rotation.x = -Math.PI / 2
      matMesh.position.set(side * 1.04, 0.963, dz)
      g.add(matMesh)

      // Doorway vertical steel jambs
      for (const dOff of [-0.66, 0.66]) {
        const jamb = new T.Mesh(new T.BoxGeometry(0.11, 1.9, 0.07), darkTrimMat)
        jamb.position.set(wx, 1.88, dz + dOff)
        g.add(jamb)
      }

      // Dual Above-Door JR East LCDs (トレインチャンネル) mounted in curved black header bezel!
      const lcdBezel = new T.Mesh(new T.BoxGeometry(0.06, 0.34, 1.18), darkTrimMat)
      lcdBezel.position.set(wx - side * 0.04, 2.94, dz)
      g.add(lcdBezel)

      const routeScreen = new T.Mesh(new T.PlaneGeometry(0.52, 0.26), routeLcdMat)
      routeScreen.position.set(wx - side * 0.075, 2.94, dz - 0.28)
      routeScreen.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
      g.add(routeScreen)

      const infoScreen = new T.Mesh(new T.PlaneGeometry(0.52, 0.26), infoLcdMat)
      infoScreen.position.set(wx - side * 0.075, 2.94, dz + 0.28)
      infoScreen.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
      g.add(infoScreen)

      // Two sliding door leaves per doorway (right-side leaves animate open/closed with Space!)
      for (const dir of [-1, 1] as const) {
        const leaf = new T.Group()
        const baseZ = dz + dir * 0.32
        leaf.position.set(wx - side * 0.01, 1.88, baseZ)

        // Lower stainless door panel + upper header + side stiles + recessed glass + yellow edge strip
        const lowerP = new T.Mesh(new T.BoxGeometry(0.045, 0.82, 0.62), stainlessDoorMat)
        lowerP.position.set(0, -0.5, 0)
        leaf.add(lowerP)
        const upperP = new T.Mesh(new T.BoxGeometry(0.045, 0.24, 0.62), stainlessDoorMat)
        upperP.position.set(0, 0.8, 0)
        leaf.add(upperP)
        for (const sz of [-0.26, 0.26]) {
          const stile = new T.Mesh(new T.BoxGeometry(0.045, 0.82, 0.1), stainlessDoorMat)
          stile.position.set(0, 0.3, sz)
          leaf.add(stile)
        }
        const glass = new T.Mesh(new T.BoxGeometry(0.02, 0.78, 0.44), doorGlassMat)
        glass.position.set(0, 0.3, 0)
        leaf.add(glass)
        const yEdge = new T.Mesh(new T.BoxGeometry(0.052, 1.82, 0.032), doorYellowMat)
        yEdge.position.set(0, 0, -dir * 0.295)
        leaf.add(yEdge)

        g.add(leaf)
        if (side > 0) rightDoorLeaves.push({ mesh: leaf, baseZ, dir })
      }
    }
  }

  // Detailed Front Bulkhead separating Passenger Car from Cab (with framed observation window)
  for (const bx of [-0.95, 0.95]) {
    const bulk = new T.Mesh(new T.BoxGeometry(0.84, 2.28, 0.12), wallMat)
    bulk.position.set(bx, 2.08, 2.55)
    g.add(bulk)
  }
  const bulkTop = new T.Mesh(new T.BoxGeometry(1.1, 0.56, 0.12), wallMat)
  bulkTop.position.set(0, 2.94, 2.55)
  g.add(bulkTop)
  const bulkBot = new T.Mesh(new T.BoxGeometry(1.1, 0.95, 0.12), wallMat)
  bulkBot.position.set(0, 1.42, 2.55)
  g.add(bulkBot)
  const doorHandle = new T.Mesh(new T.BoxGeometry(0.03, 0.18, 0.05), chromeMat)
  doorHandle.position.set(0.42, 1.88, 2.64)
  g.add(doorHandle)

  // Red emergency intercom box on bulkhead pillar
  const intercom = new T.Mesh(new T.BoxGeometry(0.14, 0.22, 0.05), intercomRedMat)
  intercom.position.set(0.74, 1.98, 2.63)
  g.add(intercom)

  // Warm-white balanced interior lighting
  for (const lz of [6.0, 12.0, 18.2]) {
    const pt = new T.PointLight(0xfff7e8, 1.65, 11.5, 1.35)
    pt.position.set(0, 3.04, lz)
    g.add(pt)
  }

  return { group: g, rightDoorLeaves, strapPivots }
}
