import { fire, tier } from './stunts'
import { rideHeight } from './attitude'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import models from '../assets/cars.glb?url'
import { doorNumber, radial,texture } from './art'
import { clamp, paint, TAU } from './data'
import type { Racer } from './race'

let shells: T.Group
export async function loadCars() {
  shells = (await new GLTFLoader().loadAsync(models)).scene
}
function finish(color: number, metalness = 0.2, roughness = 0.4, envMapIntensity = 0.7) {
  return new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide, envMapIntensity })
}
const turned = new T.Quaternion()
const hot = new T.Color(0xffd23a)
const bright = (color: number) => new T.MeshBasicMaterial({ color, side: T.DoubleSide,toneMapped:false })
function wheelGeo(){
  // Revolve a rounded tire cross section with tread channels around the axle.
  const section=[[.305,-.158],[.346,-.18],[.407,-.167],[.439,-.14],[.446,-.114],[.446,-.07],[.435,-.068],[.435,-.059],[.446,-.056],[.446,.056],[.435,.059],[.435,.068],[.446,.07],[.446,.114],[.439,.14],[.407,.167],[.346,.18],[.305,.158]]
  const tire=new T.LatheGeometry(section.map(([r,z])=>new T.Vector2(r,z)),40).rotateZ(Math.PI/2)
  const rim:T.BufferGeometry[]=[]
  const rotor:T.BufferGeometry[]=[]
  const cylinder=(radius:number,depth:number,x:number)=>new T.CylinderGeometry(radius,radius,depth,32).rotateZ(Math.PI/2).translate(x,0,0)
  for (const s of [-1,1]){
    rim.push(new T.TorusGeometry(.303,.014,6,40).rotateY(Math.PI/2).translate(s*.177,0,0))
    rim.push(cylinder(.063,.045,s*.174))
    rotor.push(cylinder(.245,.019,s*.116))
    for(let i=0;i<5;i++){
      const angle=i*TAU/5
      rotor.push(new T.BoxGeometry(.018,.016,.016).translate(s*.201,.041,0).rotateX(angle))
      for(const k of [-1,1]){
        rim.push(new T.BoxGeometry(.026,.262,.031).rotateX(k*.24).rotateZ(-.1*s)
         .translate(s*.168,.174,k*.039).rotateX(angle))
      }
    }
  }
  return [tire,mergeGeometries(rim),mergeGeometries(rotor)]
}
const [rubber,rim,rotor]=wheelGeo()
export class CarView {
  root = new T.Group()
  rig = new T.Group()
  private nose = 0
  shell: T.Object3D
  shadow: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  wheels: T.Group[] = []
  flames: T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[] = []
  private tail=bright(0xd80d18)
  private lamps:T.Sprite[]=[]
  shield: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  glow: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  constructor(
    public model: number,
    public color: number,
  ) {
    const tint = paint[color]
    const mats: Record<string, T.Material> = {
      Paint:new T.MeshPhysicalMaterial({color:tint,metalness:.56,roughness:.24,clearcoat:1,clearcoatRoughness:.105,envMapIntensity:1.09,side:T.DoubleSide}),
      Ink: finish(0x171a25, 0.34, 0.35, 0.4),
      Glass: finish(0x0e1724, 0.18, 0.081, 1.55),
      Trim: finish(0x566275, 0.65, 0.33),
      Lamp: bright(0xfffeeb),
      Tail: this.tail,
      Chrome: finish(0xc8d1d7, 0.72, 0.23),
      Stripe: finish(color === 8 ? 0xbaff26 : 0x151825, 0.3, 0.41, 0.37),
      Marker: bright(0xff9807),
      Black: finish(0x060812, 0.1, 0.7, 0.19),
    }
    this.shell = shells.getObjectByName('Body' + model)!.clone()
    this.shell.traverse((o) => {
      if (o instanceof T.Mesh) o.material = mats[o.material.name] ?? mats.Paint
    })
    this.shell.position.y = -0.7
    this.rig.add(this.shell)
    const alloy = finish(0x8e969e,.88,.18,1.22)
    const brakes=finish(0x67696e,.62,.38)
    const caliper=finish(0xda280d,.31,.35)
    const tire = finish(0x11121a, 0.02, 0.76, 0.4)
    const number = new T.MeshBasicMaterial({
      map: doorNumber(7 + model * 5),
      transparent: true,
      depthWrite: false,
    })
    const flame = new T.MeshBasicMaterial({
      color: 0x38f5ff,
      transparent: true,
      opacity: 0.83,
      blending: T.AdditiveBlending,
    })
    const glowMap=radial('#ff180d8a','#ff332200')
    const plateTex=texture(256,88,ctx=>{
      ctx.fillStyle='#090d16';ctx.fillRect(0,0,256,88)
      ctx.fillStyle='#f2f4e1';ctx.textAlign='center';ctx.font='italic 900 65px Condensed'
      ctx.fillText('HVC · '+String(model+7).padStart(2,'0'),128,65)
    })
    const plate=new T.Mesh(new T.PlaneGeometry(.403,.134),new T.MeshBasicMaterial({map:plateTex,toneMapped:false}))
    plate.position.set(0,-.139,2.413)
    this.rig.add(plate)
    for (const side of [-1, 1]) {
      const glow=new T.Sprite(new T.SpriteMaterial({map:glowMap,opacity:.19,blending:T.AdditiveBlending,depthWrite:false,transparent:true,toneMapped:false}))
      glow.position.set(side*.66,model===2||model===7?.335:.1,2.43)
      glow.scale.set(1.25,.58,1)
      this.lamps.push(glow)
      this.rig.add(glow)
      for (const z of [-1.43, 1.43]) {
        const w = new T.Group()
        w.add(new T.Mesh(rubber, tire), new T.Mesh(rim, alloy),new T.Mesh(rotor,brakes))
        const cal=new T.Mesh(new T.BoxGeometry(.048,.17,.072),caliper)
        cal.position.set(1.064*side,-.298,z+.148)
        this.rig.add(cal)
        w.position.set(.943 * side, -.298, z)
        w.scale.setScalar(.90)
        w.rotation.order = 'YXZ'
        this.rig.add(w)
        this.wheels.push(w)
      }
      const decal = new T.Mesh(new T.PlaneGeometry(.57,.285), number)
      decal.position.set(1.012 * side, -.083, -.083)
      decal.rotation.y = (side * Math.PI) / 2
      this.rig.add(decal)
      const jet = new T.Mesh(new T.ConeGeometry(0.164, 1, 9).rotateX(Math.PI / 2).translate(0, 0, 0.5), flame)
      jet.position.set(side * 0.68, -0.412, 2.39)
      jet.visible = false
      this.rig.add(jet)
      this.flames.push(jet)
    }
    this.rig.traverse(o=>{
      if(o instanceof T.Mesh&&!o.material.transparent){o.castShadow=true;o.receiveShadow=true}
    })
    this.rig.position.y = 0.7
    this.shadow = new T.Mesh(
      new T.PlaneGeometry(3.65, 6.7),
      new T.MeshBasicMaterial({
        transparent: true,
        map: radial('#000000db', '#00000000'),
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.position.y = 0.045
    this.shield = new T.Mesh(
      new T.SphereGeometry(1, 16, 10),
      new T.MeshBasicMaterial({
        color: 0x2ceeff,
        opacity: 0.25,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.shield.scale.set(1.52, 1.25, 2.85)
    this.shield.visible = false
    this.rig.add(this.shield)
    this.glow = new T.Mesh(
      new T.PlaneGeometry(3.6, 5.4),
      new T.MeshBasicMaterial({
        map: radial('#ffffff94', '#ffffff00'),
        color: tint,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.glow.rotation.x = -Math.PI / 2
    this.glow.position.y = 0.053
    this.glow.material.opacity=.2
    this.glow.visible=false
    this.root.add(this.rig, this.shadow, this.glow)
  }
  sync(c: Racer, ground: number, dt: number, clock: number) {
    const a = c.air
    this.root.position.set(c.x, c.y, c.z)
    this.root.rotation.y = -c.face
    this.rig.rotation.order = 'YXZ'
    const m=c.chassis
    const body=a?.attitude??c.rest
    const lean=a?clamp(a.vy*.008,-.14,.19):c.slope+m.pitch.pos
    // Nose angle carries over between road and air instead of switching.
    this.nose=dt>0&&(a||c.rest)?this.nose+(lean-this.nose)*(1-Math.exp(-dt*11)):this.nose+(lean-this.nose)*(1-Math.exp(-dt*30))
    this.rig.rotation.set(this.nose,(c.spin*TAU)/.8,m.roll.pos)
    if(body)this.rig.quaternion.multiply(turned.set(...body.q))
    const travel=clamp(m.heave.pos,-.174,.092)
    // While it leans on the road, the car rests on its lowest tire or panel.
    this.rig.position.y=rideHeight+travel+(!a&&body?body.reach-rideHeight:0)
    this.shell.position.y=-.7+(c.emp?.025*Math.sin(clock*62):0)
    this.wheels.forEach((w,i)=>{
      w.rotation.y=i%2===0?-c.steer*.34+m.slip*.65:0
      w.rotation.x-=c.speed*dt/.402*(i%2&&c.drift.direction?1.24:1)
      const compression=a?-.064:clamp(m.pitch.pos*w.position.z-m.roll.pos*w.position.x-travel,-.108,.157)
      w.position.y=-.298+compression
    })
    this.tail.color.set(m.brake>.07||c.drift.direction?0xff3b1e:0xb20612)
    this.lamps.forEach(l=>l.material.opacity=m.brake>.07||c.drift.direction?.89:.19)
    this.shadow.position.y = ground - c.y + 0.065
    this.shadow.rotation.x = -Math.PI / 2 + (a ? 0 : c.slope)
    this.shadow.material.opacity = clamp(1 - (c.y - ground) * 0.058, 0.18, 1)
    this.glow.visible = !!(c.boost || c.ram || c.shield || c.drift.stage) && !a
    this.glow.rotation.x = this.shadow.rotation.x
    const shown=c.drift.stage?tier(c.drift.stage):m.boostStage?m.turbo:null
    this.glow.material.color.set(c.ram?0xff540c:shown?.color??0x0afaff)
    this.glow.material.opacity=.2+.06*Math.min(5,Math.max(c.drift.stage,m.boostStage))
    this.shield.visible = !!(c.shield || c.ram)
    this.shield.material.color.set(c.ram ? 0xff6218 : 0x22faff)
    this.flames.forEach((o) => {
      o.visible = c.boost > 0 && !c.emp
      const stage=m.boostStage
      o.material.color.set(stage?m.turbo.color:0x46ceff)
      // Fire flickers between red and yellow, and every level burns longer.
      if(stage>=fire)o.material.color.lerp(hot,.35+.35*Math.sin(clock*41+o.position.x*3))
      o.scale.z = 1.5 + Math.min(stage,9)*.24 + (.3+stage*.05) * Math.sin(clock * 53)
      o.scale.x = o.scale.y = 1+Math.min(stage,8)*.07
    })
  }
}
