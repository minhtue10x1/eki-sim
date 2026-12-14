import * as T from 'three'
import type { RouteStation } from './driveRoute'

function makeTex(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
  opts: { repeatX?: number; repeatY?: number; srgb?: boolean } = {}
) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = opts.srgb === false ? T.NoColorSpace : T.SRGBColorSpace
  if (opts.repeatX || opts.repeatY) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1)
  }
  tex.anisotropy = 8
  return tex
}

export function createBallastTexture() {
  return makeTex(
    512,
    512,
    c => {
      c.fillStyle = '#484540'
      c.fillRect(0, 0, 512, 512)
      // Crushed gravel stones
      let seed = 1337
      const rnd = () => {
        seed = (seed * 16807) % 2147483647
        return (seed - 1) / 2147483646
      }
      const tones = ['#5a564f', '#3d3a36', '#69655d', '#4f4b46', '#747068', '#33312e']
      for (let i = 0; i < 6500; i++) {
        c.fillStyle = tones[Math.floor(rnd() * tones.length)]
        const x = rnd() * 512
        const y = rnd() * 512
        const r = 2 + rnd() * 5
        c.fillRect(x, y, r, r * (0.7 + rnd() * 0.6))
      }
      // Subtle dark oil streaks along track centers
      const grad = c.createLinearGradient(0, 0, 512, 0)
      grad.addColorStop(0, 'rgba(20,18,16,0.35)')
      grad.addColorStop(0.25, 'rgba(25,22,19,0.55)')
      grad.addColorStop(0.5, 'rgba(40,38,34,0.1)')
      grad.addColorStop(0.75, 'rgba(25,22,19,0.55)')
      grad.addColorStop(1, 'rgba(20,18,16,0.35)')
      c.fillStyle = grad
      c.fillRect(0, 0, 512, 512)
    },
    { repeatX: 1, repeatY: 2 }
  )
}

export function createConcreteTexture() {
  return makeTex(
    256,
    256,
    c => {
      c.fillStyle = '#9b9d98'
      c.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 1800; i++) {
        const v = 135 + Math.floor(Math.random() * 40)
        c.fillStyle = `rgb(${v},${v},${v - 3})`
        c.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4)
      }
      // Panel seam lines
      c.strokeStyle = 'rgba(40,42,40,0.28)'
      c.lineWidth = 2
      for (let y = 0; y < 256; y += 64) {
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(256, y)
        c.stroke()
      }
    },
    { repeatX: 2, repeatY: 16 }
  )
}

export function createPlatformTileTexture() {
  return makeTex(
    256,
    256,
    c => {
      c.fillStyle = '#c9c8c0'
      c.fillRect(0, 0, 256, 256)
      for (let y = 0; y < 256; y += 32) {
        for (let x = 0; x < 256; x += 32) {
          const shade = 192 + Math.floor(((x * 7 + y * 13) % 19) - 9)
          c.fillStyle = `rgb(${shade},${shade},${shade - 4})`
          c.fillRect(x + 1, y + 1, 30, 30)
        }
      }
    },
    { repeatX: 4, repeatY: 42 }
  )
}

// Realistic Japanese concrete/tile manshon & office building facade textures
// (solid concrete corner piers, spandrel bands, recessed dark reflective glass,
// and sparse realistic warm interior lights — NO neon yellow grid!)
export function createBuildingFacadeTextures(_litNight: boolean) {
  const palettes = [
    { wall: '#8f8c84', spandrel: '#75726b', mullion: '#4d4c48' }, // warm grey concrete
    { wall: '#a89f91', spandrel: '#8b8274', mullion: '#5a554c' }, // beige Tokyo manshon tile
    { wall: '#6c737a', spandrel: '#555c63', mullion: '#393f45' }, // modern slate office tower
  ]
  return palettes.map((pal, pIdx) => {
    let seed = 4099 + pIdx * 7919
    const rnd = () => {
      seed = (seed * 48271) % 2147483647
      return (seed - 1) / 2147483646
    }

    const colorTex = makeTex(
      512,
      512,
      c => {
        c.fillStyle = pal.wall
        c.fillRect(0, 0, 512, 512)
        // Subtle concrete weathering noise
        for (let i = 0; i < 3200; i++) {
          const d = Math.floor((rnd() - 0.5) * 18)
          c.fillStyle = d > 0 ? `rgba(255,255,255,0.04)` : `rgba(0,0,0,0.05)`
          c.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 6, 2 + rnd() * 4)
        }
        // Horizontal concrete spandrel floor slabs & balcony shadows
        for (let row = 0; row < 10; row++) {
          const y = row * 51.2
          c.fillStyle = pal.spandrel
          c.fillRect(0, y, 512, 18)
          c.fillStyle = 'rgba(0,0,0,0.18)'
          c.fillRect(0, y + 18, 512, 3)

          // Recessed window bays with solid concrete side piers
          for (let col = 0; col < 6; col++) {
            const x = 22 + col * 80
            // Deep recessed shadow frame
            c.fillStyle = pal.mullion
            c.fillRect(x - 2, y + 20, 60, 28)
            // Dark reflective Japanese office/apartment glass
            const tint = 28 + Math.floor(rnd() * 14)
            c.fillStyle = `rgb(${tint},${tint + 7},${tint + 14})`
            c.fillRect(x, y + 22, 56, 24)
            // Subtle sky sheen on upper glass
            c.fillStyle = 'rgba(175,205,230,0.12)'
            c.fillRect(x + 2, y + 23, 52, 8)
            // Vertical window sash divider
            c.fillStyle = pal.mullion
            c.fillRect(x + 27, y + 22, 2, 24)
          }
        }
        // Solid concrete corner pilasters on left & right edges
        c.fillStyle = pal.wall
        c.fillRect(0, 0, 18, 512)
        c.fillRect(494, 0, 18, 512)
      },
      { repeatX: 1, repeatY: 2 }
    )

    // Sparse, realistic warm interior lights (only ~16% of rooms lit!)
    let eSeed = 4099 + pIdx * 7919
    const eRnd = () => {
      eSeed = (eSeed * 48271) % 2147483647
      return (eSeed - 1) / 2147483646
    }
    const emissiveTex = makeTex(
      512,
      512,
      c => {
        c.fillStyle = '#000000'
        c.fillRect(0, 0, 512, 512)
        for (let row = 0; row < 10; row++) {
          const y = row * 51.2
          for (let col = 0; col < 6; col++) {
            const x = 22 + col * 80
            const r = eRnd()
            if (r > 0.82) {
              const warm = eRnd() > 0.3
              c.fillStyle = warm ? '#ffcf86' : '#cbe8ff'
              c.fillRect(x + 2, y + 24, 52, 20)
              // Curtain / mullion break so it looks like a real room
              c.fillStyle = '#000000'
              c.fillRect(x + 27, y + 22, 2, 24)
            }
          }
        }
      },
      { repeatX: 1, repeatY: 2 }
    )
    return { colorTex, emissiveTex }
  })
}

export function createSkyTexture(mode: 'day' | 'sunset' | 'night') {
  const w = mode === 'night' ? 1024 : 512
  const h = mode === 'night' ? 512 : 256
  return makeTex(w, h, c => {
    const g = c.createLinearGradient(0, 0, 0, h)
    if (mode === 'day') {
      g.addColorStop(0.0, '#1954a6')
      g.addColorStop(0.32, '#468ad4')
      g.addColorStop(0.50, '#a8d1f0')
      g.addColorStop(0.58, '#ddecf7')
      g.addColorStop(1.0, '#6a7882')
    } else if (mode === 'sunset') {
      g.addColorStop(0.0, '#162447')
      g.addColorStop(0.24, '#3c416b')
      g.addColorStop(0.42, '#b85a4a')
      g.addColorStop(0.51, '#f49a4e')
      g.addColorStop(0.58, '#ffd28e')
      g.addColorStop(1.0, '#2c2529')
    } else {
      g.addColorStop(0.0, '#040814')
      g.addColorStop(0.35, '#0b162c')
      g.addColorStop(0.49, '#192944')
      g.addColorStop(0.56, '#2b2c3c')
      g.addColorStop(1.0, '#090d14')
    }
    c.fillStyle = g
    c.fillRect(0, 0, w, h)

    if (mode === 'night') {
      // Crisp pinpoint stars in upper hemisphere
      for (let i = 0; i < 320; i++) {
        const x = Math.random() * w
        const y = Math.random() * (h * 0.44)
        const a = 0.25 + Math.random() * 0.75
        c.fillStyle = `rgba(230,242,255,${a})`
        c.fillRect(x, y, 1.1, 1.1)
      }
      // Warm Tokyo horizon light pollution glow
      const glow = c.createLinearGradient(0, h * 0.46, 0, h * 0.58)
      glow.addColorStop(0, 'rgba(255,170,95,0)')
      glow.addColorStop(0.5, 'rgba(255,155,80,0.22)')
      glow.addColorStop(1, 'rgba(255,155,80,0)')
      c.fillStyle = glow
      c.fillRect(0, h * 0.46, w, h * 0.12)
    } else {
      // Soft cumulus clouds
      for (let i = 0; i < 36; i++) {
        const cx = Math.random() * w
        const cy = 40 + Math.random() * 80
        const rx = 22 + Math.random() * 55
        const ry = 6 + Math.random() * 14
        const cg = c.createRadialGradient(cx, cy, 2, cx, cy, rx)
        const col = mode === 'sunset' ? '255,205,165' : '255,255,255'
        cg.addColorStop(0, `rgba(${col},0.42)`)
        cg.addColorStop(1, `rgba(${col},0)`)
        c.fillStyle = cg
        c.beginPath()
        c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
        c.fill()
      }
    }
  })
}

export function createTrainSideTexture(livery: 'shonan' | 'keihin') {
  return makeTex(1024, 256, c => {
    // Brushed stainless steel base
    const metal = c.createLinearGradient(0, 0, 0, 256)
    metal.addColorStop(0, '#cfd5d8')
    metal.addColorStop(0.5, '#e2e6e8')
    metal.addColorStop(1, '#adb4b8')
    c.fillStyle = metal
    c.fillRect(0, 0, 1024, 256)

    // Livery stripes
    if (livery === 'shonan') {
      c.fillStyle = '#008c45'
      c.fillRect(0, 18, 1024, 8)
      c.fillStyle = '#f68b1e'
      c.fillRect(0, 26, 1024, 8)
      c.fillStyle = '#008c45'
      c.fillRect(0, 168, 1024, 14)
      c.fillStyle = '#f68b1e'
      c.fillRect(0, 182, 1024, 18)
      c.fillStyle = '#008c45'
      c.fillRect(0, 200, 1024, 14)
    } else {
      c.fillStyle = '#00a9e0'
      c.fillRect(0, 18, 1024, 14)
      c.fillRect(0, 174, 1024, 34)
    }

    // 4 double sliding doors + 3 wide passenger windows
    const doorXs = [86, 336, 586, 836]
    for (const dx of doorXs) {
      c.fillStyle = '#9aa2a6'
      c.fillRect(dx, 36, 98, 206)
      c.fillStyle = '#d8dee0'
      c.fillRect(dx + 3, 39, 44, 200)
      c.fillRect(dx + 51, 39, 44, 200)
      // Door glass
      c.fillStyle = '#1b2d38'
      c.fillRect(dx + 9, 58, 32, 82)
      c.fillRect(dx + 57, 58, 32, 82)
      // Warm interior glow through glass
      c.fillStyle = 'rgba(255,232,185,0.28)'
      c.fillRect(dx + 12, 62, 26, 48)
      c.fillRect(dx + 60, 62, 26, 48)
    }
    const winXs = [204, 454, 704]
    for (const wx of winXs) {
      c.fillStyle = '#192933'
      c.fillRect(wx, 58, 114, 86)
      c.fillStyle = 'rgba(255,235,190,0.34)'
      c.fillRect(wx + 4, 62, 106, 56)
      // Window divider
      c.fillStyle = '#2c3840'
      c.fillRect(wx + 55, 58, 4, 86)
    }
    // Side LED destination display
    c.fillStyle = '#0c1014'
    c.fillRect(458, 36, 104, 18)
    c.fillStyle = '#ff9f43'
    c.font = 'bold 12px "Yu Gothic", sans-serif'
    c.textAlign = 'center'
    c.fillText(livery === 'shonan' ? '東海道線 東京' : '京浜東北線 大宮', 510, 49)
  })
}

export function createTrainSideEmissiveTexture() {
  return makeTex(1024, 256, c => {
    c.fillStyle = '#000000'
    c.fillRect(0, 0, 1024, 256)
    const doorXs = [86, 336, 586, 836]
    for (const dx of doorXs) {
      c.fillStyle = '#ffebc0'
      c.fillRect(dx + 11, 61, 28, 76)
      c.fillRect(dx + 59, 61, 28, 76)
    }
    const winXs = [204, 454, 704]
    for (const wx of winXs) {
      c.fillStyle = '#fff0cc'
      c.fillRect(wx + 4, 62, 50, 78)
      c.fillRect(wx + 60, 62, 50, 78)
    }
    // Glowing side LED destination display
    c.fillStyle = '#ff9f43'
    c.fillRect(462, 38, 96, 14)
  })
}

export function createShopSignTexture(variant: number) {
  const signs: [string, string, string, string][] = [
    ['横浜信用金庫', 'YOKOHAMA BANK', '#f4f2e8', '#154b7a'],
    ['鶴見・川崎歯科', '駅 徒歩1分 · 土日診療', '#f2f5f3', '#165a8a'],
    ['珈琲 茶房', 'COFFEE & ROAST', '#3b291f', '#f6e2c2'],
    ['カラオケ 歌のひろば', '24H OPEN', '#9e141c', '#fff4e0'],
    ['京浜ゼミ', '大学受験 個別指導', '#005696', '#ffffff'],
    ['富士薬局', 'くすり・処方せん', '#faf4e6', '#b81d22'],
  ]
  const [title, sub, bg, fg] = signs[variant % signs.length]
  const tex = makeTex(512, 160, c => {
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 160)
    c.strokeStyle = fg
    c.lineWidth = 8
    c.strokeRect(8, 8, 496, 144)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 54px "Yu Gothic", Meiryo, sans-serif'
    c.fillText(title, 256, 68)
    c.font = '700 24px Arial, "Yu Gothic", sans-serif'
    c.fillText(sub, 256, 124)
  })
  return new T.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.48,
    roughness: 0.35,
  })
}

export function createLedBoardMat(st: RouteStation) {
  const tex = makeTex(512, 144, c => {
    c.fillStyle = '#0d1216'
    c.fillRect(0, 0, 512, 144)
    c.fillStyle = st.accentHex
    c.fillRect(0, 0, 512, 8)
    c.fillStyle = '#eef4f7'
    c.font = '700 18px "Yu Gothic", sans-serif'
    c.textAlign = 'left'
    c.fillText(`${st.ja}駅  次の電車  NEXT TRAINS`, 16, 30)
    const rows = [
      ['普通', '#008c45', '17:26', '東　京', '15両'],
      ['快速', '#e87817', '17:31', '大　宮', '10両'],
    ]
    rows.forEach(([tp, col, tm, dest, cars], i) => {
      const y = 52 + i * 44
      c.fillStyle = '#050809'
      c.fillRect(10, y - 4, 492, 38)
      c.fillStyle = col
      c.fillRect(16, y, 82, 30)
      c.fillStyle = '#ffffff'
      c.font = '700 20px "Yu Gothic", sans-serif'
      c.textAlign = 'center'
      c.fillText(tp, 57, y + 22)
      c.fillStyle = '#ff9830'
      c.font = '700 24px Consolas, monospace'
      c.fillText(tm, 160, y + 23)
      c.fillStyle = '#ffb347'
      c.font = '700 24px "Yu Gothic", sans-serif'
      c.fillText(dest, 290, y + 23)
      c.fillStyle = '#7dff8e'
      c.font = '700 22px "Yu Gothic", sans-serif'
      c.fillText(cars, 435, y + 23)
    })
  })
  return new T.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  })
}

export function createStationSignMat(st: RouteStation) {
  const tex = makeTex(512, 160, c => {
    c.fillStyle = '#f4f7f2'
    c.fillRect(0, 0, 512, 160)
    c.fillStyle = '#1f8037'
    c.fillRect(0, 94, 512, 24)
    c.fillStyle = st.accentHex
    c.fillRect(236, 94, 40, 24)
    c.fillStyle = st.accentHex
    c.fillRect(22, 18, 66, 66)
    c.fillStyle = '#ffffff'
    c.fillRect(30, 26, 50, 50)
    c.fillStyle = '#121820'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '800 18px Arial'
    c.fillText(st.code.slice(0, 2), 55, 42)
    c.font = '800 24px Arial'
    c.fillText(st.code.slice(2), 55, 64)
    c.font = '700 54px "Yu Gothic", Meiryo, sans-serif'
    c.fillText(st.ja, 268, 54)
    c.font = '700 28px Arial'
    c.fillText(st.en, 256, 140)
  })
  return new T.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  })
}

export function createStopMarkerMat(accentHex: string) {
  const tex = makeTex(128, 192, c => {
    c.fillStyle = '#14181c'
    c.fillRect(0, 0, 128, 192)
    c.fillStyle = accentHex
    c.fillRect(0, 0, 128, 22)
    c.fillStyle = '#f8f8f4'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 76px "Yu Gothic", sans-serif'
    c.fillText('停', 64, 88)
    c.font = '800 26px Arial'
    c.fillText('STOP', 64, 154)
  })
  return new T.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  })
}

export function createClipboardTexture() {
  return makeTex(256, 340, c => {
    c.fillStyle = '#e8e4d8'
    c.fillRect(0, 0, 256, 340)
    c.fillStyle = '#1e272e'
    c.fillRect(0, 0, 256, 44)
    c.fillStyle = '#ffffff'
    c.font = 'bold 18px "Yu Gothic", sans-serif'
    c.textAlign = 'center'
    c.fillText('運転時刻表  1714A', 128, 28)
    const rows = [
      ['鶴　見', '0.00', '17:24'],
      ['川　崎', '1.15', '17:27'],
      ['蒲　田', '2.35', '17:30'],
      ['大井町', '3.50', '17:33'],
      ['品　川', '4.65', '17:36'],
      ['新　橋', '5.85', '17:39'],
      ['東　京', '6.95', '17:42'],
    ]
    c.textAlign = 'left'
    c.font = 'bold 17px "Yu Gothic", monospace'
    rows.forEach(([name, km, tm], i) => {
      const y = 78 + i * 36
      c.strokeStyle = '#bbb6a8'
      c.beginPath()
      c.moveTo(12, y + 10)
      c.lineTo(244, y + 10)
      c.stroke()
      c.fillStyle = '#1b2024'
      c.fillText(name, 16, y)
      c.fillStyle = '#556068'
      c.fillText(km + 'k', 102, y)
      c.fillStyle = '#c0392b'
      c.fillText(tm, 178, y)
    })
  })
}

export function createCabMetalTexture() {
  return makeTex(256, 256, c => {
    c.fillStyle = '#8b8a82'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 4000; i++) {
      const v = 115 + Math.floor(Math.random() * 44)
      c.fillStyle = `rgba(${v},${v},${v - 5},0.35)`
      c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
    }
  })
}

export function createRadioPanelTexture() {
  return makeTex(256, 256, c => {
    c.fillStyle = '#25292e'
    c.fillRect(0, 0, 256, 256)
    const labels = ['Man', 'PA', 'Dest', 'Info']
    labels.forEach((lbl, i) => {
      const x = 16 + i * 58
      c.fillStyle = '#d4d6d2'
      c.fillRect(x, 22, 48, 22)
      c.fillStyle = '#181c20'
      c.font = 'bold 13px Arial'
      c.textAlign = 'center'
      c.fillText(lbl, x + 24, 38)
      // Toggle switch
      c.fillStyle = '#121518'
      c.beginPath()
      c.arc(x + 24, 72, 12, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#9aa4ac'
      c.beginPath()
      c.arc(x + 24, 72, 6, 0, Math.PI * 2)
      c.fill()
    })
    // Recessed cyan radio screen
    c.fillStyle = '#0c1c24'
    c.fillRect(20, 122, 216, 54)
    c.fillStyle = '#38d9f5'
    c.font = 'bold 18px Consolas, monospace'
    c.textAlign = 'left'
    c.fillText('CH-04  JR-EAST', 32, 148)
    c.fillStyle = '#8ce9f9'
    c.font = '13px Consolas, monospace'
    c.fillText('RX OK · DIGITAL RADIO', 32, 168)
    // Keypad dots
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 5; col++) {
        c.fillStyle = '#3b424a'
        c.fillRect(24 + col * 42, 190 + r * 18, 30, 12)
      }
    }
  })
}

export function createMoquetteTexture() {
  return makeTex(
    256,
    256,
    c => {
      c.fillStyle = '#cf8f28'
      c.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 6000; i++) {
        const pick = Math.random()
        c.fillStyle = pick > 0.65 ? '#e0a63b' : pick > 0.3 ? '#b87a1e' : '#9c6618'
        c.fillRect(Math.random() * 256, Math.random() * 256, 3, 2)
      }
      // Subtle woven seat dividers
      c.fillStyle = 'rgba(70,40,10,0.22)'
      for (let x = 0; x < 256; x += 64) c.fillRect(x, 0, 3, 256)
    },
    { repeatX: 4, repeatY: 1 }
  )
}

export function createLinoleumTexture() {
  return makeTex(
    256,
    256,
    c => {
      c.fillStyle = '#d6cfc0'
      c.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 3000; i++) {
        const v = 198 + Math.floor(Math.random() * 26)
        c.fillStyle = `rgba(${v},${v - 5},${v - 14},0.35)`
        c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
      }
      // Center seam lines & hatch outline
      c.strokeStyle = 'rgba(95,90,82,0.32)'
      c.lineWidth = 2
      c.beginPath()
      c.moveTo(128, 0)
      c.lineTo(128, 256)
      c.stroke()
      c.strokeRect(84, 56, 88, 144)
    },
    { repeatX: 1, repeatY: 6 }
  )
}

export function createCabConsoleTexture() {
  return makeTex(256, 256, c => {
    c.fillStyle = '#1f252d'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 5000; i++) {
      const v = 24 + Math.floor(Math.random() * 24)
      c.fillStyle = `rgba(${v},${v + 4},${v + 9},0.42)`
      c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
    }
  })
}

export function createPrioritySeatTexture() {
  return makeTex(
    256,
    256,
    c => {
      c.fillStyle = '#244a7c'
      c.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 5000; i++) {
        const pick = Math.random()
        c.fillStyle = pick > 0.7 ? '#3463a0' : pick > 0.35 ? '#1c3b66' : '#8a2f3a'
        c.fillRect(Math.random() * 256, Math.random() * 256, 3, 2)
      }
      c.fillStyle = 'rgba(255,255,255,0.14)'
      for (let x = 24; x < 256; x += 64) {
        c.beginPath()
        c.arc(x, 128, 12, 0, Math.PI * 2)
        c.fill()
      }
    },
    { repeatX: 2, repeatY: 1 }
  )
}

export function createDoorMatTexture() {
  return makeTex(256, 128, c => {
    c.fillStyle = '#eab628'
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#c99616'
    for (let y = 12; y < 120; y += 18) {
      for (let x = 12; x < 248; x += 18) {
        c.beginPath()
        c.arc(x, y, 4.2, 0, Math.PI * 2)
        c.fill()
      }
    }
    c.strokeStyle = '#8f690c'
    c.lineWidth = 4
    c.strokeRect(4, 4, 248, 120)
  })
}

export function createHangingAdTexture(variant: number) {
  const ads: [string, string, string, string, string][] = [
    ['LAZONA 川崎プラザ', 'AUTUMN FAIR · 駅直結', '#f6f2e8', '#d95b16', '#24292e'],
    ['横浜みなとみらい', 'BAYSIDE CRUISE & VIEW', '#0f2c4c', '#58c4f6', '#ffffff'],
    ['鎌倉・江ノ島', '週末きっぷで行く古都の旅', '#f4f0e4', '#1f7a4c', '#1e2420'],
    ['JR EAST  Suica', 'タッチでスムーズ、毎日をもっと便利に', '#e8f5ec', '#0f8c46', '#16281e'],
  ]
  const [title, sub, bg, accent, ink] = ads[variant % ads.length]
  const tex = makeTex(512, 320, c => {
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 320)
    c.fillStyle = accent
    c.fillRect(0, 0, 512, 42)
    c.fillRect(0, 286, 512, 34)
    c.fillStyle = '#ffffff'
    c.font = '700 18px Arial, "Yu Gothic", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('JR EAST TRAIN CHANNEL', 256, 22)
    c.fillStyle = ink
    c.font = '900 46px "Yu Gothic", Meiryo, sans-serif'
    c.fillText(title, 256, 134)
    c.fillStyle = accent
    c.font = '700 24px "Yu Gothic", Arial, sans-serif'
    c.fillText(sub, 256, 206)
  })
  return new T.MeshStandardMaterial({ map: tex, roughness: 0.55, side: T.DoubleSide })
}

// Live Above-Door JR East E233 Passenger Information LCD (トレインチャンネル)
export class PassengerDisplays {
  readonly routeTex: T.CanvasTexture
  readonly infoTex: T.CanvasTexture
  private rCtx: CanvasRenderingContext2D

  constructor() {
    const rCanvas = document.createElement('canvas')
    rCanvas.width = 512
    rCanvas.height = 256
    this.rCtx = rCanvas.getContext('2d')!
    this.routeTex = new T.CanvasTexture(rCanvas)
    this.routeTex.colorSpace = T.SRGBColorSpace

    this.infoTex = makeTex(512, 256, c => {
      c.fillStyle = '#0e1d2e'
      c.fillRect(0, 0, 512, 256)
      c.fillStyle = '#00a9e0'
      c.fillRect(0, 0, 512, 42)
      c.fillStyle = '#ffffff'
      c.font = '700 20px "Yu Gothic", sans-serif'
      c.textAlign = 'left'
      c.fillText('JR東日本 トレインチャンネル', 18, 28)
      c.fillStyle = '#f8fafc'
      c.font = '700 32px "Yu Gothic", sans-serif'
      c.fillText('東京・横浜 今日の天気', 28, 102)
      c.fillStyle = '#ffbe4f'
      c.beginPath()
      c.arc(92, 178, 34, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#ffffff'
      c.font = '700 44px Consolas, monospace'
      c.fillText('21°C / 14°C', 156, 172)
      c.fillStyle = '#94c5e8'
      c.font = '600 20px "Yu Gothic", sans-serif'
      c.fillText('晴れ · 降水確率 10%', 156, 212)
    })
  }

  update(stations: readonly RouteStation[], nextIdx: number, doorsOpen: boolean, distToStop: number) {
    const c = this.rCtx
    const st = stations[Math.min(nextIdx, stations.length - 1)]
    c.fillStyle = '#f4f6f8'
    c.fillRect(0, 0, 512, 256)
    // Top JR East header bar
    c.fillStyle = '#182430'
    c.fillRect(0, 0, 512, 86)
    c.fillStyle = st.accentHex
    c.fillRect(0, 82, 512, 6)

    c.fillStyle = '#94a8b8'
    c.font = '700 16px Arial, "Yu Gothic", sans-serif'
    c.textAlign = 'left'
    c.fillText(doorsOpen ? 'ただいま停車中 · NOW STOPPING' : 'つぎは · NEXT', 20, 26)
    c.fillStyle = '#ffffff'
    c.font = '900 38px "Yu Gothic", Meiryo, sans-serif'
    c.fillText(`${st.ja}  ${st.en}`, 20, 66)

    // Right side distance / doors open pill
    c.fillStyle = doorsOpen ? '#e67e22' : '#0f7a44'
    c.fillRect(356, 18, 140, 48)
    c.fillStyle = '#ffffff'
    c.font = '700 18px "Yu Gothic", Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText(
      doorsOpen ? '右側ドア開' : distToStop >= 1000 ? `${(distToStop / 1000).toFixed(1)} km` : `${Math.round(distToStop)} m`,
      426,
      48
    )

    // 7-station horizontal route line diagram
    c.fillStyle = '#f68b1e'
    c.fillRect(38, 152, 436, 12)
    stations.forEach((sItem, i) => {
      const x = 44 + (i / (stations.length - 1)) * 424
      const passed = i < nextIdx
      const isCur = i === nextIdx
      c.fillStyle = isCur ? '#ef4444' : passed ? '#94a3b8' : '#ffffff'
      c.strokeStyle = isCur ? '#ef4444' : '#182430'
      c.lineWidth = 3
      c.beginPath()
      c.arc(x, 158, isCur ? 11 : 8, 0, Math.PI * 2)
      c.fill()
      c.stroke()

      c.fillStyle = isCur ? '#c0392b' : passed ? '#94a3b8' : '#182430'
      c.font = isCur ? '900 17px "Yu Gothic", sans-serif' : '700 15px "Yu Gothic", sans-serif'
      c.textAlign = 'center'
      c.fillText(sItem.ja, x, 198)
      c.font = '600 11px Arial'
      c.fillText(sItem.code, x, 222)
    })

    this.routeTex.needsUpdate = true
  }
}

// --- LIVE IN-CAB DUAL LCD DISPLAYS (exact tokyo-subway-sim glass cockpit) ---
export class CabDisplays {
  readonly leftTex: T.CanvasTexture
  readonly rightTex: T.CanvasTexture
  private lCtx: CanvasRenderingContext2D
  private rCtx: CanvasRenderingContext2D

  constructor() {
    const lCanvas = document.createElement('canvas')
    lCanvas.width = 512
    lCanvas.height = 384
    this.lCtx = lCanvas.getContext('2d')!
    this.leftTex = new T.CanvasTexture(lCanvas)
    this.leftTex.colorSpace = T.SRGBColorSpace

    const rCanvas = document.createElement('canvas')
    rCanvas.width = 512
    rCanvas.height = 384
    this.rCtx = rCanvas.getContext('2d')!
    this.rightTex = new T.CanvasTexture(rCanvas)
    this.rightTex.colorSpace = T.SRGBColorSpace
  }

  update(params: {
    speedKmh: number
    limitKmh: number
    notch: number
    doorsOpen: boolean
    nextStation: RouteStation
    distToStop: number
    autoRide: boolean
  }) {
    this.drawLeft(params.speedKmh, params.limitKmh, params.notch)
    this.drawRight(params.nextStation, params.distToStop, params.doorsOpen, params.autoRide)
    this.leftTex.needsUpdate = true
    this.rightTex.needsUpdate = true
  }

  private drawLeft(speedKmh: number, limitKmh: number, notch: number) {
    const c = this.lCtx
    c.fillStyle = '#091017'
    c.fillRect(0, 0, 512, 384)
    // Header strip
    c.fillStyle = '#142230'
    c.fillRect(0, 0, 512, 42)
    c.fillStyle = '#7dffb3'
    c.font = 'bold 20px Consolas, monospace'
    c.textAlign = 'left'
    c.fillText('ATS-P  ACTIVE', 18, 28)
    c.fillStyle = '#ff6b6b'
    c.textAlign = 'right'
    c.fillText(`LIMIT ${limitKmh}`, 492, 28)

    // Analog speedometer dial
    const cx = 195, cy = 216, r = 132
    c.strokeStyle = '#24384a'
    c.lineWidth = 14
    c.beginPath()
    c.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25)
    c.stroke()

    // Limit arc
    const startAng = Math.PI * 0.75
    const sweep = Math.PI * 1.5
    const limitAng = startAng + (Math.min(120, limitKmh) / 120) * sweep
    c.strokeStyle = '#22c55e'
    c.lineWidth = 8
    c.beginPath()
    c.arc(cx, cy, r - 12, startAng, limitAng)
    c.stroke()

    // Ticks & numbers
    c.fillStyle = '#cbd8e2'
    c.font = 'bold 17px Arial'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let v = 0; v <= 120; v += 20) {
      const a = startAng + (v / 120) * sweep
      c.fillText(String(v), cx + Math.cos(a) * (r - 36), cy + Math.sin(a) * (r - 36))
    }

    // Needle
    const spdAng = startAng + (Math.min(120, speedKmh) / 120) * sweep
    c.strokeStyle = speedKmh > limitKmh + 2 ? '#ff4d4f' : '#ff9f43'
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(cx, cy)
    c.lineTo(cx + Math.cos(spdAng) * (r - 18), cy + Math.sin(spdAng) * (r - 18))
    c.stroke()
    c.fillStyle = '#eef4f8'
    c.beginPath()
    c.arc(cx, cy, 10, 0, Math.PI * 2)
    c.fill()

    // Digital readout inside dial
    c.fillStyle = speedKmh > limitKmh + 2 ? '#ff6b6b' : '#ffffff'
    c.font = 'bold 54px Consolas, monospace'
    c.fillText(String(Math.round(speedKmh)), cx, cy + 56)
    c.fillStyle = '#8aa0b0'
    c.font = 'bold 16px Arial'
    c.fillText('km/h', cx, cy + 92)

    // Right side vertical Power / Brake notch bar
    const bx = 376, by = 68, bw = 104, bh = 280
    c.fillStyle = '#111c26'
    c.fillRect(bx, by, bw, bh)
    c.strokeStyle = '#2b4052'
    c.lineWidth = 2
    c.strokeRect(bx, by, bw, bh)

    const notchLabel = notch === -8 ? 'EB' : notch < 0 ? `B${-notch}` : notch === 0 ? 'N' : `P${notch}`
    c.fillStyle = notch > 0 ? '#2ecc71' : notch < 0 ? '#f68b1e' : '#7cd8ff'
    c.font = 'bold 38px Consolas, monospace'
    c.fillText(notchLabel, bx + bw * 0.5, by + 44)

    // Bar segments
    const midY = by + 165
    c.fillStyle = '#314454'
    c.fillRect(bx + 18, midY - 2, bw - 36, 4)
    if (notch > 0) {
      const h = (notch / 4) * 78
      c.fillStyle = '#2ecc71'
      c.fillRect(bx + 24, midY - h - 4, bw - 48, h)
    } else if (notch < 0) {
      const h = (Math.abs(notch) / 8) * 96
      c.fillStyle = notch === -8 ? '#e74c3c' : '#f68b1e'
      c.fillRect(bx + 24, midY + 4, bw - 48, h)
    }
  }

  private drawRight(st: RouteStation, distToStop: number, doorsOpen: boolean, autoRide: boolean) {
    const c = this.rCtx
    c.fillStyle = '#0a1219'
    c.fillRect(0, 0, 512, 384)
    c.fillStyle = '#162635'
    c.fillRect(0, 0, 512, 46)
    c.fillStyle = '#e6f0f5'
    c.font = 'bold 20px "Yu Gothic", sans-serif'
    c.textAlign = 'left'
    c.fillText('TIMS  1714A · 東京行', 18, 30)
    c.fillStyle = autoRide ? '#7dffb3' : '#7cd8ff'
    c.textAlign = 'right'
    c.fillText(autoRide ? 'AUTO' : 'MANUAL', 492, 30)

    // Next station box (extra top margin so hood lip never clips it)
    c.fillStyle = '#111d28'
    c.fillRect(18, 70, 476, 108)
    c.fillStyle = st.accentHex
    c.fillRect(18, 70, 10, 108)
    c.fillStyle = '#9bb0be'
    c.font = 'bold 15px Arial'
    c.textAlign = 'left'
    c.fillText('NEXT STATION', 40, 96)
    c.fillStyle = '#ffffff'
    c.font = 'bold 28px "Yu Gothic", sans-serif'
    c.fillText(`${st.code} ${st.ja} ${st.en}`, 40, 140)
    c.fillStyle = '#7dffb3'
    c.font = 'bold 24px Consolas, monospace'
    c.textAlign = 'right'
    const distTxt = distToStop >= 1000 ? `${(distToStop / 1000).toFixed(2)} km` : `${Math.round(distToStop)} m`
    c.fillText(distTxt, 480, 140)

    // Doors status banner
    c.fillStyle = doorsOpen ? '#8c3b14' : '#114d32'
    c.fillRect(18, 190, 476, 48)
    c.fillStyle = '#ffffff'
    c.font = 'bold 22px Arial'
    c.textAlign = 'center'
    c.fillText(doorsOpen ? 'DOORS: RIGHT OPEN' : 'DOORS: CLOSED · INTERLOCK OK', 256, 221)

    // 6-car train diagram
    for (let i = 0; i < 6; i++) {
      const x = 22 + i * 79
      c.fillStyle = '#1b2b38'
      c.fillRect(x, 260, 71, 66)
      c.strokeStyle = doorsOpen ? '#ff9f43' : '#2ecc71'
      c.lineWidth = 3
      c.strokeRect(x, 260, 71, 66)
      c.fillStyle = '#dce7ee'
      c.font = 'bold 22px Consolas, monospace'
      c.fillText(String(i + 1), x + 35, 294)
      c.fillStyle = doorsOpen ? '#ff9f43' : '#2ecc71'
      c.font = 'bold 12px Arial'
      c.fillText(doorsOpen ? 'OPEN' : 'OK', x + 35, 316)
    }

    // Bottom TIMS tabs
    const tabs = ['Status', 'Equip', 'Info', 'A/C', 'Route']
    tabs.forEach((tab, i) => {
      c.fillStyle = i === 0 ? '#23445e' : '#121d26'
      c.fillRect(18 + i * 96, 342, 90, 30)
      c.fillStyle = '#d4e2ea'
      c.font = 'bold 14px Arial'
      c.fillText(tab, 63 + i * 96, 362)
    })
  }
}
