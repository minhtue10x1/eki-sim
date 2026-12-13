import * as T from 'three'
import { CubeRenderTarget, NodeMaterial, PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import {
  Fn, cameraProjectionMatrix, cameraViewMatrix, distance, dot, exp, float, floor, fract,
  mat3, max, min, mix, normalize, positionGeometry, shadow as createShadowNode, sin,
  smoothstep, uniform, varying, vec3, vec4
} from 'three/tsl'
import { solarPower, skyRadianceTSL, sunDir, summerSun } from './daylight'
import { timeOfDay } from './timeOfDay'
import { gpuReady, uploadCanvases } from './startup'
import { isMobile } from './device'

// Directional shadows here are opaque depth-only (PCFShadowMap, no transmitted color),
// so omit the unused 8192x4096 RGBA8 color attachment (128 MiB per scene).
function depthOnlyShadowNode(light:T.DirectionalLight, lightShadow:T.DirectionalLightShadow) {
  const node=createShadowNode(light,lightShadow) as unknown as {
    setupRenderTarget:(s:T.LightShadow,b:any)=>{shadowMap:T.RenderTarget,depthTexture:T.DepthTexture}
  }
  node.setupRenderTarget=(s,builder)=>{
    const depthTexture=new T.DepthTexture(s.mapSize.width,s.mapSize.height)
    depthTexture.name='ShadowDepthTexture'
    depthTexture.compareFunction=builder.renderer.reversedDepthBuffer
      ? T.GreaterEqualCompare : T.LessEqualCompare
    const shadowMap=builder.createRenderTarget(s.mapSize.width,s.mapSize.height,{count:0})
    shadowMap.depthTexture=depthTexture
    return {shadowMap,depthTexture}
  }
  return node
}

function skyDome(sunrisePanorama:T.Texture, summerPanorama:T.Texture) {
  const sunNode=uniform(sunDir)
  const dir=varying(positionGeometry,'vSkyDir')
  const material=new NodeMaterial()
  material.side=T.BackSide
  material.depthWrite=false
  material.fog=false
  material.vertexNode=Fn(()=>{
    const viewDir=mat3(cameraViewMatrix).mul(positionGeometry)
    const p=cameraProjectionMatrix.mul(vec4(viewDir,1))
    return vec4(p.xy,0,p.w)
  })()
  material.fragmentNode=Fn(()=>{
    const ray=normalize(dir)
    const d=distance(ray,sunNode)
    const w=timeOfDay.skyWeights // x: morning, y: day, z: sunset, w: night

    // Sunset (original golden-hour panorama)
    const hdrSunset=max(skyRadianceTSL(sunrisePanorama,sunDir,ray,false),vec3(0))
    const zenithS=vec3(.19,.4,.78)
    const highS=mix(zenithS,hdrSunset.mul(vec3(.38,.46,.65)),.71)
    const horizonS=mix(vec3(.89,.485,.232),vec3(.27,.51,.85),smoothstep(.015,.52,ray.y))
    const baseS=mix(horizonS,highS,smoothstep(.23,.57,ray.y))
    const sunHaloS=vec3(1,.465,.091).mul(float(.047).div(d.mul(d).add(.014)).add(smoothstep(.007,.009,d).oneMinus().mul(38)))
    const glowS=vec3(1,.53,.19).mul(min(vec3(.53),hdrSunset.mul(.049))).mul(exp(d.mul(-2.9)))
    const sunsetSky=baseS.add(sunHaloS).add(glowS)

    // Day (bright blue summer sky panorama)
    const hdrDay=max(skyRadianceTSL(summerPanorama,summerSun,ray,true),vec3(0))
    const clouds=smoothstep(.46,.93,hdrDay.r.div(max(.001,hdrDay.b)))
    const clearD=mix(vec3(.14,.46,1.04),vec3(.022,.19,.74),smoothstep(.02,.75,ray.y))
    const blueD=clearD.mul(float(.67).add(min(2,hdrDay.b).mul(1.34)))
    const daySky=min(mix(blueD,hdrDay.mul(vec3(1.83,2.02,2.26)),clouds).add(
      vec3(1,.96,.88).mul(float(.014).div(d.mul(d).add(.008)).add(smoothstep(.006,.009,d).oneMinus().mul(26)))
    ),vec3(42))

    // Morning (crisp cool-warm Tokyo Bay morning)
    const horizonM=mix(vec3(.92,.78,.62),vec3(.36,.63,.95),smoothstep(.0,.42,ray.y))
    const morningSky=mix(horizonM,daySky.mul(vec3(.96,.98,1.04)),smoothstep(.15,.6,ray.y)).add(
      vec3(1,.82,.56).mul(float(.024).div(d.mul(d).add(.012)).add(smoothstep(.006,.009,d).oneMinus().mul(30)))
    )

    // Night (deep indigo Yokohama sky + subtle horizon city glow + stars)
    const nightBase=mix(vec3(.048,.062,.105),vec3(.006,.012,.032),smoothstep(-.02,.48,ray.y))
    const cityGlow=vec3(.16,.11,.075).mul(exp(max(0,ray.y).mul(-7.5)))
    const starGrid=floor(ray.mul(220))
    const starHash=fract(sin(dot(starGrid,vec3(12.9898,78.233,37.719))).mul(43758.5453))
    const star=smoothstep(.9965,.9995,starHash).mul(smoothstep(.08,.35,ray.y)).mul(1.8)
    const nightSky=nightBase.add(cityGlow).add(vec3(.82,.88,1).mul(star))

    const sky=morningSky.mul(w.x).add(daySky.mul(w.y)).add(sunsetSky.mul(w.z)).add(nightSky.mul(w.w))
    return vec4(sky,1)
  })()
  const sky=new T.Mesh(new T.SphereGeometry(1,48,24),material)
  sky.frustumCulled=false
  sky.renderOrder=1000
  return sky
}

function reflectionTarget() {
  const target=new CubeRenderTarget(256,{
    type:T.HalfFloatType,minFilter:T.LinearMipmapLinearFilter,
    colorSpace:T.LinearSRGBColorSpace,depthBuffer:false,generateMipmaps:false
  })
  target.texture.isPMREMTexture=true
  target.texture.mipmapsAutoUpdate=false
  const levels:T.CompressedTextureMipmap[]=[]
  for(let size=target.width;size>=8;size>>=1){
    levels.push({width:size,height:size} as T.CompressedTextureMipmap)
  }
  target.texture.mipmaps=levels
  return target
}

export async function illuminate(
  scene:T.Scene,
  renderer:WebGPURenderer,
  sunrisePanorama:T.Texture,
  summerPanorama:T.Texture,
  select:(camera:T.Camera,target:T.RenderTarget|null)=>void,
  filter:PMREMGenerator,
  progress:(step:number)=>void
) {
  const fog=scene.fog=new T.FogExp2(timeOfDay.fogColor.clone(),timeOfDay.fogDensity)
  const sun=new T.DirectionalLight(solarPower,1)
  sun.position.copy(sunDir).multiplyScalar(128)
  sun.castShadow=true

  let captured=false
  scene.onBeforeRender=(_renderer,_scene,camera)=>{
    if(captured){
      select(camera,renderer.getRenderTarget())
      sun.color.copy(timeOfDay.sunColor)
      fog.color.copy(timeOfDay.fogColor)
      fog.density=timeOfDay.fogDensity
      scene.environmentIntensity=timeOfDay.envIntensity
    }
  }

  const {shadow}=sun
  const backend=renderer.backend as unknown as {device?:{limits:{maxTextureDimension2D:number}}}
  const max=backend.device?.limits.maxTextureDimension2D??8192
  const w=Math.min(isMobile?4096:8192,max)
  shadow.mapSize.set(w,w/2)
  Object.assign(shadow.camera,{left:-46,right:46,bottom:-22,top:24,near:2,far:223})
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias=.008
  shadow.bias=-.000013
  shadow.radius=1.58
  shadow.autoUpdate=false
  shadow.needsUpdate=true
  ;(shadow as unknown as {shadowNode?:unknown}).shadowNode=depthOnlyShadowNode(sun,shadow)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  scene.add(sun,sun.target,skyDome(sunrisePanorama,summerPanorama))

  // Pre-filter the sunlit station itself, including emission and baked bounce,
  // for the view-dependent reflections in glass and brushed metal.
  const cube=new CubeRenderTarget(384,{type:T.HalfFloatType})
  const capture=new T.CubeCamera(.05,385,cube)
  capture.position.set(2,1.57,8.4)
  const radiance=reflectionTarget()
  renderer.initRenderTarget(radiance)
  scene.environment=radiance.texture
  scene.environmentIntensity=0
  renderer.setRenderTarget(cube)
  progress(0)
  await filter.compileCubemapShader()
  const compiled=renderer.compileAsync(scene,capture.children[0] as T.Camera)
  renderer.setRenderTarget(null)
  await Promise.all([compiled,uploadCanvases(renderer,scene)])
  progress(1)
  capture.update(renderer,scene)
  captured=true
  await gpuReady(renderer)
  progress(2)
  filter.fromCubemap(cube.texture,radiance)
  scene.environmentIntensity=timeOfDay.envIntensity
  await gpuReady(renderer)
  cube.dispose()
  return sun
}
