import { clamp, delta, mix, type Controls } from './data'
import { tier } from './stunts'
import type { Racer } from './race'

const approach=(value:number,wanted:number,rate:number,dt:number)=>value+(wanted-value)*(1-Math.exp(-rate*dt))
const ratios=[0,15,26,37,48,59,75]
class Spring {
  pos=0
  velocity=0
  step(target:number,frequency:number,damping:number,dt:number){
    this.velocity+=dt*(frequency**2*(target-this.pos)-2*damping*frequency*this.velocity)
    this.pos+=dt*this.velocity
  }
}

// A 120 Hz arcade tire model. Heading follows the velocity vector, the body leads it
// by the tire slip angle. Longitudinal and cornering demands share available grip.
export class Chassis {
  slip=0
  yaw=0
  private rear=0
  private gas=0
  brake=0
  gear=1
  rpm=960
  shift=0
  acceleration=0
  lateral=0
  roll=new Spring()
  pitch=new Spring()
  heave=new Spring()
  boostStage=0
  private oldSpeed=0
  private reverseDelay=0
  get turbo(){return tier(this.boostStage)}
  static turnLimit(c:Racer){
    const v=Math.abs(c.speed)
    return Math.min(1.78-.013*clamp(v,0,67), (34+v*.22+Math.max(0,v-58)*.32)/Math.max(1,v))*
      c.spec.grip/Math.pow(c.spec.mass,.16)*(c.drift.direction?1.22:1)
  }
  // A stronger boost takes over from a weaker one; a weaker one only adds time.
  release(stage:number){
    this.boostStage=Math.max(this.boostStage,stage)
  }
  wheels(c:Racer,u:Controls,road:number,bend:number,rough:boolean,catchup:number,dt:number){
    const {mass,accel,grip,nitro,traction}=c.spec
    const speed=c.speed,v=Math.abs(speed)
    const drift=c.drift.direction
    this.gas=approach(this.gas,u.throttle,7/Math.sqrt(mass),dt)
    this.brake=approach(this.brake,u.brake,18,dt)
    this.shift=Math.max(0,this.shift-dt)
    if(!this.shift){
      const old=this.gear
      if(v>ratios[old]&&old<6)this.gear++
      if(v<ratios[old-1]*.82&&old>1)this.gear--
      if(old!==this.gear)this.shift=.125
    }
    this.rpm=approach(this.rpm,clamp(850+v/ratios[this.gear]*5850+this.gas*540,880,7600),16,dt)
    const tractionFactor=rough?Math.min(.9,traction*.62):1
    const boost=c.boost&&!c.emp?(this.boostStage?this.turbo.power:1):0
    const top=c.max*(1+catchup)*(rough?.6*traction:1)*(c.emp?.49:1)+boost*21*nitro
    const force=accel*.6/Math.pow(mass,.45)*(this.shift?.58:1)*(1-.3*clamp(speed/c.max))
    const resistance=.64+v*.012+v*v*.00074+(rough?2.2:0)
    const grade=9.81*Math.sin(c.slope)
    const engine=force*this.gas*tractionFactor*(c.emp?.22:1)+boost*14.5*nitro
    const braking=(11.65*grip/Math.sqrt(mass))*tractionFactor
    const brakingToStop=u.brake>.05&&speed>0
    const handbrake=u.drift&&!drift&&Math.abs(u.steer)<.15
    if(brakingToStop||handbrake){
      this.reverseDelay=.24
      const force=brakingToStop?this.brake*braking:braking*.86
      c.speed=Math.sign(speed)*Math.max(0,v-dt*(force+resistance+grade*Math.sign(speed)))
    }else if(u.brake>.05){
      this.reverseDelay=Math.max(0,this.reverseDelay-dt)
      if(!this.reverseDelay)c.speed=Math.max(-13,speed-7.6*this.brake*dt)
    }else if(engine>.01){
      this.reverseDelay=0
      const drag=speed>0?resistance+grade:0
      const slideDrag=drift?2.3+Math.abs(this.slip)*4:Math.abs(this.slip)*6
      const change=speed>top? -Math.min(rough?23:12,2+(speed-top)*1.3):engine-drag-slideDrag
      c.speed=speed<0?Math.min(0,speed+dt*(braking+engine)):Math.max(0,speed+dt*change)
    }else{
      c.speed=Math.sign(speed)*Math.max(0,v-dt*(resistance+1.72+grade*Math.sign(speed)))
    }

    const limit=c.turning
    const steering=limit*c.steer*clamp(speed/10,-1,1)
    const error=delta(road-c.heading)
    const help=clamp(speed/13)*clamp(2.65-Math.abs(error))*tractionFactor
    const curve=clamp(bend*speed,-limit,limit)
    const centering=help*clamp(error*2.2,-1.13,1.13)
    const demand=drift?mix(curve,steering,.29)+centering:
      steering+(1-Math.abs(c.steer)*.8)*(centering+curve*.34*help)
    const response=(drift?9:7.4)*grip/Math.pow(mass,.68)
    this.yaw=approach(this.yaw,clamp(demand,-limit,limit),response,dt)

    const slipTarget=drift*clamp(.29+.24*drift*c.steer+.115*this.gas,.05,.66)
    const prevRear=this.rear
    this.rear=approach(this.rear,slipTarget,(drift?6.3:6.9)/Math.sqrt(mass),dt)
    const stiffness=(drift?10.2:15.5)*tractionFactor*grip/Math.sqrt(mass)
    const brakingGrip=1-.21*this.brake
    const gripLimit=limit*tractionFactor*brakingGrip
    const rate=clamp((this.slip-this.rear)*stiffness,-gripLimit,gripLimit)
    this.slip=clamp(this.slip+(this.yaw-rate)*dt+.9*(this.rear-prevRear),-.83,.83)
    if(v<6)this.slip=approach(this.slip,0,12,dt)
    c.heading+=rate*dt
    this.lateral=approach(this.lateral,rate*speed,13,dt)
  }
  tick(c:Racer,dt:number){
    if(!c.boost)this.boostStage=0
    this.acceleration=approach(this.acceleration,clamp((c.speed-this.oldSpeed)/dt,-45,36),15,dt)
    this.oldSpeed=c.speed
    const mass=c.spec.mass
    const stiffness=11.5/Math.sqrt(mass)
    if(c.air||c.stun||c.spin){
      this.yaw=approach(this.yaw,0,13,dt)
      this.lateral=approach(this.lateral,0,13,dt)
      this.slip=approach(this.slip,0,10,dt)
      this.rear=approach(this.rear,0,10,dt)
      this.rpm=approach(this.rpm,c.air?5650:1200,5,dt)
    }
    const travel=c.air?0:clamp(c.speed/7,-1,1)
    this.pitch.step(clamp(this.acceleration*.0052*mass,-.09,.07)*Math.abs(travel),stiffness,.63,dt)
    this.roll.step(clamp(this.lateral*.0045*mass,-.145,.145),stiffness*.95,.68,dt)
    this.heave.step(c.air?.06:0,stiffness*1.55,.53,dt)
  }
  impact(severity:number){
    this.yaw*=.2
    this.slip*=.36
    this.rear*=.36
    this.pitch.velocity-=clamp(severity,0,1)*.51
  }
  landing(vy:number){
    this.heave.velocity=-clamp(Math.abs(vy)*.27,1.6,7.5)
    this.pitch.velocity=-.68
  }
}
