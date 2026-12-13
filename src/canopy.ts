import * as T from 'three'
import { block, box, label, paint, random, rod, slab } from './parts'
import { concrete } from './surface'
import { getStation, isKawasaki } from './stationConfig'

const iron=paint(0x77766b,.63,.42)
const galvanized=paint(0x8c9190,.37,.69)
const teal=paint(0x709894,.53,.21)
const cream=paint(0xc9c9b9,.6,.24)
const web=paint(0xa9aaa0,.68,.29)
const oxide=paint(0x68503f,.89,.24)
const rubber=paint(0x282727,.66,.09)
const milk=paint(0xe0e3dd,.53,.02)
const light=paint(0xe6fcff,.29,.07,6.7)
const rust=paint(0x91502a,.81,.18)
const lampX=2.97

function stationPost(root:T.Group,z:number,band:T.Material,number:T.Material) {
  const kawasaki = isKawasaki()
  const postBody = kawasaki ? paint(0x363d44,.52,.36) : cream
  const postBand = kawasaki ? paint(0x23292f,.45,.45) : teal
  const postMid = kawasaki ? paint(0xe5e6e0,.48,.22) : paint(0xb3cac5)
  block(0,z,.71,.72)
  slab(root,web,0,.047,z,.668,.117,.66,.022)
  box(root,oxide,0,.132,z,.536,.054,.54)
  slab(root,postBody,0,1.92,z,.38,3.61,.38,.017)
  box(root,postBand,0,1.679,z,.383,1.54,.383)
  box(root,postMid,0,1.684,z,.386,1.346,.386)
  box(root,iron,0,.29,z,.399,.27,.397)
  for(const s of [-1,1]) {
    box(root,iron,s*.208,.27,z,.026,.234,.384)
    box(root,iron,s*.222,.187,z,.074,.058,.29)
    for(const t of [-1,1]) {
      const x=.226*s, dz=.227*t
      rod(root,iron,x,.149,z+dz,x,.197,z+dz,.026,6)
      rod(root,galvanized,x,.188,z+dz,x,.209,z+dz,.014,8)
    }
  }
  box(root,band,0,2.565,z,.389,.177,.39)
  box(root,number,0,2.229,z,.14,.184,.392)
  box(root,web,0,3.385,z,.44,.163,.464)
  box(root,iron,0,3.383,z,.56,.044,.56)
  const pipeX=-.123
  for(let i=0;i<2;i++) {
    const x=pipeX+.06*i
    rod(root,i?iron:cream,x,.05,z-.222,x,3.37,z-.222,i?.017:.024,10)
    for(const y of [.46,1.32,2.78]) {
      box(root,galvanized,x,y,z-.219,.066,.025,.07)
      rod(root,iron,x,y,z-.254,x,y,z-.263,.009,6)
    }
  }
  if(z%16===0) {
    slab(root,web,0,.83,z-.274,.309,.422,.148,.021)
    box(root,rubber,0,.83,z-.349,.298,.411,.006)
    slab(root,cream,0,.83,z-.359,.297,.408,.022,.01)
    box(root,iron,-.111,.82,z-.383,.023,.125,.026)
    box(root,galvanized,0,.926,z-.373,.075,.029,.007)
  }
}

function lighting(root:T.Group,x:number,z:number,dim:boolean) {
  for(const s of [-1,1]) {
    rod(root,iron,x,3.325,z+s*1.045,x,4.04,z+s*1.045,.013)
    box(root,web,x,3.292,z+s*1.045,.19,.1,.033)
  }
  box(root,iron,x,3.291,z,.131,.098,2.717)
  box(root,milk,x,3.237,z,.206,.032,2.73)
  for(const s of [-1,1]) {
    box(root,cream,x+s*.102,3.213,z,.014,.064,2.734,0,0,.32*s)
    for (const t of [-1,1]) {
      const a=x+t*.045
      rod(root,dim&&t<0?milk:light,a,3.198,z+s*.043,a,3.198,z+s*1.313,.021,10)
      for(const l of [.029,1.327]) box(root,cream,a,3.201,z+s*l,.058,.071,.038)
    }
  }
}

function frame(root:T.Group,z:number,detail:boolean) {
  for(const s of [-1,1]) {
    const tilt=.051*s
    const x=s*2.064
    box(root,web,x,3.735,z,4.15,.38,.039,0,0,tilt)
    for(const h of [3.56,3.91]) box(root,cream,x,h,z,4.162,.037,.177,0,0,tilt)
    for(let k=0;k<6;k++) {
      const w=.25+.668*k
      box(root,web,w*s,3.632+w*.051,z,.027,.328,.158,0,0,tilt)
    }
    if(!detail)continue
    for(const t of [-1,1]) {
      const side=z+t*.112
      box(root,iron,s*.248,3.633,z+.044*t,.438,.298,.021)
      for(let i=0;i<3;i++)for(const y of [3.533,3.722]) {
        rod(root,galvanized,s*(.109+i*.124),y,z+.05*t,s*(.109+i*.124),y,z+.083*t,.021,6)
      }
      // Knee brace, paired angle irons along the column web.
      if(z!==-16){
        box(root,web,s*.689,3.23,side,1.35,.084,.027,0,0,s*.44)
        box(root,cream,s*.697,3.206,side,1.36,.016,.084,0,0,s*.44)
      }
    }
    box(root,teal,4.058*s,3.842,z,.18,.275,.2)
    box(root,iron,4.148*s,3.844,z,.035,.319,.27)
    for(const y of [3.768,3.887])rod(root,oxide,4.149*s,y,z,4.189*s,y,z,.023,6)
  }
}

function cables(root:T.Group) {
  const rnd=random(46863)
  for(const side of [-1,1]) {
    // Paired cable trays, cross straps, insulated feeder bundles.
    const x=side*1.307
    for(const t of [-1,1])box(root,iron,x+.181*t,3.321,0,.022,.112,99.98)
    for(let i=0;i<5;i++)rod(root,i===3?oxide:rubber,x+.064*(i-2),3.315,-50,x+.064*(i-2),3.315,50,.029)
    for(let i=-138;i<=138;i++)box(root,web,x,3.277,i*.36,.385,.022,.036)
    rod(root,cream,side*.741,3.331,-50,side*.741,3.331,50,.051,12)
    rod(root,iron,side*.603,3.337,-50,side*.603,3.337,50,.032)
    rod(root,rubber,side*3.133,3.416,-50,side*3.133,3.416,50,.015,7)
    rod(root,iron,side*lampX,3.391,-50,side*lampX,3.391,50,.027)
    for(let z=-48;z<=48;z+=2) {
      box(root,galvanized,side*.998,3.249,z,1.225,.033,.045)
      for(const tx of [.47,1.565]) rod(root,iron,side*tx,3.235,z,side*tx,3.966,z,.011)
      rod(root,iron,side*.741,3.331,z-.044,side*.741,3.331,z+.046,.065)
    }
    for(let i=-12;i<12;i++) {
      const z=i*4
      lighting(root,side*lampX,z+2,i===5||i===-5)
      if(i%2!==0)continue
      const hang=.32+rnd()*.13
      for(let j=0;j<2;j++) {
        const curve=new T.CatmullRomCurve3([
          new T.Vector3(x,3.341,z+.45),
          new T.Vector3(x+side*.366,3.45,z+.52),
          new T.Vector3(side*2.41,3.69-hang,z+.71+j*.09),
          new T.Vector3(side*3.139,3.446,z+.7)
        ])
        root.add(new T.Mesh(new T.TubeGeometry(curve,11,.01+j*.004,5,false),j?rubber:oxide))
      }
    }
  }
}

export function buildCanopy(root:T.Group) {
  const st = getStation()
  const kawasaki = isKawasaki()
  const band=label(512,256,c=>{
    c.fillStyle=kawasaki?'#23292f':'#e0e3dc'
    c.fillRect(0,0,512,256)
    c.fillStyle=kawasaki?'#f68b1e':'#b9382a'
    c.transform(1,0,-.84,1,0,0)
    for(let x=0;x<740;x+=155)c.fillRect(x,0,73,256)
  })
  const roofing=concrete('corrugated_iron',kawasaki?0x687078:0x929589,1,.72)
  roofing.metalness=.24
  const fasciaMat=kawasaki?paint(0x2c343c,.44,.42):teal
  const plate=label(128,168,c=>{
    c.fillStyle=kawasaki?'#1f2830':'#36444a'
    c.fillRect(0,0,128,168)
    c.fillStyle='#fff'
    c.font='bold 31px sans-serif'
    c.fillText(st.pillarLabel,20,43)
    c.font='bold 72px sans-serif'
    c.fillText(st.codeNumber,23,130)
  })
  for(let z=-48;z<=48;z+=8){
    frame(root,z,true)
    if(z!==-16)stationPost(root,z,band,plate)
    else for(const s of [-1,1]) box(root,cream,s*1.002,2.167,z,.226,2.829,.25)
  }
  box(root,iron,0,4.019,0,.46,.151,100)
  for(const s of [-1,1]) {
    for(const w of [.28,1.21,2.24,3.27,4.078]) {
      const y=3.907+w*.054
      box(root,iron,w*s,y,0,.064,.144,100)
      box(root,web,w*s,y-.08,0,.138,.024,100)
    }
    for(let i=-25;i<25;i++) {
      const gap=(i+24)%8===0
      const z=i*2+1
      const sheet=box(root,roofing,s*2.084,4.131,z,4.199,.053,gap?.913:1.995,0,0,.051*s)
      if(gap)sheet.position.z+=.54
      box(root,web,s*2.08,4.054,z+1,4.212,.131,.053,0,0,.051*s)
      if(gap) box(root,iron,s*2.08,4.054,z+.08,4.212,.131,.054,0,0,.051*s)
      box(root,oxide,s*4.124,4.087,z,.156,.055,.054)
    }
    box(root,fasciaMat,s*4.153,4.061,0,.096,.39,100)
    box(root,cream,s*4.163,3.878,0,.14,.05,100)
    box(root,rust,s*4.111,3.906,0,.018,.012,100)
    for(let z=-48;z<48;z+=8) {
      for(const t of [-1,1]) rod(root,iron,s*(t===1?.38:3.95),3.876,z,s*(t===1?3.95:.38),3.892,z+8,.017)
    }
  }
  cables(root)
  // Kawasaki major-hub overhead concourse skybridge spanning above the platform
  if(kawasaki) {
    const bridgeSteel=paint(0x30373f,.48,.46)
    const bridgeWall=paint(0xd8dcd6,.55,.15)
    const bridgeGlass=paint(0x28414e,.16,.55)
    const shonanStripe=paint(0xf68b1e,.42,.18)
    const bridgeGlow=paint(0xfff4d8,.35,.05,1.4)
    const bz=-15.5
    box(root,bridgeSteel,0,4.55,bz,24.5,.42,8.4)
    box(root,bridgeWall,0,6.25,bz,24.5,2.9,8.1)
    box(root,bridgeSteel,0,7.75,bz,24.8,.36,8.5)
    for(const side of [-1,1]) {
      box(root,shonanStripe,0,4.82,bz+side*4.12,24.5,.22,.08)
      for(let i=-4;i<=4;i++) {
        box(root,bridgeGlass,i*2.4,6.15,bz+side*4.08,1.85,1.45,.08)
        box(root,bridgeGlow,i*2.4,6.15,bz+side*3.98,1.55,1.15,.04)
      }
    }
  }
}

// Parallel Tōkaidō Line non-stopping corridor on the west side of Tsurumi Station.
// Two through tracks (x = -10.55 southbound, x = -14.35 northbound) with overhead
// catenary portals, concrete sound barrier, and cable troughs.
export function tokaidoCorridor(root:T.Group) {
  const g=new T.Group()
  root.add(g)
  const barrier=concrete('concrete_floor_worn_001',0xbcbab0,.92,.82,'edge')
  const wall=paint(0x8a8981,.82,.12)
  const pole=paint(0x858177,.84,.05)
  const conductor=paint(0x302823,.46,.53)
  const enamel=paint(0xcac8ae,.29,.04)
  // West sound barrier & concrete parapet beyond the Tōkaidō tracks
  box(g,wall,-16.75,-.85,0,.38,1.95,360)
  box(g,barrier,-16.75,.52,0,.28,.95,360)
  box(g,iron,-16.75,1.02,0,.34,.08,360)
  // Low concrete curb separating Keihin-Tōhoku Track 2 and Tōkaidō Line
  box(g,wall,-8.35,-1.28,0,.46,.52,360)
  // Overhead catenary portals spanning the Tōkaidō double tracks (-8.03 to -16.65)
  for(let i=-6;i<=6;i++) {
    const z=30*i
    const px=-16.55
    rod(g,pole,px,-1.55,z,px,6.82,z,.147,12)
    box(g,pole,px,-1.17,z,.44,.61,.48)
    box(g,iron,px,5.92,z,.41,.72,.46)
    rod(g,iron,px,4.32,z,px+1.16,5.62,z,.054)
    for(const y of [5.62,6.21]) box(g,iron,-12.29,y,z,8.7,.106,.26)
    for(let k=0;k<14;k++) {
      const x=-8.35-k*.59
      box(g,galvanized,x,5.916,z,.055,.84,.2,0,0,k%2?.802:-.802)
    }
    for(const tx of [-10.55,-14.35]) {
      const off=i%2?.14:-.14
      const wx=tx+off
      rod(g,galvanized,wx,5.03,z,wx,5.63,z,.026)
      rod(g,enamel,wx,5.15,z,wx,5.48,z,.052)
      rod(g,iron,wx,4.02,z,wx,5.03,z,.012)
      if(i<6) {
        rod(g,conductor,wx,4.0,z,tx-off,4.0,z+30,.012,6)
        rod(g,conductor,wx,5.03,z,tx-off,5.03,z+30,.016,6)
      }
    }
  }
  return g
}
