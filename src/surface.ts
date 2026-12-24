import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import dayURL from '../assets/sky.hdr?url'
import duskURL from '../assets/dawn.hdr?url'
import pavingURL from '../assets/road.jpg'
import pavingNURL from '../assets/road-normal.jpg'
import stoneURL from '../assets/rock.jpg'
import stoneNURL from '../assets/rock-normal.jpg'
import dayLite from '../assets/lite/sky.hdr?url'
import duskLite from '../assets/lite/dawn.hdr?url'
import pavingLite from '../assets/lite/road.jpg'
import pavingNLite from '../assets/lite/road-normal.jpg'
import stoneLite from '../assets/lite/rock.jpg'
import stoneNLite from '../assets/lite/rock-normal.jpg'
import {coarse} from './touch'

export let daylight:T.DataTexture,dawn:T.DataTexture
let asphalt:T.Texture,asphaltNormal:T.Texture,stone:T.Texture,stoneNormal:T.Texture

export async function loadSurfaces(){
  const hdr=new HDRLoader()
  const tex=new T.TextureLoader()
  // Phones fetch smaller files. The single-file game already holds the full set, so it skips these.
  const urls=!__STANDALONE__&&coarse()
    ?[dayLite,duskLite,pavingLite,pavingNLite,stoneLite,stoneNLite]
    :[dayURL,duskURL,pavingURL,pavingNURL,stoneURL,stoneNURL]
  ;[daylight,dawn,asphalt,asphaltNormal,stone,stoneNormal]=await Promise.all([
    hdr.loadAsync(urls[0]),hdr.loadAsync(urls[1]),tex.loadAsync(urls[2]),tex.loadAsync(urls[3]),
    tex.loadAsync(urls[4]),tex.loadAsync(urls[5])])
  for(const sky of [daylight,dawn]) sky.mapping=T.EquirectangularReflectionMapping
  for(const m of [asphalt,asphaltNormal,stone,stoneNormal]){
    m.wrapS=m.wrapT=T.RepeatWrapping
    m.anisotropy=8
    m.userData.shared=true
  }
  asphalt.colorSpace=stone.colorSpace=T.SRGBColorSpace
}
function repeat(base:T.Texture,x:number,y:number){
  const t=base.clone()
  t.userData.shared=false
  t.repeat.set(x,y)
  return t
}
export function pavement(markings:T.Texture,wetness:number){
  const n=repeat(asphaltNormal,4.5*markings.repeat.x,4.5*markings.repeat.y)
  const mat=new T.MeshStandardMaterial({
    map:markings,side:T.DoubleSide,normalMap:n,normalScale:new T.Vector2(.48,.48),
    roughness:.73-wetness*.42,metalness:.04,envMapIntensity:.32+wetness*.22
  })
  // Keep the lane markings at road scale while tiling the aggregate at tire scale.
  mat.onBeforeCompile=s=>{
    s.uniforms.grain={value:asphalt}
    s.fragmentShader='uniform sampler2D grain;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec3 mineral=texture2D(grain,vMapUv*4.5).rgb;
        float paint=smoothstep(.17,.49,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
        diffuseColor.rgb*=mix(clamp(mineral*5.5,.19,2.4),vec3(1.),paint*.91);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+mineral.g*.38-.05+paint*.2,.18,1.);`)
  }
  return mat
}
export function earth(color:T.ColorRepresentation,x=4,y=2,face:T.Side=T.DoubleSide){
  return new T.MeshStandardMaterial({color:new T.Color(color).multiplyScalar(3.65),
    map:repeat(stone,x,y),normalMap:repeat(stoneNormal,x,y),side:face,roughness:.93,
    normalScale:new T.Vector2(.81,.81),envMapIntensity:.42})
}

