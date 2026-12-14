import * as T from 'three'
import { box, label, paint, rod, slab } from './parts'
import { group, rect, sheet, txt } from './stationArt'
import { batchScene } from './batch'
import { compressCanvases } from './compress'
import { lightMaterials } from './materials'
import { nose, trainLength, trainSpeed } from './daylight'
import { isKawasaki } from './stationConfig'

const silver=paint(0xc1c4c1,.39,.57)
const shade=paint(0x7e8584,.42,.7)
const edge=paint(0xced3cf,.29,.76)
const rubber=paint(0x1b2122,.49,.2)
const enamel=paint(0xe3e1d4,.38,.24)
const seats=paint(0x2d5b88,.76,0)
const dark=paint(0x343536,.59,.54)
const warm=paint(0xfff6df,.46,.07,1.67)
const windscreen=paint(0x233238,.16,.55)
const glass=new T.MeshStandardMaterial({
  color:0x1a373b,roughness:.12,metalness:.33,transparent:true,opacity:.56,depthWrite:false,
})

type Livery = {
  primary: T.MeshStandardMaterial
  secondary?: T.MeshStandardMaterial
  badgeBg: string
  typeJa: string
  typeEn: string
  destJa: string
  destEn: string
  runNo: string
  cars: number
}

const keihinLivery: Livery = {
  primary: paint(0x00a9e0, .40, .24),
  badgeBg: '#008ec8',
  typeJa: '各駅停車',
  typeEn: 'Local',
  destJa: '大　宮',
  destEn: 'Ōmiya',
  runNo: '1714 A',
  cars: 10,
}

const tokaidoLivery: Livery = {
  primary: paint(0x008c45, .42, .22),
  secondary: paint(0xf68b1e, .42, .22),
  badgeBg: '#e87817',
  typeJa: '東海道線',
  typeEn: 'Tōkaidō',
  destJa: '熱　海',
  destEn: 'Atami',
  runNo: '1873 E',
  cars: 10,
}

const tokaidoNorthLivery: Livery = {
  primary: paint(0x008c45, .42, .22),
  secondary: paint(0xf68b1e, .42, .22),
  badgeBg: '#008c45',
  typeJa: '上野東京',
  typeEn: 'Ueno-Tokyo',
  destJa: '籠　原',
  destEn: 'Kagohara',
  runNo: '1872 E',
  cars: 10,
}

function screens(livery: Livery) {
  const destination=label(800,140,c=>{
    rect(c,'#0b1010',0,0,800,140)
    rect(c,livery.badgeBg,11,10,284,120)
    txt(c,livery.typeJa,152,60,62,'white')
    txt(c,livery.typeEn,151,112,30,'white')
    txt(c,livery.destJa,550,58,85,'#fff2c9')
    txt(c,livery.destEn,544,114,38,'#ffedcc')
    for(let j=0;j<800;j+=4)rect(c,'#0403028c',j,0,1,140)
    for(let j=0;j<140;j+=4)rect(c,'#04030277',0,j,800,1)
  },1.65)
  const notice=label(256,160,c=>{
    rect(c,'#fffaf2',0,0,256,160)
    rect(c,'#2c576d',0,0,256,60)
    txt(c,'優先席',128,33,47,'#fffaf2')
    txt(c,'Priority Seats',128,83,26)
    for (let i=0;i<4;i++){
      rect(c,'#245470',18+i*57,105,49,49,7)
      txt(c,'♿',42+i*57,132,31,'white')
    }
  })
  const number=label(256,88,c=>{
    rect(c,'#111517',0,0,256,88)
    txt(c,livery.runNo,128,45,60,'#fff2c9')
  },1.65)
  return {destination,notice,number}
}

function chassis(g:T.Group,power:boolean) {
  box(g,dark,0,-.126,0,2.69,.284,19.57)
  box(g,shade,0,-.352,.42,2.34,.448,7.13)
  for(const z of [-6.67,6.67]) {
    box(g,dark,0,-.559,z,1.76,.489,3.24)
    for(const k of [-1,1]) {
      const dz=z+k*.99
      rod(g,dark,-.689,-.68,dz,.689,-.68,dz,.416,16)
      rod(g,shade,-.821,-.68,dz,.821,-.68,dz,.18,12)
    }
  }
  slab(g,silver,0,2.496,0,2.849,.46,19.55,.213)
  box(g,shade,0,2.785,0,1.84,.204,4.9)
  box(g,silver,0,2.897,0,1.789,.042,4.64)
  for(let i=-12;i<=12;i++)box(g,dark,0,2.801,i*.176,1.848,.107,.081)
  if(power) {
    box(g,dark,0,2.744,5.72,1.629,.144,1.994)
    for(const s of [-1,1]){
      const x=s*.24
      rod(g,dark,x,2.785,5.34,x,3.43,6.71,.046)
      rod(g,dark,x,3.43,6.71,x,3.935,5.47,.032)
      rod(g,shade,x,3.43,6.71,x,3.924,5.71,.021)
    }
    for(const k of [-1,1])rod(g,dark,-.786,3.97,5.6+k*.129,.786,3.97,5.6+k*.129,.025)
  }
}

// Geometry inside the cars continues behind the tinted sliding windows.
function carriage(g:T.Group,i:number,art:ReturnType<typeof screens>,livery:Livery) {
  chassis(g,i%3===2)
  const cab=i===0||i===livery.cars-1
  const stripeMain=livery.primary
  const stripeAlt=livery.secondary??livery.primary
  for(const s of [-1,1]) {
    const side=group(g,s*1.426,0,0,s*Math.PI/2)
    box(side,silver,0,.332,0,19.511,.802,.044)
    box(side,silver,0,2.141,0,19.501,.531,.054)
    if(livery.secondary) {
      // Shōnan dual stripe: green-orange-green
      box(side,stripeMain,0,.525,.025,19.52,.072,.011)
      box(side,stripeAlt,0,.445,.025,19.52,.092,.011)
      box(side,stripeMain,0,.365,.025,19.52,.072,.011)
      box(side,stripeAlt,0,2.356,.031,19.52,.028,.008)
      box(side,stripeMain,0,2.326,.031,19.52,.028,.008)
    } else {
      box(side,stripeMain,0,.462,.025,19.52,.216,.011)
      box(side,stripeMain,0,2.348,.031,19.52,.044,.008)
    }
    box(side,edge,0,.032,.047,19.53,.049,.054)
    rod(side,warm,-9.653,2.196,-.754,9.653,2.196,-.754,.037)
    for(const t of [-1,1])box(side,silver,9.132*t,1.288,0,1.244,1.31,.057)
    for(const x of [-7.5,-2.5,2.5,7.5]) {
      box(side,silver,x,1.323,0,2.061,1.22,.058)
      box(side,rubber,x,1.065,.036,1.397,2.075,.038)
      for(const d of [-1,1]) {
        const px=x+.34*d
        box(side,shade,px,1.067,.063,.656,2.034,.029)
        box(side,edge,px,1.062,.08,.638,1.997,.01)
        slab(side,rubber,px,1.362,.095,.463,1.058,.039,.019)
        box(side,windscreen,px,1.36,.119,.402,.976,.015)
        box(side,enamel,px,1.255,.129,.391,.093,.004)
        box(side,stripeAlt,px,1.257,.132,.381,.026,.003)
        box(side,shade,px+d*.307,1.057,.087,.024,2,.025)
        box(side,rubber,px+d*.374,.89,.079,.026,.26,.012)
      }
      box(side,dark,x,2.18,.041,.056,.122,.042)
      box(side,paint(0xd47345,.26,.32),x,2.188,.066,.04,.064,.021)
    }
    for(const x of [-5,0,5]) {
      box(side,seats,x,.445,-2.383,3.289,.173,.516)
      box(side,seats,x,.729,-2.574,3.292,.526,.126)
      for(const y of [.749,1.858])box(side,rubber,x,y,.019,3.005,.066,.053)
      for(const d of [-1,1]){
        box(side,glass,x+d*.741,1.306,.032,1.47,1.08,.012)
        box(side,shade,x+d*1.464,1.306,.035,.039,1.124,.051)
        rod(side,edge,x+d*1.487,.343,-.457,x+d*1.487,2.201,-.457,.021)
      }
      box(side,rubber,x,1.298,.048,.051,1.092,.041)
      box(side,edge,x+.004,1.29,.069,.023,1.094,.015)
      box(side,shade,x,1.004,.039,2.93,.024,.022)
      for(let j=-3;j<=3;j++) {
        const dx=x+.386*j
        box(side,enamel,dx,2.033,-.726,.028,.297,.025)
        rod(side,enamel,dx,1.909,-.726,dx-.062,1.808,-.726,.014,5)
        rod(side,enamel,dx,1.909,-.726,dx+.062,1.808,-.726,.014,5)
        box(side,enamel,dx,1.808,-.726,.125,.022,.023)
      }
    }
    sheet(side,art.destination,4.383,2.122,.06,1.39,.244)
    sheet(side,art.notice,-5.963,1.236,.058,.46,.287)
    const plate=label(128,128,c=>{
      rect(c,'#383f42',0,0,128,128)
      txt(c,String(i+1),64,66,95,'#fffff8')
    })
    sheet(side,plate,8.435,1.809,.056,.228,.228)
    if(cab) {
      const end=(i===0?-1:1)*s
      box(side,rubber,end*9.082,1.406,.04,.692,1.268,.042)
      box(side,windscreen,end*9.082,1.418,.067,.642,1.184,.025)
    }
  }
  for(const d of [-1,1]) {
    box(g,shade,0,1.203,d*9.702,2.815,2.435,.079)
    if((i===0 && d===1)||(i===livery.cars-1 && d===-1))continue
    box(g,rubber,0,1.028,d*9.862,1.876,2.269,.274)
    for(let j=0;j<3;j++)box(g,dark,0,1.056,d*(9.775+j*.092),1.972,2.367,.045)
  }
  if(cab) noseEnd(g,i===0,art,livery)
}

function noseEnd(g:T.Group,lead:boolean,art:ReturnType<typeof screens>,livery:Livery) {
  const n=group(g,0,0,lead?9.75:-9.75,lead?0:Math.PI)
  slab(n,enamel,0,1.273,0,2.88,2.758,.449,.204)
  slab(n,rubber,0,1.564,.175,2.694,2.035,.195,.095)
  slab(n,windscreen,0,1.532,.25,2.543,1.325,.085,.038)
  box(n,shade,0,1.532,.302,.042,1.336,.025)
  if(livery.secondary) {
    box(n,livery.primary,0,.53,.231,2.727,.13,.033)
    box(n,livery.secondary,0,.39,.231,2.727,.15,.033)
    box(n,livery.primary,0,.25,.231,2.727,.12,.033)
  } else {
    box(n,livery.primary,0,.425,.231,2.727,.38,.033)
  }
  box(n,shade,0,-.187,.01,2.564,.388,.272)
  box(n,dark,0,-.184,.198,.698,.457,.262)
  sheet(n,art.destination,.089,2.371,.287,1.428,.246)
  sheet(n,art.number,-.898,.739,.289,.571,.173)
  for(const s of [-1,1]) {
    box(n,lead?paint(0xffefc5,.2,.2,6.3):paint(0xcb2208,.2,.2,3),s*1.012,2.363,.279,.29,.142,.021)
    rod(n,rubber,s*.713,.939,.316,s*.366,1.296,.316,.019)
    box(n,dark,s*.488,1.171,.339,.734,.032,.026,0,0,s*.211)
    box(n,edge,s*.835,-.485,.026,.689,.352,.257,.34)
  }
}

async function buildTrainMesh(scene:T.Scene,probes:T.Data3DTexture,livery:Livery) {
  const root=new T.Group()
  const art=screens(livery)
  for(let i=0;i<livery.cars;i++)carriage(group(root,0,0,-10-i*20),i,art,livery)
  const cars=await batchScene(root)
  scene.add(cars)
  cars.traverse(o=>{
    if(o instanceof T.Mesh) {
      o.castShadow=false
      o.material=o.material.clone()
    }
  })
  await compressCanvases([cars])
  lightMaterials(cars,probes,true)
  return cars
}

// Reusable photorealistic E233 car builder for Drive Mode (exact station-grade detail!)
export function createDetailedE233Car(
  carIndex: number,
  totalCars: number,
  style: 'shonan' | 'keihin'
): T.Group {
  const livery: Livery = {
    ...(style === 'shonan' ? tokaidoNorthLivery : keihinLivery),
    cars: totalCars,
  }
  const art = screens(livery)
  const car = new T.Group()
  // In train.ts, lead cab (i=0) faces +Z; rotate 180 deg around Y so local -Z is forward!
  const inner = new T.Group()
  inner.rotation.y = Math.PI
  carriage(inner, carIndex, art, livery)
  // Raise so wheel bottoms sit cleanly on the rail crown (rail crown y = +0.145, wheel bottom in carriage is y = -1.096)
  inner.position.y = 1.24
  car.add(inner)
  return car
}

export async function passingTrain(scene:T.Scene,probes:T.Data3DTexture) {
  if (isKawasaki()) {
    // Kawasaki Tōkaidō Line:
    // - Track 1 (x = -5.99, northbound +Z): Ueno-Tokyo / Tōkaidō E233-3000 (Shōnan)
    // - Track 2 (x = +5.99, southbound -Z): Tōkaidō E233-3000 (Shōnan)
    // - Parallel corridor (x = -10.55, northbound +Z): Keihin-Tōhoku E233-1000 (Sky Blue)
    const [tokaidoNorth, tokaidoSouth, keihinParallel] = await Promise.all([
      buildTrainMesh(scene, probes, tokaidoNorthLivery),
      buildTrainMesh(scene, probes, tokaidoLivery),
      buildTrainMesh(scene, probes, keihinLivery),
    ])
    tokaidoSouth.rotation.y = Math.PI
    const southSpeed = 17.5
    const southLength = tokaidoLivery.cars * 20
    const parallelSpeed = 16.0
    const parallelLength = keihinLivery.cars * 20

    return (t:number)=>{
      const front=((t+5)%50)*trainSpeed-180
      tokaidoNorth.position.set(-5.99,0,front)
      nose.value=front
      tokaidoNorth.visible=front<trainLength+180

      const sFront=190-((t+24)%52)*southSpeed
      tokaidoSouth.position.set(5.99,0,sFront)
      tokaidoSouth.visible=sFront>-(southLength+190)

      const pFront=((t+14)%46)*parallelSpeed-185
      keihinParallel.position.set(-10.55,0,pFront)
      keihinParallel.visible=pFront<parallelLength+185
    }
  }

  const [keihin, tokaido] = await Promise.all([
    buildTrainMesh(scene, probes, keihinLivery),
    buildTrainMesh(scene, probes, tokaidoLivery),
  ])
  // Tōkaidō Line express runs southbound (-Z) on the parallel through track (x = -10.55)
  tokaido.rotation.y = Math.PI
  const tokaidoSpeed = 25.5
  const tokaidoLength = tokaidoLivery.cars * 20

  return (t:number)=>{
    // Keihin-Tōhoku Line E233-1000 on Track 2 (x = -5.99, northbound +Z)
    const front=((t+7)%54)*trainSpeed-180
    keihin.position.set(-5.99,0,front)
    nose.value=front
    keihin.visible=front<trainLength+180

    // Tōkaidō Line E233-3000 non-stop express on parallel track (x = -10.55, southbound -Z)
    const expFront=195-((t+21)%44)*tokaidoSpeed
    tokaido.position.set(-10.55,0,expFront)
    tokaido.visible=expFront>-(tokaidoLength+195)
  }
}
