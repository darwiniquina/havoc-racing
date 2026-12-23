import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import { Shapes } from './world'
import { texture } from './art'
import { pavement } from './surface'

// Capture the fluorescent strips in the clear coat once when entering the pit.
export function pit(scene:T.Scene,renderer:T.WebGLRenderer,quality:number){
  const b=new Shapes()
  const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
  const steel=0x222832,light=0xd9eaff,accent=0xc1df18
  const floor=texture(1024,1024,c=>{
    c.fillStyle='#383c41';c.fillRect(0,0,1024,1024)
    for(let j=0;j<6;j++){
      c.fillStyle='#10171e';c.fillRect(0,j*1024/6,1024,1.7);c.fillRect(j*1024/6,0,1.7,1024)
      c.fillStyle='#60656a';c.fillRect(0,j*1024/6+1.8,1024,1);c.fillRect(j*1024/6+1.8,0,1,1024)
    }
  })
  const mat=pavement(floor,.28)
  mat.envMapIntensity=.18
  mat.normalScale.set(.14,.14)
  const pad=new T.Mesh(new T.PlaneGeometry(40,40),mat)
  pad.rotation.x=-Math.PI/2;pad.receiveShadow=true;scene.add(pad)
  // Back wall, bay shutters, frame uprights and clerestory.
  b.box(point(0,3.8,8.64),41,8,.28,0x39404b)
  b.box(point(13,3.8,0),.25,8,25,steel)
  b.box(point(0,7,0),42,.42,28,0x151821)
  for(let i=-3;i<=3;i++){
    const x=i*5.1
    b.box(point(x,2.64,8.3),4.8,5.3,.42,0x191e26)
    for(let j=0;j<19;j++){
      b.box(point(x,.195+j*.19,8.08),4.49,.167,.12,0x393f4a)
    }
    for(let j=0;j<5;j++){
      b.add('light',point(x+(j-2)*.901,4.33,8.051),.833,1.12,.05,0x849db0)
    }
    for(const sign of [-1,1]){
      const x1=x+sign*2.39
      b.box(point(x1,3.12,7.89),.25,6.3,.6,steel)
      b.box(point(x1,.58,7.82),.29,1.16,.77,0x616d78)
      b.box(point(x1,.75,7.37),.32,.21,.18,accent)
      b.add('light',point(x1,2.49,7.563),.047,1.99,.1,light)
    }
    for(let j=0;j<8;j++){
      b.box(point(x+j*.56-1.93,.46,7.988),.069,.94,.054,0x202833)
    }
    b.box(point(x,1.73,7.99),4.56,.17,.055,i%2?accent:0x252c37)
    b.box(point(x,3.614,7.97),4.54,.12,.1,0x141b24)
    b.add('light',point(x,3.699,7.924),4.49,.042,.061,0xf6ffff)
    b.box(point(x,5.15,7.87),4.5,.38,.25,0x222834)
  }
  // Suspended lights and their metal housings extend behind the camera into the car's reflections.
  for(let x=-12;x<=12;x+=6){
    b.box(point(x,5.95,0),.32,.52,24,steel)
    for(const z of [-8,-3.3,1.5,6]){
      b.box(point(x,5.44,z),4.6,.23,.45,0x242a31)
      for(const s of [-1,1])b.add('light',point(x,5.26,z+s*.116),4.5,.095,.118,0xffffff)
    }
  }
  for(const side of [-1,1]){
    b.box(point(side*1.92,.006,0),.068,.012,7.6,0xb6beae)
    b.box(point(side*1.79,.006,0),.032,.012,7.6,0x919f24)
    for(let i=0;i<17;i++)b.box(point(side*2.09,.009,i*.435-3.53),.214,.014,.135,0xadb95e,.46)
    for(const z of [-3.67,3.67])b.box(point(side*1.45,.006,z),.94,.012,.082,0xb3b8b9)
    // Workbenches, drawers and stacked spare wheels.
    const x=side*4.86
    b.box(point(x,.78,6.15),2.17,1.46,.84,0x181e29)
    b.box(point(x,1.52,6.15),2.3,.085,1.04,0x727d87)
    for(let i=0;i<6;i++){
      b.box(point(x,.24+i*.211,5.688),2.02,.18,.12,0x29333c)
      b.box(point(x,.30+i*.211,5.62),1.7,.038,.031,0x81838a)
    }
    for(let i=0;i<4;i++){
      b.add('tube',point(side*3.13,.176+i*.34,6.31),1,.32,1,0x0b1017)
      b.add('tube',point(side*3.13,.18+i*.34,6.31),1.014,.036,1.014,0x191e27)
    }
  }
  for(let i=0;i<9;i++){
    const z=-8+i*1.85
    b.add('light',point(12.76,3.54,z),.07,4.12,1.62,0x9eb6ca)
    b.box(point(12.69,2.5,z),.18,.074,1.8,steel)
    b.box(point(12.69,3.88,z),.18,.074,1.8,steel)
  }
  const bay=texture(1024,512,c=>{
    c.fillStyle='#1a202a';c.fillRect(0,0,1024,512)
    c.font='italic 900 330px Condensed';c.textAlign='center'
    c.fillStyle='#d9e5e8';c.fillText('07',523,321)
    c.font='900 61px Barlow';c.fillStyle='#d9fa28';c.fillText('H A V O C    /    P I T',512,425)
    for(const side of [0,1]){
      c.fillStyle='#343d48';c.fillRect(side?835:16,208,173,16)
    }
  })
  const sign=new T.Mesh(new T.PlaneGeometry(4.38,2.19),new T.MeshBasicMaterial({map:bay}))
  sign.rotation.y=Math.PI;sign.position.set(0,2.43,7.91)
  scene.add(sign,b.finish())
  const fill=new T.PointLight(0xfff6eb,39,12,2)
  fill.position.set(-2.6,3.6,-3)
  const rim=new T.PointLight(0xabc6ff,71,10,2)
  rim.position.set(1.29,3.29,1.13)
  scene.add(fill,rim)
  const probe=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const cube=new T.CubeCamera(.25,45,probe)
  cube.position.set(0,1,0)
  cube.update(renderer,scene)
  // three.js never frees the filtered maps it derives from render targets, so build and own this one.
  const filter=new T.PMREMGenerator(renderer)
  const reflections=filter.fromCubemap(probe.texture)
  filter.dispose()
  probe.dispose()
  scene.environment=reflections.texture
  scene.environmentIntensity=1.34
  const mirror=new Reflector(new T.PlaneGeometry(30,30),{textureWidth:640,textureHeight:384,multisample:0,clipBias:.002})
  const shader=mirror.material as T.ShaderMaterial
  shader.transparent=true;shader.depthWrite=false
  shader.fragmentShader=shader.fragmentShader.replace('vec4 base = texture2DProj( tDiffuse, vUv );',`
    vec2 coord=vUv.xy/vUv.w;
    vec4 base=vec4(0.);
    for(int i=-5;i<=5;i++){
      base+=texture2D(tDiffuse,coord+vec2(float(i%3)*.0014,float(i)*.0039))/11.;
    }`).replace('blendOverlay( base.rgb, color ), 1.0','base.rgb, .22')
  mirror.rotation.x=-Math.PI/2
  mirror.position.y=.004
  mirror.visible=quality>0
  scene.add(mirror)
  return {reflections,mirror}
}
