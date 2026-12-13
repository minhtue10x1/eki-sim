import * as T from 'three'
import { PMREMGenerator, WebGPURenderer } from 'three/webgpu'
import { buildModel } from './model'
import { batchScene, setMaxAtlasSize } from './batch'
import { isMobile } from './device'
import { sectionStation } from './visibility'
import { breeze } from './patina'
import { stationUI, StartupError } from './ui'
import { illuminate } from './illumination'
import { trainSpeed } from './daylight'
import { checkTextureSupport, readTexture } from './ktx'
import { loadSurfaces, scuffMap, setScuffMap } from './surface'
import { compressCanvases, prewarmCompression, releaseCompression, releaseUploadedCpuMemory } from './compress'
import { perfMonitor } from './perf'
import { lightMaterials, loadProbes } from './materials'
import { optics } from './optics'
import { walker } from './walk'
import { passingTrain } from './train'
import { dust } from './dust'
import { transit } from './transit'
import { timeOfDay, TIME_MODES, type TimeMode } from './timeOfDay'
import { getStation, setStation, type StationId } from './stationConfig'
import { yieldPage } from './startup'

const params=new URLSearchParams(location.search)
const timeParam=params.get('time') as TimeMode | null
if(timeParam && TIME_MODES.includes(timeParam)) timeOfDay.set(timeParam, true)
const showPerf=params.get('perf')==='1'

function applyStationBranding(id: StationId) {
  setStation(id)
  const st = getStation()
  document.body.classList.toggle('station-kawasaki', id === 'kawasaki')
  document.getElementById('loadBadge')!.innerHTML = `${st.codePrefix}<b>${st.codeNumber}</b>`
  document.getElementById('loadJa')!.textContent = st.ja
  document.getElementById('loadEn')!.textContent = st.en
  document.getElementById('statusJa')!.textContent = `${st.cityJa}　/　読み込み中…`
  document.getElementById('statusEn')!.textContent = `${st.cityEn}　/　LOADING…`
}

type MenuChoice = StationId | 'drive'

function waitForStationChoice(): Promise<MenuChoice> {
  const modeParam = params.get('mode')
  const param = params.get('station')
  const menu = document.getElementById('stationMenu')!
  if (modeParam === 'drive') {
    menu.classList.add('hidden')
    document.body.classList.remove('picking')
    return Promise.resolve('drive')
  }
  if (param === 'tsurumi' || param === 'kawasaki') {
    menu.classList.add('hidden')
    document.body.classList.remove('picking')
    return Promise.resolve(param)
  }
  return new Promise(resolve => {
    const pick = (choice: MenuChoice) => {
      menu.classList.add('hidden')
      document.body.classList.remove('picking')
      const url = new URL(location.href)
      if (choice === 'drive') {
        url.searchParams.delete('station')
        url.searchParams.set('mode', 'drive')
      } else {
        url.searchParams.delete('mode')
        url.searchParams.set('station', choice)
      }
      history.replaceState(null, '', url)
      resolve(choice)
    }
    document.getElementById('pick-tsurumi')!.addEventListener('click', () => pick('tsurumi'), { once: true })
    document.getElementById('pick-kawasaki')!.addEventListener('click', () => pick('kawasaki'), { once: true })
    document.getElementById('pick-drive')!.addEventListener('click', () => pick('drive'), { once: true })
  })
}

async function boot() {
  const chosen = await waitForStationChoice()
  if (chosen === 'drive') {
    document.title = 'Eki Sim — Drive Mode (Tsurumi → Kawasaki → Tōkyō)'
    const { startDriveMode } = await import('./drive')
    await startDriveMode()
    return
  }
  applyStationBranding(chosen)
  const ui=stationUI()
  try {
    await runStation(ui)
  } catch (error) {
    void releaseCompression()
    console.error(error)
    ui.fail(error)
  }
}

async function runStation(ui: ReturnType<typeof stationUI>) {
  const canvas=document.querySelector('canvas')!
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(61,innerWidth/innerHeight,.045,420)
  camera.coordinateSystem=T.WebGPUCoordinateSystem
  ;(camera as unknown as {_reversedDepth:boolean})._reversedDepth=true
  let renderer:WebGPURenderer
  try {
    renderer=new WebGPURenderer({canvas,powerPreference:'high-performance',reversedDepthBuffer:true,trackTimestamp:true})
    await renderer.init()
  } catch(error) {
    throw new StartupError('webgpu', '', error)
  }
  if(!(renderer.backend as {isWebGPUBackend?:boolean}).isWebGPUBackend)throw new StartupError('webgpu')
  // Post-processing film pass performs display sRGB encoding and sRGB-space grain.
  renderer.outputColorSpace=T.LinearSRGBColorSpace
  let lost=false
  const onLost=()=>{
    lost=true
    ui.fail(new StartupError('lost'))
  }
  renderer.onDeviceLost=onLost
  checkTextureSupport(renderer)
  const maxTexDim=(renderer.backend as unknown as {device?:{limits?:{maxTextureDimension2D?:number}}}).device?.limits?.maxTextureDimension2D??4096
  setMaxAtlasSize(isMobile?Math.min(4096,maxTexDim):maxTexDim)
  const compressionReady=prewarmCompression(renderer)
  ui.progress(4)
  let loaded=0
  function loadedAsset<A extends T.Texture>(asset:A){
    loaded++
    ui.progress(4+3*loaded)
    return asset
  }
  const texture=(name:string)=>readTexture(name).then(loadedAsset)
  const [sky,summer,probes]=await Promise.all([
    texture('sunrise'),
    texture('summer'),
    loadProbes().then(loadedAsset),
    loadSurfaces(texture),
  ])
  ui.progress(42)
  await yieldPage()
  const raw=await buildModel()
  ui.progress(52)
  await yieldPage()
  const model=await batchScene(raw)
  ui.progress(60)
  await yieldPage()
  await compressionReady
  const scuffs=scuffMap()
  await compressCanvases(
    [model],
    scuffs instanceof T.CanvasTexture
      ? [{texture:scuffs,hint:'singleChannel',colorSpace:'linear',apply:setScuffMap}]
      : []
  )
  await yieldPage()
  lightMaterials(model,probes)
  scene.add(model)
  ui.progress(68)
  await yieldPage()
  const filter=new PMREMGenerator(renderer)
  const sun=await illuminate(scene,renderer,sky,summer,await sectionStation(model),filter,i=>ui.progress(70+5*i))
  filter.dispose()
  ui.progress(84)
  await yieldPage()
  const train=await passingTrain(scene,probes)
  await releaseCompression()
  const particles=dust(scene,sun)
  ui.progress(88)
  await yieldPage()
  const film=optics(renderer,camera,{scene,sun})
  const perf=perfMonitor(renderer,showPerf)
  ui.bindPerf(()=>perf.toggle())
  ui.syncPerf(showPerf)
  const walk=walker(canvas,camera,ui)
  function layout() {
    const vw=window.visualViewport?.width??innerWidth
    const vh=window.visualViewport?.height??innerHeight
    camera.aspect=vw/vh
    camera.fov=camera.aspect<1
      ? T.MathUtils.clamp(68+(1-camera.aspect)*28,67,84)
      : T.MathUtils.clamp(68-(camera.aspect-1)*9,52,67)
    camera.updateProjectionMatrix()
    film.resize(vw,vh)
  }
  const width=innerWidth,height=innerHeight,dpr=devicePixelRatio
  layout()
  walk(0,0)
  ui.progress(90)
  await film.prepare(i=>ui.progress(91+2*i))
  releaseUploadedCpuMemory(renderer,[scene],[sky,summer,probes])
  renderer.onDeviceLost=()=>{}
  if(lost)return
  if(width!==innerWidth||height!==innerHeight||dpr!==devicePixelRatio)layout()
  window.addEventListener('resize',layout)
  window.visualViewport?.addEventListener('resize',layout)
  let prev=performance.now(),elapsed=0,dustTime=0
  function frame(now:number) {
    const dt=Math.max(0,Math.min((now-prev)*.001,.072))
    prev=now
    if(document.hidden) {
      requestAnimationFrame(frame)
      return
    }
    elapsed+=dt
    transit.advance(dt,camera.position.z)
    timeOfDay.advance(dt)
    breeze.value=elapsed
    ui.display(elapsed)
    dustTime+=dt*(transit.running?transit.velocity.value/trainSpeed:1)
    train(transit.railSeconds)
    particles(dustTime)
    const speed=walk(dt,elapsed)
    perf.setFuture(false)
    perf.begin(now)
    film.draw(elapsed,speed)
    perf.end(now)
    requestAnimationFrame(frame)
  }
  frame(prev)
  ui.progress(100)
  ui.ready()
}
void boot()
