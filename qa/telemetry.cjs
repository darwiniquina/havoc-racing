const esbuild=require('esbuild')
const code=esbuild.buildSync({stdin:{contents:`
import RAPIER from '@dimforge/rapier3d-compat'
import {Race,dt} from './src/race'
import {neutral} from './src/data'
;(async()=>{
await RAPIER.init()
const make=(car=0)=>new Race({mode:'Free Ride',track:0,reverse:false,car,color:0,difficulty:1,weapons:false,catchup:false})
for(const car of [0,1,2,11]){
 const r=make(car),p=r.player
 while(p.speed<100/3.6&&r.clock<10)r.step({...neutral(),throttle:1})
 const time=r.clock, mark=p.s
 while(p.speed>0&&r.clock<16)r.step({...neutral(),brake:1})
 const turn=make(car),m=turn.player
 m.speed=100/3.6
 const h=m.heading
 for(let k=0;k<60;k++)turn.step({...neutral(),steer:1})
 const arc=m.heading-h
 for(let k=0;k<12;k++)turn.step(neutral())
 console.log(p.spec.name, {accel:time.toFixed(2), stop:(p.s-mark).toFixed(2), turn:(arc*57.296).toFixed(1),coast:((m.heading-h-arc)*57.296).toFixed(1)})
 r.free();turn.free()
}
for(const duration of [.65,1.2,1.9,2.6]){
 const r=make(),c=r.player
 let airtime=0,held=0,hits=0,last=0
 for(let i=0;i<120*15;i++){
   const u={...neutral(),throttle:1}
   if(c.air&&airtime++<112){u.stunt=true;u.pitch=-1}
   if(c.s>358&&held++<duration*120){u.steer=1;u.drift=true}
   r.step(u)
   if(c.hit)hits++
   if(duration===1.9&&(i%60===0||last!==c.drift.stage)){
    console.log([r.clock,c.speed*3.6,c.s,c.lane,c.air?.vy,c.drift.stage,c.boost,c.chassis.yaw,c.chassis.slip].map(x=>x?.toFixed(2)||'-').join(' '))
    last=c.drift.stage
   }
   if(held===Math.ceil(duration*120)+1)console.log('exit',duration,c.chassis.boostStage,c.tricks,c.slides,hits)
 }
 r.free()
}
})()`,resolveDir:process.cwd(),loader:'ts'},platform:'node',format:'cjs',bundle:true,packages:'external',write:false})
eval(code.outputFiles[0].text)
