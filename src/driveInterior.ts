import * as T from 'three'
import {
  type CabDisplays,
  createCabMetalTexture,
  createClipboardTexture,
  createLinoleumTexture,
  createMoquetteTexture,
  createRadioPanelTexture,
} from './driveTextures'

export type CabRig = {
  group: T.Group
  leverPivot: T.Group
  wiperPivot: T.Group
  lampMats: T.MeshBasicMaterial[]
}

// Detailed asymmetric 3D Cab modeled closely on tokyo-subway-sim's exact composition:
// - Left speckled beige-grey metal cabinet with slanted toggle panel & train radio handset
// - Slim left side window with brushed aluminum frame
// - Multi-pane dark-framed windshield with translucent top sun visor & single diagonal wiper
// - Sloped matte charcoal desk with beveled lip housing 2 recessed live LCDs + 4 center pilot lamps
// - Center-left MasCon handle, lower pushbuttons, colored rotary switches, right clipboard & chrome rail
export function buildTokyoCab(displays: CabDisplays): CabRig {
  const g = new T.Group()

  const metalWallMat = new T.MeshStandardMaterial({
    map: createCabMetalTexture(),
    roughness: 0.62,
    metalness: 0.25,
  })
  const radioPanelMat = new T.MeshStandardMaterial({
    map: createRadioPanelTexture(),
    emissive: 0x38d9f5,
    emissiveMap: createRadioPanelTexture(),
    emissiveIntensity: 0.22,
    roughness: 0.45,
    metalness: 0.3,
  })
  const deskMat = new T.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.52, metalness: 0.35 })
  const bezelMat = new T.MeshStandardMaterial({ color: 0x11151b, roughness: 0.38, metalness: 0.5 })
  const pillarMat = new T.MeshStandardMaterial({ color: 0x181c22, roughness: 0.58, metalness: 0.3 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xcbd2d8, roughness: 0.18, metalness: 0.92 })
  const gripMat = new T.MeshStandardMaterial({ color: 0x101317, roughness: 0.72, metalness: 0.12 })
  const roofMat = new T.MeshStandardMaterial({ color: 0x262b32, roughness: 0.75 })

  // 1. Left Side Cabinet & Radio Console (flush-mounted frame, zero clipping!)
  const leftCabinet = new T.Mesh(new T.BoxGeometry(0.46, 1.85, 1.35), metalWallMat)
  leftCabinet.position.set(-1.38, 2.02, 0.95)
  g.add(leftCabinet)

  // Raised dark bezel housing mounted cleanly on the cabinet inner face (x = -1.15)
  const radioHousing = new T.Mesh(new T.BoxGeometry(0.036, 0.50, 0.46), bezelMat)
  radioHousing.position.set(-1.132, 2.22, 0.98)
  g.add(radioHousing)

  const radioFace = new T.Mesh(new T.PlaneGeometry(0.42, 0.46), radioPanelMat)
  radioFace.position.set(-1.112, 2.22, 0.98)
  radioFace.rotation.y = Math.PI / 2
  g.add(radioFace)

  // Matte-black train radio handset resting cleanly on a mounted wall cradle
  const cradle = new T.Mesh(new T.BoxGeometry(0.04, 0.14, 0.08), bezelMat)
  cradle.position.set(-1.13, 2.16, 1.29)
  g.add(cradle)
  const handset = new T.Mesh(new T.BoxGeometry(0.045, 0.21, 0.055), gripMat)
  handset.position.set(-1.105, 2.18, 1.29)
  g.add(handset)

  // Brushed aluminum slim side window frame behind left cabinet
  const sideTrim = new T.Mesh(new T.BoxGeometry(0.05, 1.25, 0.45), chromeMat)
  sideTrim.position.set(-1.26, 2.52, 0.52)
  g.add(sideTrim)

  // 2. Asymmetric Multi-Pane Front Windshield Frame & Pillars
  for (const [px, w] of [
    [-1.24, 0.14], // Far-left A-pillar
    [0.24, 0.075], // Center-right structural mullion
    [0.98, 0.06], // Right partition mullion
    [1.38, 0.16], // Far-right pillar
  ] as const) {
    const pil = new T.Mesh(new T.BoxGeometry(w, 1.62, 0.12), pillarMat)
    pil.position.set(px, 2.54, 0.24)
    pil.rotation.x = 0.1
    g.add(pil)
  }
  const topHeader = new T.Mesh(new T.BoxGeometry(2.85, 0.34, 1.6), roofMat)
  topHeader.position.set(0, 3.26, 0.92)
  g.add(topHeader)

  // Dark translucent sun visor pulled partially down at top of main windshield
  const visor = new T.Mesh(
    new T.BoxGeometry(1.38, 0.24, 0.015),
    new T.MeshStandardMaterial({ color: 0x09131c, transparent: true, opacity: 0.68, roughness: 0.2 })
  )
  visor.position.set(-0.48, 3.04, 0.32)
  visor.rotation.x = 0.2
  g.add(visor)

  // Single angled windshield wiper resting diagonally across main glass
  const wiperPivot = new T.Group()
  wiperPivot.position.set(-0.35, 1.98, 0.18)
  g.add(wiperPivot)
  const wiperArm = new T.Mesh(new T.BoxGeometry(0.018, 0.68, 0.018), gripMat)
  wiperArm.position.set(0, 0.34, 0)
  wiperPivot.add(wiperArm)

  // 3. Center Instrument Desk & Beveled Hood (perfectly framed in lower-center)
  const deskBase = new T.Mesh(new T.BoxGeometry(2.65, 0.55, 1.15), deskMat)
  deskBase.position.set(0.05, 1.54, 0.68)
  g.add(deskBase)

  const cowlTop = new T.Mesh(new T.BoxGeometry(1.52, 0.08, 0.58), deskMat)
  cowlTop.position.set(-0.26, 2.24, 0.58)
  cowlTop.rotation.x = 0.08
  g.add(cowlTop)

  const binnacleBack = new T.Mesh(new T.BoxGeometry(1.48, 0.42, 0.38), bezelMat)
  binnacleBack.position.set(-0.26, 2.02, 0.58)
  binnacleBack.rotation.x = -0.22
  g.add(binnacleBack)

  // Recessed Dual Live LCD Displays side-by-side
  const leftLcd = new T.Mesh(new T.PlaneGeometry(0.56, 0.38), new T.MeshBasicMaterial({ map: displays.leftTex }))
  leftLcd.position.set(-0.62, 2.03, 0.78)
  leftLcd.rotation.x = -0.22
  g.add(leftLcd)

  const rightLcd = new T.Mesh(new T.PlaneGeometry(0.56, 0.38), new T.MeshBasicMaterial({ map: displays.rightTex }))
  rightLcd.position.set(0.1, 2.03, 0.78)
  rightLcd.rotation.x = -0.22
  g.add(rightLcd)

  // 4 vertical pilot indicator lamps between the two LCDs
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

  // Lower desk pushbuttons & colored rotary switches (green / red / white)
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

  // Center-Left Sculpted Master Controller T-Handle (tilts with notch)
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

  // Right-Side Tilted Matte-Black Timetable Clipboard + Chrome Clip + Curved Grab Rail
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

  // Curved chrome grab rail angling down-right from desk edge
  const grabRail = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.62, 10), chromeMat)
  grabRail.position.set(0.95, 1.88, 0.88)
  grabRail.rotation.set(0.2, 0, -0.62)
  g.add(grabRail)

  // Soft interior cab light so gauges, chrome & switches catch realistic highlights
  const cabLight = new T.PointLight(0xdbeafe, 0.55, 3.8)
  cabLight.position.set(-0.2, 2.9, 1.1)
  g.add(cabLight)

  return { group: g, leverPivot, wiperPivot, lampMats }
}

// Full 3D Passenger Car Interior (for `2 Interior` and `3 Window` views — exact tokyo-subway-sim style!)
// Car spans local z = 2.5 .. 21.5 (19m long car behind the cab)
export function buildPassengerInterior(): T.Group {
  const g = new T.Group()

  const floorMat = new T.MeshStandardMaterial({
    map: createLinoleumTexture(),
    roughness: 0.42,
    metalness: 0.08,
  })
  const wallMat = new T.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.68, metalness: 0.05 })
  const ceilingMat = new T.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.72 })
  const seatMat = new T.MeshStandardMaterial({
    map: createMoquetteTexture(),
    roughness: 0.88,
    metalness: 0.02,
  })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xd4dade, roughness: 0.16, metalness: 0.92 })
  const darkTrimMat = new T.MeshStandardMaterial({ color: 0x242a30, roughness: 0.48, metalness: 0.45 })
  const frostedMat = new T.MeshStandardMaterial({
    color: 0xdce8ee,
    roughness: 0.28,
    transparent: true,
    opacity: 0.48,
  })
  const ledStripMat = new T.MeshBasicMaterial({ color: 0xfff8eb })
  const strapMat = new T.MeshStandardMaterial({ color: 0xf4f5f2, roughness: 0.45 })
  const doorYellowMat = new T.MeshStandardMaterial({ color: 0xf2c21a, roughness: 0.5 })
  const intercomRedMat = new T.MeshStandardMaterial({ color: 0xc82420, roughness: 0.4 })

  const carLen = 19.0
  const midZ = 12.0

  // Floor & Vaulted Ceiling
  const floor = new T.Mesh(new T.BoxGeometry(2.74, 0.08, carLen), floorMat)
  floor.position.set(0, 0.92, midZ)
  g.add(floor)

  const ceiling = new T.Mesh(new T.BoxGeometry(2.74, 0.12, carLen), ceilingMat)
  ceiling.position.set(0, 3.24, midZ)
  g.add(ceiling)

  // Twin continuous parallel warm-white linear LED diffuser strips + center dark HVAC louvers
  for (const lx of [-0.52, 0.52]) {
    const strip = new T.Mesh(new T.BoxGeometry(0.14, 0.03, carLen - 0.8), ledStripMat)
    strip.position.set(lx, 3.17, midZ)
    g.add(strip)
  }
  const hvac = new T.Mesh(new T.BoxGeometry(0.54, 0.05, carLen - 1.2), darkTrimMat)
  hvac.position.set(0, 3.17, midZ)
  g.add(hvac)

  // Hanging double-sided black passenger info LCD screens along center spine
  for (const sz of [6.5, 12.0, 17.5]) {
    const lcdBox = new T.Mesh(new T.BoxGeometry(0.68, 0.24, 0.05), darkTrimMat)
    lcdBox.position.set(0, 2.86, sz)
    g.add(lcdBox)
    const lcdFace = new T.Mesh(new T.BoxGeometry(0.62, 0.19, 0.06), new T.MeshBasicMaterial({ color: 0x162838 }))
    lcdFace.position.set(0, 2.86, sz)
    g.add(lcdFace)
  }

  // Left & Right Walls (leaving large panoramic windows open so live 3D stations/scenery scroll past!)
  for (const side of [-1, 1]) {
    const wx = side * 1.36
    // Lower wall wainscot
    const lowerWall = new T.Mesh(new T.BoxGeometry(0.08, 0.86, carLen), wallMat)
    lowerWall.position.set(wx, 1.38, midZ)
    g.add(lowerWall)
    // Upper header above windows
    const upperWall = new T.Mesh(new T.BoxGeometry(0.08, 0.52, carLen), wallMat)
    upperWall.position.set(wx, 2.98, midZ)
    g.add(upperWall)

    // Longitudinal overhead grab rail & luggage rack
    const grabBar = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, carLen - 1.0, 8), chromeMat)
    grabBar.rotation.x = Math.PI / 2
    grabBar.position.set(side * 0.72, 2.74, midZ)
    g.add(grabBar)

    const rack = new T.Mesh(new T.BoxGeometry(0.32, 0.025, carLen - 1.4), chromeMat)
    rack.position.set(side * 1.12, 2.72, midZ)
    g.add(rack)

    // Rows of white triangular hanging straps (tsurikawa)
    for (let z = 3.8; z <= 20.2; z += 0.72) {
      const strapCord = new T.Mesh(new T.BoxGeometry(0.016, 0.16, 0.016), strapMat)
      strapCord.position.set(side * 0.72, 2.64, z)
      g.add(strapCord)
      const strapRing = new T.Mesh(new T.TorusGeometry(0.052, 0.011, 6, 3), strapMat)
      strapRing.position.set(side * 0.72, 2.52, z)
      strapRing.rotation.y = Math.PI / 2
      strapRing.rotation.z = Math.PI
      g.add(strapRing)
    }

    // 3 longitudinal 7-seat bench bays between the 4 sliding doors
    const bayCenters = [6.2, 12.0, 17.8]
    for (const bz of bayCenters) {
      // Seat cushion & contoured backrest
      const cushion = new T.Mesh(new T.BoxGeometry(0.48, 0.14, 3.6), seatMat)
      cushion.position.set(side * 1.06, 1.38, bz)
      g.add(cushion)
      const baseBox = new T.Mesh(new T.BoxGeometry(0.42, 0.36, 3.55), wallMat)
      baseBox.position.set(side * 1.09, 1.14, bz)
      g.add(baseBox)
      const backrest = new T.Mesh(new T.BoxGeometry(0.12, 0.48, 3.6), seatMat)
      backrest.position.set(side * 1.26, 1.68, bz)
      g.add(backrest)

      // Frosted-glass end partitions + vertical brushed-stainless stanchion poles
      for (const endDir of [-1, 1]) {
        const ez = bz + endDir * 1.82
        const partBase = new T.Mesh(new T.BoxGeometry(0.48, 0.62, 0.05), wallMat)
        partBase.position.set(side * 1.06, 1.56, ez)
        g.add(partBase)
        const partGlass = new T.Mesh(new T.BoxGeometry(0.44, 0.46, 0.025), frostedMat)
        partGlass.position.set(side * 1.06, 2.08, ez)
        g.add(partGlass)
        const pole = new T.Mesh(new T.CylinderGeometry(0.017, 0.017, 1.82, 8), chromeMat)
        pole.position.set(side * 0.82, 1.86, ez)
        g.add(pole)
      }
      // Center stanchion pole dividing the 7-seat bay
      const midPole = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 1.48, 8), chromeMat)
      midPole.position.set(side * 0.86, 2.02, bz)
      g.add(midPole)

      // Dark window mullion frames around the panoramic window
      for (const mz of [bz - 1.85, bz, bz + 1.85]) {
        const mullion = new T.Mesh(new T.BoxGeometry(0.09, 0.96, 0.09), darkTrimMat)
        mullion.position.set(wx, 2.26, mz)
        g.add(mullion)
      }
    }

    // Sliding door edge vertical yellow safety strips
    for (const dz of [3.5, 9.1, 14.9, 20.5]) {
      for (const dOff of [-0.62, 0.62]) {
        const frame = new T.Mesh(new T.BoxGeometry(0.1, 1.88, 0.08), darkTrimMat)
        frame.position.set(wx, 1.88, dz + dOff)
        g.add(frame)
        const yStrip = new T.Mesh(new T.BoxGeometry(0.11, 1.82, 0.03), doorYellowMat)
        yStrip.position.set(wx - side * 0.01, 1.88, dz + dOff)
        g.add(yStrip)
      }
    }
  }

  // Front bulkhead separating passenger car from cab (with center cab window)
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

  // Red emergency intercom box on bulkhead pillar
  const intercom = new T.Mesh(new T.BoxGeometry(0.14, 0.22, 0.05), intercomRedMat)
  intercom.position.set(0.72, 1.98, 2.63)
  g.add(intercom)

  // Interior warm-white illumination
  for (const lz of [6.5, 13.5, 19.0]) {
    const pt = new T.PointLight(0xfff6e5, 1.4, 11, 1.4)
    pt.position.set(0, 3.0, lz)
    g.add(pt)
  }

  return g
}
